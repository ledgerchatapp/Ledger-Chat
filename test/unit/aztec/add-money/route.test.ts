/** Our server's part of adding money (app/api/beta/add-money): who may ask, what goes out, and that nothing is written down. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';
import { documentNeededFor } from '@/lib/access/chat-without-document';
import { shieldPins } from '@/lib/aztec/add-money/pins';
import { isMoneyPath } from '@/lib/security/geoPolicy';

const h = vi.hoisted(() => ({ wallet: vi.fn(), limit: vi.fn(), flag: vi.fn() }));
vi.mock('@/lib/security/requireWallet', () => ({ requireWallet: h.wallet }));
vi.mock('@/lib/security/rateLimiter', () => ({ checkRateLimit: h.limit }));
vi.mock('@/lib/aztec/add-money/flag', () => ({ addMoneyAvailability: h.flag }));
import { POST } from '@/app/api/beta/add-money/route';

const TOKEN = 'eyJhbGciOi.secret.token';
const out = vi.fn(async (_u: string, _i: RequestInit) => new Response('{"ok":1}', { status: 201 }));
const logs: string[] = [];
const ask = (body: unknown, headers: Record<string, string> = {}) => POST(new NextRequest('https://ledgerchat.org/api/beta/add-money', { method: 'POST', headers: { 'content-type': 'application/json', cookie: 'hl_session=private', 'x-forwarded-for': '9.9.9.9', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) }));

beforeEach(() => {
  out.mockClear();
  vi.stubGlobal('fetch', out);
  h.wallet.mockResolvedValue({ walletAddress: `0x${'1'.repeat(40)}` });
  h.limit.mockResolvedValue({ allowed: true });
  h.flag.mockReturnValue({ ok: true, pins: shieldPins(), newDeposits: true });
  logs.length = 0;
  for (const m of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, m).mockImplementation((...a) => { logs.push(a.map(String).join(' ')); });
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('who may ask', () => {
  it('only somebody signed in, while it is on, and not without end', async () => {
    h.wallet.mockResolvedValueOnce({ errorResponse: NextResponse.json({}, { status: 401 }) });
    expect((await ask({ op: 'nonce' })).status).toBe(401);
    h.flag.mockReturnValueOnce({ ok: false, reason: 'flag-off' });
    expect((await ask({ op: 'nonce' })).status).toBe(404);
    h.flag.mockReturnValueOnce({ ok: true, pins: shieldPins(), newDeposits: false });
    expect((await ask({ op: 'nonce' })).status).toBe(404);
    h.limit.mockResolvedValueOnce({ allowed: false });
    expect((await ask({ op: 'nonce' })).status).toBe(429);
    expect(out).not.toHaveBeenCalled();
  });
  it('its address is one of money: the country and the document are asked before it', () => {
    expect(isMoneyPath('/api/beta/add-money')).toBe(true);
    expect(documentNeededFor('/api/beta/add-money', true)).toBe(true);
  });
});

describe('what goes out and comes back', () => {
  it('Shield\'s answer as it came, and nothing of the person\'s request but the question', async () => {
    const r = await ask({ op: 'passport', token: TOKEN, amount: '5000000', portalAddress: '0xevil', url: 'https://evil.example' });
    expect([r.status, await r.json(), r.headers.get('cache-control')]).toEqual([200, { status: 201, text: '{"ok":1}' }, 'no-store']);
    const [url, init] = out.mock.calls[0];
    expect(url).toBe('https://shield.human.tech/api/attestation/passport');
    expect(JSON.parse(String(init.body))).toEqual({ portalAddress: shieldPins()!.l1Portal, direction: 'L1_TO_L2', amount: '5000000' });
    expect(init.headers).toEqual({ accept: 'application/json, text/plain', 'X-Clean-Client': 'ledger-chat', 'Content-Type': 'application/json', Authorization: `Bearer ${TOKEN}` });
  });
  it('refuses any other question, a big one and a broken one', async () => {
    for (const bad of [{ op: 'admin' }, { op: 'passport', token: TOKEN, amount: '100000001' }, {}, '[]', 'null', '{']) expect((await ask(bad)).status).toBe(400);
    expect((await ask({ op: 'nonce', message: 'x'.repeat(30_000) })).status).toBe(413);
    expect(out).not.toHaveBeenCalled();
  });
  it('says so when Shield does not answer, or answers without end; and writes down no address, amount or token', async () => {
    out.mockRejectedValueOnce(new TypeError(`fetch failed ${TOKEN}`));
    expect((await ask({ op: 'passport', token: TOKEN, amount: '5000000' })).status).toBe(502);
    out.mockResolvedValueOnce(new Response('a'.repeat(20_001)));
    expect((await ask({ op: 'nonce' })).status).toBe(502);
    expect(logs).toEqual(['[add money] Shield did not answer (TypeError)', '[add money] Shield did not answer (Error)']);
  });
});
