/**
 * lib/support/mail.ts (server only): the letters of support, from help@ledgerchat.org and inside the conversation the person
 * started (1 Jan 2027). Their pictures travel with them, so opening one asks nothing of our server.
 */
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { Resend } from 'resend';
import { letterHtml, letterPictures, letterText, type Letter } from '@/lib/email-letter';
import { NO_SUBJECT, answerLetter, isLetterLang, letterSubject, receivedLetter, type LetterLang } from './letters';

/** The one address people write to, and the one that answers. */
export const SUPPORT_ADDRESS = 'help@ledgerchat.org';
/** The one that /.well-known/security.txt gave until 2 January 2027, and that whoever looks for faults may still have. It is read, and as urgent. */
export const SECURITY_ADDRESS = 'security@ledgerchat.org';
const LIMIT_MS = 10_000;

const attach = (ids: string[]) => Promise.all(ids.map(async (id) => ({
  filename: `${id}.png`, contentType: 'image/png', contentId: id, content: await readFile(path.join(process.cwd(), 'public', 'brand', 'ledger-chat', 'mail', `${id}.png`)),
})));

async function send(to: string, subject: string, letter: Letter, key: string, headers: Record<string, string>): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY; if (!apiKey) throw new Error('RESEND_API_KEY is not set.');
  const attachments = await attach(letterPictures(letter));
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<never>((_, no) => { timer = setTimeout(() => no(new Error('Resend took too long')), LIMIT_MS); });
  try {
    // The key: trying again after a silence does not send it twice.
    const { error } = await Promise.race([new Resend(apiKey).emails.send({ from: `Ledger Chat <${SUPPORT_ADDRESS}>`, to, subject, html: letterHtml(letter), text: letterText(letter), headers, attachments }, { idempotencyKey: key }), late]);
    // The name of the failure only: the service writes the address in its message.
    if (error) throw new Error(`Resend answered ${String((error as { name?: string }).name ?? 'an error').replace(/[^\w -]/g, '').slice(0, 40)}`);
  } finally { clearTimeout(timer); }
}
const thread = (id: string | null | undefined): Record<string, string> => (id ? { 'In-Reply-To': id, References: id } : {});

/** «We have your message», at once. It says it is automatic in the way programs read, so another robot does not answer it. */
export async function sendReceived(t: { ref: string; subject: string; email: string; lang: LetterLang; messageId: string | null }, emailId: string, secret: boolean): Promise<void> {
  await send(t.email, letterSubject(t.ref, t.subject), receivedLetter({ ref: t.ref, subject: t.subject, lang: t.lang, at: new Date() }, secret), `support-received/${emailId}`,
    { ...thread(t.messageId), 'Auto-Submitted': 'auto-replied', 'X-Auto-Response-Suppress': 'All' });
}

/** What the operator wrote in the panel. */
export async function sendAnswer(t: { id: string; ref: string; subject: string; email: string; emailLang?: string | null; emailLastId?: string | null; messages?: unknown[] }, text: string): Promise<void> {
  const key = createHash('sha256').update(JSON.stringify([t.id, t.messages?.length ?? 0, text])).digest('hex');
  // The same subject as the first letter: Gmail splits a conversation whose subject changes.
  const subject = t.subject === NO_SUBJECT ? '' : t.subject;
  await send(t.email, letterSubject(t.ref, subject), answerLetter({ ref: t.ref, subject, lang: isLetterLang(t.emailLang) ? t.emailLang : 'en' }, text), `support-answer/${key}`, thread(t.emailLastId));
}
