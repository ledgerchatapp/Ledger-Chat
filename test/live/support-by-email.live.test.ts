/**
 * An email to help@ledgerchat.org against a real Postgres (1 Jan 2027). It only runs when it is given a database of its own
 * with the tables already made: it writes tickets in it. The access matrix runs it in GitHub.
 *
 *   SUPPORT_TEST_DATABASE_URL=postgresql://postgres@localhost:5432/scratch npx vitest run test/live/support-by-email.live.test.ts
 *
 * What a database made by hand cannot say is here: that two notices at the same moment make one ticket, and that a ticket is
 * written whole or not at all. The network is made here, and nothing leaves.
 */
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

const URL_OF_TEST = process.env.SUPPORT_TEST_DATABASE_URL;
vi.hoisted(() => { if (process.env.SUPPORT_TEST_DATABASE_URL) process.env.DATABASE_URL = process.env.SUPPORT_TEST_DATABASE_URL; });
vi.mock('@/lib/security/rateLimiter', async (o) => ({ ...(await o() as object), checkRateLimit: async () => ({ allowed: true }) }));
vi.mock('@/lib/push/notifyOwnDevices', () => ({ notifyOwnDevices: async () => false }));

import { prisma } from '@/lib/prisma';
import { receiveEmail } from '@/lib/support/by-email';
import { addMessage, getTicket, listTicketsForOperator } from '@/lib/support/store';
import { sendAnswer } from '@/lib/support/mail';
import { mailOwner, type ReceivedEmail } from '@/lib/support/inbound';

const run = Date.now().toString(36); let n = 0, sent: { to: string; subject: string }[] = [], sms = 0;
const email = (change: Partial<ReceivedEmail> = {}): ReceivedEmail => ({ id: `${run}-${++n}`, from: `Ana <ana-${run}-${n}@example.org>`, to: ['help@ledgerchat.org'], subject: 'No puedo entrar', text: 'Hola, no puedo entrar en mi cuenta.', html: null, message_id: `<${run}-${n}@example.org>`, headers: {}, authentication: { spf: 'pass', dkim: 'pass', dmarc: 'pass' }, ...change });
const ticketsOf = (e: ReceivedEmail) => prisma.supportTicket.findMany({ where: { wallet: mailOwner(e.from.match(/<(.+)>/)![1]) }, include: { messages: { orderBy: { createdAt: 'asc' } } }, orderBy: { createdAt: 'asc' } });

beforeEach(() => {
  sent = []; sms = 0;
  for (const [k, v] of Object.entries({ RESEND_API_KEY: 're_x', SUPPORT_ALERT_PHONE: '+40700000000', TWILIO_ACCOUNT_SID: 'AC1', TWILIO_AUTH_TOKEN: 't', TWILIO_FROM: 'LedgerChat', OPS_ALERT_WALLETS: '', OPS_ALERT_EMAIL: '', SUPPORT_WEBHOOK_URL: '', MODERATION_WEBHOOK_URL: '' })) vi.stubEnv(k, v);
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (String(url).includes('api.twilio.com')) { sms++; return new Response('{}', { status: 201 }); }
    if (String(url).endsWith('/emails')) { sent.push(JSON.parse(String(init.body))); return new Response('{"id":"x"}', { status: 200, headers: { 'content-type': 'application/json' } }); }
    throw new Error(`unexpected ${url}`);
  });
});
afterAll(async () => { if (URL_OF_TEST) await prisma.$disconnect(); });

describe.skipIf(!URL_OF_TEST)('an email and the real tables', () => {
  it('a ticket, its words, an SMS and a letter; the operator reads it and answers', async () => {
    const e = email(); const r = await receiveEmail(e); expect(r).toMatchObject({ did: 'ticket', answered: true });
    const [t] = await ticketsOf(e); expect(t).toMatchObject({ status: 'OPEN', category: 'other', emailLang: 'es', emailLastId: e.message_id }); expect(t.messages.map((m) => m.body)).toEqual([e.text]);
    expect([sms, sent.length]).toEqual([1, 1]);
    expect((await listTicketsForOperator({ status: 'active' })).some((x: { ref: string }) => x.ref === t.ref)).toBe(true);
    const full = await getTicket(t.id, null); await sendAnswer({ ...full!, email: full!.email! }, 'Abre ledgerchat.org/connect.'); await addMessage(t.id, 'OPEN', 'operator', '0xop', 'Abre ledgerchat.org/connect.');
    expect(sent[1]).toMatchObject({ to: t.email, subject: `Re: No puedo entrar [${t.ref}]` }); expect((await ticketsOf(e))[0].status).toBe('WAITING_USER');
    // Nobody reaches it with an account, and an account never has that name.
    expect(await getTicket(t.id, `0x${'1'.repeat(40)}`)).toBeNull();
  });

  it('the same notice twenty times at once: one ticket, one SMS, one letter', async () => {
    const e = email(); const all = await Promise.all(Array.from({ length: 20 }, () => receiveEmail(e)));
    expect(all.filter((r) => r.did === 'ticket')).toHaveLength(1); expect(await ticketsOf(e)).toHaveLength(1); expect([sms, sent.length]).toEqual([1, 1]);
  });

  it('a reply opens again a ticket that was resolved, once', async () => {
    const e = email(); await receiveEmail(e); const [t] = await ticketsOf(e); await prisma.supportTicket.update({ where: { id: t.id }, data: { status: 'RESOLVED', closedAt: new Date() } });
    const reply = email({ from: e.from, subject: `Re: [${t.ref}]`, text: 'Sigue igual.' }); await Promise.all([receiveEmail(reply), receiveEmail(reply), receiveEmail(reply)]);
    const [after] = await ticketsOf(e); expect(after).toMatchObject({ status: 'OPEN', closedAt: null, emailLastId: reply.message_id }); expect(after.messages.map((m) => m.body)).toEqual([e.text, 'Sigue igual.']); expect(sent).toHaveLength(1);
  });

  it('five a day from one address, and what cannot be stored leaves nothing behind', async () => {
    const e = email(); for (let i = 0; i < 7; i++) await receiveEmail({ ...e, id: `${e.id}-${i}` });
    expect(await ticketsOf(e)).toHaveLength(5);
    const bad = email(), spy = vi.spyOn(prisma, '$transaction').mockRejectedValueOnce(new Error('the connection was lost'));
    await expect(receiveEmail(bad)).rejects.toThrow(); spy.mockRestore(); expect(await ticketsOf(bad)).toHaveLength(0);
    expect(await receiveEmail(bad)).toMatchObject({ did: 'ticket' }); // Resend comes back with it, and now it is in.
  });
});
