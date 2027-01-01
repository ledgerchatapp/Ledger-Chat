/** The SMS of the operator (lib/ops/sms.ts): who it comes from, where it goes, and what happens when Twilio fails. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { plain, smsConfigured, smsOperator } from '@/lib/ops/sms';

const SERVICE = `MG${'0a'.repeat(16)}`; let calls: { url: string; body: URLSearchParams; auth: string | null }[], answers: (() => Response | Promise<Response>)[];
const ok = () => new Response('{"sid":"SM1","status":"queued"}', { status: 201 }), no = (status: number, code: number) => () => new Response(JSON.stringify({ code, message: 'for +40700000000' }), { status });
const now = async () => undefined;
beforeEach(() => {
  calls = []; answers = [];
  for (const [k, v] of Object.entries({ SUPPORT_ALERT_PHONE: '+40 (700) 000 000', TWILIO_ACCOUNT_SID: 'AC1', TWILIO_AUTH_TOKEN: 'tok', TWILIO_FROM: 'LedgerChat' })) vi.stubEnv(k, v);
  vi.stubGlobal('fetch', async (url: string, init: any) => { calls.push({ url, body: new URLSearchParams(init.body), auth: new Headers(init.headers).get('authorization') }); return (answers.shift() ?? ok)(); });
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe('what Twilio is asked', () => {
  it('the number as people write it, the name, and the account only in its header', async () => {
    expect(await smsOperator('Nuevo ticket: menor en riesgo, apelación', now)).toEqual({ sent: true }); const [c] = calls;
    expect(c.url).toBe('https://api.twilio.com/2010-04-01/Accounts/AC1/Messages.json'); expect(Object.fromEntries(c.body)).toEqual({ To: '+40700000000', From: 'LedgerChat', Body: 'Nuevo ticket: menor en riesgo, apelacion' });
    expect(c.auth).toBe(`Basic ${Buffer.from('AC1:tok').toString('base64')}`);
  });
  it.each([['LedgerChat', { From: 'LedgerChat' }], ['+1 555 000 1111', { From: '+15550001111' }], [SERVICE, { MessagingServiceSid: SERVICE }]])('from %s', async (from, sent) => {
    vi.stubEnv('TWILIO_FROM', from); await smsOperator('x', now); expect(Object.fromEntries(calls[0].body)).toMatchObject(sent);
  });
  it.each([['TWILIO_FROM', 'Ledger Chat App'], ['TWILIO_FROM', '12345'], ['TWILIO_FROM', ''], ['SUPPORT_ALERT_PHONE', '0700000000'], ['SUPPORT_ALERT_PHONE', ''], ['TWILIO_AUTH_TOKEN', '']])('%s = «%s»: nothing is asked', async (k, v) => {
    vi.stubEnv(k, v); expect(smsConfigured()).toBe(false); expect(await smsOperator('x', now)).toEqual({ sent: false, why: 'not configured' }); expect(calls).toEqual([]);
  });
});

describe('when it fails', () => {
  it('what can pass is tried once more', async () => {
    for (const first of [no(503, 20503), no(429, 20429), () => Promise.reject(new TypeError('network')), () => Promise.reject(Object.assign(new Error('x'), { name: 'TimeoutError' }))]) { calls = []; answers = [first]; expect(await smsOperator('x', now)).toEqual({ sent: true }); expect(calls).toHaveLength(2); }
  });
  it('a refusal is not, and the reason never has the number', async () => {
    answers = [no(400, 21608)]; expect(await smsOperator('x', now)).toEqual({ sent: false, why: 'Twilio 400 (21608)' }); expect(calls).toHaveLength(1);
    answers = [no(500, 1), no(500, 1)]; expect(JSON.stringify(await smsOperator('x', now))).not.toContain('700');
  });
});

it('always one SMS of plain letters', () => { expect(plain('«Niño» — ¿qué? 👋 '.repeat(40))).toMatch(/^[\x20-\x7e]{1,160}$/); });
