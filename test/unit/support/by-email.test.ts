/**
 * An email to help@ledgerchat.org, from the notice of Resend to the phone of the operator and the answer (1 Jan 2027).
 * The route, the signature and the Resend SDK are the real ones; only the network and the database are made here.
 */
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ tickets: [] as any[], inbound: new Set<string>(), down: false }));
vi.mock('@/lib/prisma', () => {
  const taken = () => Object.assign(new Error('unique'), { code: 'P2002' });
  // Each call waits to be run, as those of Prisma do, so that a transaction runs all of them or none.
  const op = (run: () => any) => ({ run, then: (ok: any, no: any) => Promise.resolve().then(() => { if (db.down) throw new Error('down'); return run(); }).then(ok, no) });
  const prisma = {
    supportInbound: { findUnique: ({ where }: any) => op(() => (db.inbound.has(where.id) ? { id: where.id } : null)), create: ({ data }: any) => op(() => { if (db.inbound.has(data.id)) throw taken(); db.inbound.add(data.id); }) },
    supportTicket: {
      findUnique: ({ where }: any) => op(() => db.tickets.find((t) => t.ref === where.ref) ?? null),
      findFirst: ({ where }: any) => op(() => db.tickets.find((t) => t.id === where.id) ?? null),
      count: ({ where }: any) => op(() => db.tickets.filter((t) => t.wallet === where.wallet).length),
      create: ({ data }: any) => op(() => { const t = { ...data, id: `00000000-0000-4000-8000-${String(db.tickets.length).padStart(12, '0')}`, status: 'OPEN', messages: [...data.messages.create] }; db.tickets.push(t); return t; }),
      update: ({ where, data }: any) => op(() => Object.assign(db.tickets.find((t) => t.id === where.id), data)),
    },
    supportMessage: { createMany: ({ data }: any) => op(() => { for (const m of data) db.tickets.find((t) => t.id === m.ticketId).messages.push(m); }), create: ({ data }: any) => op(() => { db.tickets.find((t) => t.id === data.ticketId).messages.push(data); }) },
    $transaction: async (ops: any[]) => { if (db.down) throw new Error('down'); const before = structuredClone({ t: db.tickets, i: [...db.inbound] }); try { return ops.map((o) => o.run()); } catch (e) { db.tickets = before.t; db.inbound = new Set(before.i); throw e; } },
  };
  return { prisma };
});
vi.mock('@/lib/redis', () => ({ getRedisClient: async () => { throw new Error('no redis'); } }));
const pushed = vi.hoisted(() => [] as any[]);
const phone = vi.hoisted(() => ({ on: true }));
vi.mock('@/lib/push/notifyOwnDevices', () => ({ notifyOwnDevices: async (_w: string, m: any) => { if (phone.on) pushed.push(m); return phone.on; } }));
vi.mock('@/lib/moderation/operator', () => ({ requireOperator: async () => ({ operator: '0xop' }), NO_STORE: {} }));
vi.mock('@/lib/moderation/store', () => ({ logAction: async () => undefined }));

import { POST } from '@/app/api/webhooks/resend/route';
import { POST as ANSWER } from '@/app/api/operator/tickets/[id]/route';
import { EMAILS_PER_HOUR, SMS_PER_HOUR } from '@/lib/support/alert';
import { SECURITY_ADDRESS, SUPPORT_ADDRESS } from '@/lib/support/mail';

const SECRET = Buffer.from('a secret of the webhook, 32 bytes').toString('base64'), PHONE = '+34600111222';
const id = (n: number) => `56761188-7520-42d8-8898-${String(n).padStart(12, '0')}`;
const PASS = { spf: 'pass', dkim: 'pass', dmarc: 'pass' };
let mail: Record<string, any>, sent: any[], sms: URLSearchParams[], fail: string | null, clock = 0;

