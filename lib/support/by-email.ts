/**
 * lib/support/by-email.ts (server only): an email to help@ledgerchat.org becomes a ticket, or joins the one it answers (1 Jan 2027).
 */
import { prisma } from '@/lib/prisma';
import { tellOperators } from '@/lib/moderation/live';
import { logger } from '@/lib/logger';
import { checkRateLimit } from '@/lib/security/rateLimiter';
import { loadWordlist } from '@/lib/safety/secret-guard';
import { mailOwner, readEmail, type Read, type ReceivedEmail } from './inbound';
import { NO_SUBJECT } from './letters';
import { sendReceived } from './mail';
import { looksLikeSecret, makeTicketRef, statusAfterReply, MESSAGES_PER_HOUR, TICKETS_PER_DAY, type TicketPriority, type TicketStatus } from './policy';
import { countTicketsSince, notifyOperator } from './store';

/** Our domain never sends more automatic answers than these in an hour, whatever arrives. */
export const ANSWERS_PER_HOUR = 60;

/** The detector looks at 2,000 characters at a time. */
const secretIn = (text: string, words: ReadonlySet<string> | null): boolean => { for (let i = 0; i === 0 || i < text.length; i += 1000) if (looksLikeSecret(text.slice(i, i + 2000), words)) return true; return false; };

interface Row { author: 'user' | 'system'; authorWallet: string; body: string; createdAt: Date }
/** What goes into the ticket: their words, and after them what the operator has to know before answering. A phrase or a key never goes in. */
function rows(mail: Read, owner: string, secret: boolean, now: Date): Row[] {
  const notes = [
    ...(secret ? ['The email had what looked like a recovery phrase or a private key, and it was not kept here. The original is in Resend: delete it there.'] : []),
    ...(!secret && !mail.body ? ['The email had no words.'] : []),
    ...(mail.files ? [`${mail.files} ${mail.files === 1 ? 'file' : 'files'} came with it, and not to this ticket. See them in Resend, with care.`] : []),
    ...(mail.proved ? [] : ['It could not be proved that the email comes from this address, so no automatic answer was sent. Make sure of who it is before you answer.']),
  ];
  return [...(!secret && mail.body ? [{ author: 'user' as const, authorWallet: owner, body: mail.body }] : []), ...(notes.length ? [{ author: 'system' as const, authorWallet: 'system', body: notes.join('\n') }] : [])]
    .map((m, i) => ({ ...m, createdAt: new Date(now.getTime() + i) }));
}

const seen = async (id: string): Promise<boolean> => !!(await prisma.supportInbound.findUnique({ where: { id }, select: { id: true } }));
const clash = (e: unknown): boolean => (e as { code?: string })?.code === 'P2002';

export type Outcome = { did: 'ticket' | 'reply'; ref: string; answered: boolean } | { did: 'nothing'; why: string };

/** Throws only when the database does not answer: then Resend is told to come back with it. `priority`: urgent if it was sent to the address for faults of security. */
export async function receiveEmail(email: ReceivedEmail, priority: TicketPriority = 'normal'): Promise<Outcome> {
  const read = readEmail(email); if (!read.ok) return { did: 'nothing', why: read.why };
  const { mail } = read, owner = mailOwner(mail.address), now = new Date();
  if (await seen(email.id)) return { did: 'nothing', why: 'again' };
  const secret = secretIn(`${mail.subject}\n${mail.body}`, await loadWordlist());
  const subject = secret ? '' : mail.subject, messages = rows(mail, owner, secret, now);

  // An answer to one of our letters. Only the address that opened the ticket gets into it: a reference can be seen on a screen.
  const open = mail.ref ? await prisma.supportTicket.findUnique({ where: { ref: mail.ref }, select: { id: true, ref: true, email: true, status: true, category: true, priority: true } }) : null;
  if (open?.email === mail.address) {
    const room = await checkRateLimit(owner, { max: MESSAGES_PER_HOUR, windowSec: 3600, prefix: 'rl:support-mail' });
    if (!room.allowed) return { did: 'nothing', why: 'limit' };
    try {
      await prisma.$transaction([
        prisma.supportInbound.create({ data: { id: email.id } }),
        prisma.supportMessage.createMany({ data: messages.map((m) => ({ ...m, ticketId: open.id })) }),
        prisma.supportTicket.update({ where: { id: open.id }, data: { status: statusAfterReply(open.status as TicketStatus, 'user'), lastUserAt: now, closedAt: null, ...(mail.messageId ? { emailLastId: mail.messageId } : {}) } }),
      ]);
    } catch (e) { if (clash(e)) return { did: 'nothing', why: 'again' }; throw e; }
    void tellOperators();
    await notifyOperator('SUPPORT_REPLY', { ...open, byEmail: true });
    return { did: 'reply', ref: open.ref, answered: false };
  }

  if (await countTicketsSince(owner, new Date(now.getTime() - 86_400_000)) >= TICKETS_PER_DAY) return { did: 'nothing', why: 'limit' };
  const ref = await create(email.id, { wallet: owner, email: mail.address, emailLang: mail.lang, emailLastId: mail.messageId, category: 'other', priority, subject: subject || NO_SUBJECT }, messages);
  if (!ref) return { did: 'nothing', why: 'again' };
  void tellOperators();

  // Both at once. The ticket is made: if one of them fails, it is said in the log and nothing is lost.
  const [answered] = await Promise.all([
    answer(mail, ref, subject, email.id, secret),
    notifyOperator('SUPPORT_TICKET', { ref, category: 'other', priority, byEmail: true }),
  ]);
  return { did: 'ticket', ref, answered };
}

/** The reference of the new ticket, or null when another copy of the same notice made it first. */
async function create(emailId: string, ticket: { wallet: string; email: string; emailLang: string; emailLastId: string | null; category: string; priority: string; subject: string }, messages: Row[]): Promise<string | null> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const ref = makeTicketRef();
    try {
      await prisma.$transaction([prisma.supportInbound.create({ data: { id: emailId } }), prisma.supportTicket.create({ data: { ...ticket, ref, messages: { create: messages } } })]);
      return ref;
    } catch (e) {
      if (!clash(e)) throw e;
      if (await seen(emailId)) return null; // otherwise the reference was taken: another one
    }
  }
  throw new Error('Could not allocate a ticket reference');
}

async function answer(mail: Read, ref: string, subject: string, emailId: string, secret: boolean): Promise<boolean> {
  if (!mail.proved) return false;
  const room = await checkRateLimit('all', { max: ANSWERS_PER_HOUR, windowSec: 3600, prefix: 'rl:support-answers' });
  if (!room.allowed) { logger.warn('support: no more automatic answers this hour', { ref }); return false; }
  try { await sendReceived({ ref, subject, email: mail.address, lang: mail.lang, messageId: mail.messageId }, emailId, secret); return true; } catch (e) {
    logger.warn('support: the automatic answer did not leave', { ref, reason: (e as Error)?.message ?? null }); return false;
  }
}