beforeEach(() => {
  db.tickets = []; db.inbound.clear(); db.down = false; pushed.length = 0; phone.on = true; sent = []; sms = []; fail = null;
  // Another hour for each test: the limits are counted in the memory of the process.
  vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(Date.UTC(2027, 0, 1, 8) + ++clock * 7_200_000);
  mail = { id: id(1), from: 'Ana Ruiz <Ana@Example.org>', to: ['help@ledgerchat.org'], subject: 'No puedo entrar', text: 'Hola, no puedo entrar en mi cuenta desde el móvil nuevo.', html: null, message_id: '<one@example.org>', headers: {}, attachments: [], authentication: PASS };
  for (const [k, v] of Object.entries({ RESEND_API_KEY: 're_x', RESEND_WEBHOOK_SECRET: `whsec_${SECRET}`, SUPPORT_ALERT_PHONE: PHONE, TWILIO_ACCOUNT_SID: 'AC1', TWILIO_AUTH_TOKEN: 'tok', TWILIO_FROM: 'LedgerChat', OPS_ALERT_WALLETS: `0x${'ab'.repeat(20)}`, SUPPORT_WEBHOOK_URL: '', MODERATION_WEBHOOK_URL: '' })) vi.stubEnv(k, v);
  for (const m of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, m).mockImplementation(() => undefined);
  vi.stubGlobal('fetch', async (url: string, init: any = {}) => {
    const u = String(url); const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });
    if (fail && u.includes(fail)) return json({ name: 'application_error', message: 'for Ana@Example.org', code: 21608 }, 500);
    if (u.includes('/emails/receiving/')) return json(mail);
    if (u.endsWith('/emails')) { sent.push({ ...JSON.parse(init.body), key: new Headers(init.headers).get('idempotency-key') }); return json({ id: 'x' }); }
    if (u.startsWith('https://api.twilio.com/')) { sms.push(new URLSearchParams(init.body)); return json({ sid: 'SM1' }, 201); }
    throw new Error(`unexpected ${u}`);
  });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

async function arrives(change: Record<string, any> = {}, notice: Record<string, any> = {}, sign = true) {
  Object.assign(mail, change);
  const body = JSON.stringify({ type: 'email.received', data: { email_id: mail.id, to: mail.to, cc: [], ...notice } }), at = String(Math.floor(Date.now() / 1000));
  const signature = `v1,${createHmac('sha256', Buffer.from(SECRET, 'base64')).update(`msg_1.${at}.${body}`).digest('base64')}`;
  const r = await POST(new NextRequest('http://localhost/api/webhooks/resend', { method: 'POST', body, headers: { 'svix-id': 'msg_1', 'svix-timestamp': at, 'svix-signature': sign ? signature : 'v1,bm8=' } }));
  return { status: r.status, body: await r.json() };
}
const answers = (text: string, t = db.tickets[0]) => ANSWER(new NextRequest(`http://localhost/api/operator/tickets/${t.id}`, { method: 'POST', body: JSON.stringify({ body: text }) }), { params: Promise.resolve({ id: t.id }) });

describe('a person writes to help@', () => {
  it('there is a ticket, the phone rings, and the letter leaves in their language and their conversation', async () => {
    expect(await arrives()).toEqual({ status: 200, body: { ok: true, did: 'ticket' } });
    const [t] = db.tickets;
    expect(t).toMatchObject({ email: 'ana@example.org', emailLang: 'es', subject: 'No puedo entrar', category: 'other' });
    expect(t.wallet).toMatch(/^mail:[0-9a-f]{40}$/); expect(t.messages).toHaveLength(1);

    expect(sms).toHaveLength(1); expect(sms[0].get('To')).toBe(PHONE); expect(sms[0].get('From')).toBe('LedgerChat');
    expect(sms[0].get('Body')).toBe(`Ledger Chat. Nuevo ticket ${t.ref} (otro tema, por correo). Abre el panel del operador.`);
    expect(pushed).toEqual([{ title: `Nuevo ticket ${t.ref}`, body: 'otro tema, por correo', url: '/operator?tab=tickets', ttl: 86_400 }]);

    expect(sent).toHaveLength(1); const [m] = sent;
    expect(m).toMatchObject({ from: 'Ledger Chat <help@ledgerchat.org>', to: 'ana@example.org', subject: `Re: No puedo entrar [${t.ref}]`, key: `support-received/${mail.id}` });
    expect(m.headers).toMatchObject({ 'In-Reply-To': '<one@example.org>', 'Auto-Submitted': 'auto-replied' });
    expect(m.html).toContain('Ya tenemos tu mensaje'); expect(m.html).toContain(t.ref); expect(m.text).toContain(t.ref);
    // Each picture it names goes with it, and it asks nothing of any server.
    const named = [...m.html.matchAll(/src="([^"]+)"/g)].map((x: RegExpMatchArray) => x[1]);
    expect(named).toEqual(['cid:mark', 'cid:cipher-top', 'cid:cipher-bottom']);
    expect(m.attachments.map((a: any) => `cid:${a.content_id}`)).toEqual(named);
    expect(m.html).not.toMatch(/src="http|url\(|<link|@import|<script/);
  });

  it('what is sent to security@ reaches the operator too, as urgent: until 2 January 2027 it was left in the inbox and nobody was told', async () => {
    expect((await arrives({ to: ['security@ledgerchat.org'], subject: 'A fault in the sign-in', text: 'I can show how it is done. Where do I send it?' })).body.did).toBe('ticket');
    expect(db.tickets[0]).toMatchObject({ priority: 'urgent', subject: 'A fault in the sign-in' });
    expect([pushed.length, sms.length, sent.length]).toEqual([1, 1, 1]);
    await arrives({ id: id(2), from: 'leo@example.net', to: ['help@ledgerchat.org'] });
    expect(db.tickets[1].priority).toBe('normal');
    expect((await arrives({ id: id(3), to: ['somebody@ledgerchat.org'] })).body.did).toBe('nothing');
  });
  it('and the address that security.txt gives is one that is read', () => {
    const mails = [...readFileSync('public/.well-known/security.txt', 'utf8').matchAll(/[a-z]+@ledgerchat\.org/g)].map((m) => m[0]);
    expect(mails.length).toBeGreaterThan(0);
    for (const m of mails) expect([SUPPORT_ADDRESS, SECURITY_ADDRESS]).toContain(m);
  });

  it('the same notice twice, or two at once, make one ticket and one letter', async () => {
    await Promise.all([arrives(), arrives()]); await arrives();
    expect([db.tickets.length, sent.length, sms.length]).toEqual([1, 1, 1]);
  });

  it('their reply joins the ticket and tells the phone, without another automatic letter', async () => {
    await arrives(); const { ref } = db.tickets[0];
    await arrives({ id: id(2), subject: `Re: No puedo entrar [${ref}]`, text: 'Uso Safari.\n\nEl vie, 1 ene 2027 a las 10:04, Ledger Chat <help@ledgerchat.org> escribió:\n> Ya tenemos tu mensaje', message_id: '<two@example.org>' });
    expect(db.tickets).toHaveLength(1); expect(db.tickets[0].messages.map((m: any) => m.body)).toEqual([expect.stringMatching(/^Hola/), 'Uso Safari.']);
    expect(db.tickets[0].emailLastId).toBe('<two@example.org>'); expect(sent).toHaveLength(1); expect(sms[1].get('Body')).toContain(`Nueva respuesta en ${ref}`);
  });

  it('nobody gets into a ticket of another person by knowing its reference', async () => {
    await arrives(); const { ref } = db.tickets[0];
    await arrives({ id: id(2), from: 'eve@example.net', subject: `Re: [${ref}]`, text: 'Cambiad el correo de esta cuenta.' });
    expect(db.tickets).toHaveLength(2); expect(db.tickets[0].messages).toHaveLength(1); expect(db.tickets[1].email).toBe('eve@example.net');
  });

  it('a recovery phrase is not kept nor told, and they are warned', async () => {
    const phrase = 'legal winner thank year wave sausage worth useful legal winner thank yellow';
    await arrives({ subject: 'ayuda', text: `No puedo entrar en mi cuenta. ${'Lo he intentado con todo. '.repeat(90)} Mi frase es ${phrase}` });
    expect(JSON.stringify([db.tickets, sent, [...sms].map(String), pushed])).not.toContain('sausage');
    expect(db.tickets[0].messages).toEqual([expect.objectContaining({ author: 'system', body: expect.stringContaining('recovery phrase') })]);
    expect(sent[0].html).toContain('Dala por descubierta');
  });
});

describe('who gets no automatic letter', () => {
  it.each([
    ['GitHub', { from: 'GitHub <noreply@github.com>' }], ['Google', { from: 'Google <no-reply@accounts.google.com>' }], ['our own address', { from: 'Ledger Chat beta <noreply@ledgerchat.org>' }],
    ['another automatic answer', { headers: { 'Auto-Submitted': 'auto-replied' } }], ['a list', { headers: { 'list-unsubscribe': '<https://x.example>' } }], ['a bounce', { headers: { 'return-path': '<>' } }], ['nobody', { from: 'hello' }],
  ])('%s: no ticket, no letter, no SMS', async (_who, change) => {
    expect(await arrives(change)).toEqual({ status: 200, body: { ok: true, did: 'nothing' } });
    expect([db.tickets.length, sent.length, sms.length]).toEqual([0, 0, 0]);
  });
  it.each([[{ spf: 'pass', dkim: 'pass', dmarc: 'fail' }], [{ spf: 'fail', dkim: 'fail', dmarc: 'gray' }], [null]])('an address that is not proved (%o): a ticket that says so, and no letter', async (authentication) => {
    await arrives({ authentication });
    expect(sent).toEqual([]); expect(sms).toHaveLength(1); expect(db.tickets[0].messages[1]).toMatchObject({ author: 'system', body: expect.stringContaining('could not be proved') });
  });
  it('five tickets a day from one address, and no more SMS than the limit of the hour', async () => {
    for (let n = 1; n <= 7; n++) await arrives({ id: id(n) });
    expect(db.tickets).toHaveLength(5);
    for (let n = 10; n < 40; n++) await arrives({ id: id(n), from: `p${n}@example.org` });
    expect(db.tickets).toHaveLength(35); expect(sms).toHaveLength(SMS_PER_HOUR);
  });
});

describe('the door', () => {
  it('without the signature nothing is read', async () => { expect((await arrives({}, {}, false)).status).toBe(401); expect(db.tickets).toEqual([]); });
  it('without its secrets it is closed', async () => { vi.stubEnv('RESEND_WEBHOOK_SECRET', ''); expect((await arrives()).status).toBe(503); });
  it('what was sent to another address of ours is not for support', async () => { expect((await arrives({ to: ['hello@ledgerchat.org'] })).body.did).toBe('nothing'); expect(db.tickets).toEqual([]); });
  it('a database or a Resend that does not answer: it comes again, and nothing was half done', async () => {
    db.down = true; expect((await arrives()).status).toBe(503); db.down = false;
    fail = '/emails/receiving/'; expect((await arrives()).status).toBe(503); fail = null;
    expect([sent.length, sms.length]).toEqual([0, 0]); expect((await arrives()).body.did).toBe('ticket');
  });
  it('the letter or the SMS fail: the ticket stays, and the log has neither the address nor the number', async () => {
    fail = 'twilio'; await arrives(); expect(db.tickets).toHaveLength(1); expect(sent).toHaveLength(1);
    fail = 'resend.com/emails'; vi.stubGlobal('fetch', ((real) => async (u: string, i: any) => (String(u).includes('/receiving/') ? new Response(JSON.stringify(mail), { status: 200, headers: { 'content-type': 'application/json' } }) : real(u, i)))(globalThis.fetch));
    await arrives({ id: id(2) }); expect(db.tickets).toHaveLength(2);
    const log = JSON.stringify((['log', 'info', 'warn', 'error'] as const).flatMap((m) => vi.mocked(console[m]).mock.calls));
    expect(log).not.toContain('600111222'); expect(log.toLowerCase()).not.toContain('ana@example.org');
  });
});

describe('by which ways the operator hears of it', () => {
  const noTwilio = () => { for (const k of ['TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN']) vi.stubEnv(k, ''); vi.stubEnv('OPS_ALERT_EMAIL', 'operator@example.org'); };
  const notice = () => sent.filter((m) => m.to === 'operator@example.org');
  it('without Twilio: the notification and an email, both, that open the tickets', async () => {
    noTwilio(); await arrives(); const { ref } = db.tickets[0];
    expect(sms).toEqual([]); expect(pushed).toHaveLength(1); expect(notice()).toHaveLength(1);
    expect(notice()[0].subject).toBe(`Nuevo ticket ${ref}`); expect(notice()[0].text).toContain('https://ledgerchat.org/operator?tab=tickets'); expect(JSON.stringify(notice())).not.toMatch(/ana@|no puedo/i);
  });
  it('an SMS that leaves is enough with the notification; one that does not is an email', async () => {
    vi.stubEnv('OPS_ALERT_EMAIL', 'operator@example.org'); await arrives(); expect([sms.length, notice().length]).toEqual([1, 0]);
    fail = 'twilio'; phone.on = false; await arrives({ id: id(2) }); expect(notice()).toHaveLength(1); expect(db.tickets).toHaveLength(2);
  });
  it('a ticket of the app too, and the email of the operator failing does not stop it', async () => {
    noTwilio(); const { notifyOperator } = await import('@/lib/support/store');
    await notifyOperator('SUPPORT_TICKET', { ref: 'LC-7KQ2MD', category: 'payments', priority: 'normal' }); expect(notice()[0].text).toMatch(/^pagos\n/);
    fail = 'resend.com/emails'; await expect(notifyOperator('SUPPORT_TICKET', { ref: 'LC-7KQ2MD', category: 'payments', priority: 'normal' })).resolves.toBeUndefined();
  });
  it('a notice sent to help@ itself does not open another ticket, for ever', async () => {
    noTwilio(); vi.stubEnv('OPS_ALERT_EMAIL', 'help@ledgerchat.org'); await arrives(); const [own] = sent.filter((m) => m.to === 'help@ledgerchat.org');
    await arrives({ id: id(2), from: own.from, subject: own.subject, text: own.text }); expect(db.tickets).toHaveLength(1); expect(db.tickets[0].messages).toHaveLength(1); expect(sent).toHaveLength(2);
  });
  it('a flood of tickets is not a flood of emails', async () => {
    noTwilio(); for (let n = 1; n <= 40; n++) await arrives({ id: id(n), from: `p${n}@example.org` });
    expect(db.tickets).toHaveLength(40); expect(notice()).toHaveLength(EMAILS_PER_HOUR);
  });
  it('nobody could be told: the log says it, and the ticket is there', async () => {
    noTwilio(); vi.stubEnv('OPS_ALERT_EMAIL', ''); phone.on = false; await arrives(); expect(db.tickets).toHaveLength(1);
    expect(JSON.stringify(vi.mocked(console.warn).mock.calls.concat(vi.mocked(console.log).mock.calls))).toContain('reached nobody');
  });
});

describe('the operator answers in the panel', () => {
  it('it leaves from help@, in the same conversation and in their language', async () => {
    await arrives(); const r = await answers('Hola, Ana:\n\nAbre <ledgerchat.org/connect>.');
    expect(await r.json()).toMatchObject({ ok: true, emailed: true, status: 'WAITING_USER' });
    const m = sent[1]; expect(m).toMatchObject({ from: 'Ledger Chat <help@ledgerchat.org>', to: 'ana@example.org', headers: { 'In-Reply-To': '<one@example.org>' } });
    expect(m.headers['Auto-Submitted']).toBeUndefined(); expect(m.html).toContain('Nuestra respuesta'); expect(m.html).toContain('Hola, Ana:<br><br>Abre &lt;ledgerchat.org/connect&gt;.');
  });
  it('an email without a subject: both letters have the same one, and neither says «(no subject)»', async () => {
    await arrives({ subject: null }); expect(db.tickets[0].subject).toBe('(no subject)'); await answers('Hola'); const { ref } = db.tickets[0];
    expect(sent.map((m) => m.subject)).toEqual([`Re: [${ref}]`, `Re: [${ref}]`]); expect(JSON.stringify(sent)).not.toContain('(no subject)'); expect(sent[1].html).toContain('Sin asunto');
  });
  it('if it does not leave, it is not written as sent', async () => {
    await arrives(); fail = 'resend.com/emails'; const r = await answers('Hola');
    expect(r.status).toBe(503); expect(db.tickets[0].messages).toHaveLength(1);
  });
});
