/**
 * Shield's permission (lib/aztec/add-money/shield-api.ts): what the person signs, what leaves this page, and that
 * nothing a server answers can change the text, pass for a permission, or be shown to the person.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { parseSiweMessage } from 'viem/siwe';
import { AddMoneyError } from '@/lib/aztec/add-money/errors';
import { MAX_HELD } from '@/lib/aztec/add-money/deposit';
import { shieldRequest } from '@/lib/aztec/add-money/relay';
import { ShieldApi, askThroughServer, isSafeNonce, parseAuthorization, signInMessage, type ShieldSigner } from '@/lib/aztec/add-money/shield-api';
import { ORIGIN, USDC, openWorld, shieldService, type World } from './world';

// A whole local Ethereum, and Aztec's libraries on first use: slow to start on a busy machine.
vi.setConfig({ testTimeout: 60_000 });

const ME = '0x1cf28fb5c786f5d7587c3a97790cef3d5e4dc453d485efd0b463cb1a8e81fe42';
let w: World;
beforeAll(async () => { w = await openWorld(); }, 60_000);
const seconds = async () => (await w.pub.getBlock()).timestamp;
const reason = (p: Promise<unknown>) => p.then(() => 'no error', (e) => (e instanceof AddMoneyError ? e.reason : `other: ${e.message}`));

function setup(over: Parameters<typeof shieldService>[1] = {}, sign?: (m: string) => Promise<string>) {
  const shield = shieldService(w, over);
  const signed: string[] = [];
  const who: ShieldSigner = { l1Address: w.person.address, l2Address: ME, origin: ORIGIN, chainId: 1, signMessage: sign ?? (async (m) => { signed.push(m); return w.person.signMessage({ message: m }); }) };
  const api = new ShieldApi(shield.ask);
  return { shield, signed, who, api, ask: (amount = 10n * USDC) => api.permission(who, amount, seconds) };
}

describe('the sign-in', () => {
  it('is for this page, this network and this Aztec address, and lasts five minutes', async () => {
    const at = new Date('2026-12-30T10:00:00.000Z');
    const text = await signInMessage({ l1Address: '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48', l2Address: ME.toUpperCase().replace('0X', '0x'), origin: 'https://ledgerchat.org/wallet?x=1', chainId: 1, signMessage: async () => '' }, 'abcDEF1234567890', at);
    expect(text).toBe([
      'ledgerchat.org wants you to sign in with your Ethereum account:', '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', '',
      'Sign in to Aztec Bridge to manage your cross-chain operations.', '',
      'URI: https://ledgerchat.org', 'Version: 1', 'Chain ID: 1', 'Nonce: abcDEF1234567890', 'Issued At: 2026-12-30T10:00:00.000Z', 'Expiration Time: 2026-12-30T10:05:00.000Z',
      'Resources:', `- https://ledgerchat.org/aztec/address/${ME}`,
    ].join('\n'));
    expect(parseSiweMessage(text).domain).toBe('ledgerchat.org');
  });
  it.each(['short', 'abc def12', 'abcdefgh\nURI: https://evil.example', '<html>12345678', 'a'.repeat(129), ''])('refuses a nonce that could write into the text: %j', async (nonce) => {
    expect(isSafeNonce(nonce)).toBe(false);
    const s = setup({ nonce });
    expect(await reason(s.ask())).toBe('answer');
    expect(s.signed).toEqual([]);
  });
  it('is asked once for several deposits, and again only when Shield forgot it', async () => {
    const s = setup();
    await s.ask(); await s.ask();
    expect(s.signed).toHaveLength(1);
    s.shield.expireSessions();
    await s.ask();
    expect(s.signed).toHaveLength(2);
    s.api.signOut();
    await s.ask();
    expect(s.signed).toHaveLength(3);
  });
  it('carries the time of Ethereum when the clock of this device is wrong, and is not older than its five minutes', async () => {
    const s = setup();
    const api = new ShieldApi(s.shield.ask, () => Date.now() - 3 * 86_400_000);
    await api.permission(s.who, 10n * USDC, seconds);
    const m = parseSiweMessage(s.signed[0]);
    const chain = Number(await seconds()) * 1000;
    expect(Math.abs(m.issuedAt!.getTime() - chain)).toBeLessThan(60_000);
    expect(m.expirationTime!.getTime() - m.issuedAt!.getTime()).toBe(300_000);
  });
  it('a no, a refusal or a session for someone else stops there', async () => {
    expect(await reason(setup({}, async () => { throw Object.assign(new Error('x'), { code: 4001 }); }).ask())).toBe('rejected');
    expect(await reason(setup({}, (message) => w.other.signMessage({ message })).ask())).toBe('signin');
    expect(await reason(setup({ user: { l1Address: '0x00000000000000000000000000000000000000aa', l2Address: ME } }).ask())).toBe('answer');
    expect(await reason(setup({ user: { l1Address: w.person.address, l2Address: `0x${'11'.repeat(32)}` } }).ask())).toBe('answer');
    expect(await reason(setup({ auth: () => new Response('{"token":"a b\\nc"}') }).ask())).toBe('answer');
  });
});

describe('what leaves', () => {
  it('from our server: only the pinned host, with no cookie, and only the portal, the direction and the amount', async () => {
    const s = setup();
    await s.ask();
    for (const c of s.shield.calls) {
      expect(c.init).toMatchObject({ credentials: 'omit', cache: 'no-store', redirect: 'error' });
      expect(Object.keys(c.init.headers as object).sort().filter((h) => !['accept', 'X-Clean-Client', 'Content-Type', 'Authorization'].includes(h))).toEqual([]);
    }
    expect(s.shield.calls.at(-1)!.body).toEqual({ portalAddress: w.portal, direction: 'L1_TO_L2', amount: '10000000' });
    expect(Object.keys(s.shield.calls[1].body)).toEqual(['message', 'signature']);
    expect((s.shield.calls[0].init.headers as Record<string, string>).Authorization).toBeUndefined();
  });
});

describe('through our server', () => {
  afterEach(() => vi.unstubAllGlobals());
  const answer = (body: unknown, status = 200) => { const f = vi.fn(async (_u: string, _i: RequestInit) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status })); vi.stubGlobal('fetch', f); return f; };

  it('asks this site only, and hands back what Shield said', async () => {
    const f = answer({ status: 403, text: '{"reason":"daily_limit"}' });
    expect(await askThroughServer('passport', { token: 'tokentoken', amount: '5' })).toEqual({ status: 403, text: '{"reason":"daily_limit"}' });
    expect(f.mock.calls[0][0]).toBe('/api/beta/add-money');
    expect(f.mock.calls[0][1]).toMatchObject({ method: 'POST', credentials: 'same-origin', redirect: 'error' });
    expect(JSON.parse(String(f.mock.calls[0][1].body))).toEqual({ op: 'passport', token: 'tokentoken', amount: '5' });
  });
  it('a session that ended, a server that is down, or an answer that is not one', async () => {
    const api = () => new ShieldApi().permission(setup().who, 1_000_000n, seconds);
    for (const [body, status, expected] of [['', 401, 'session'], ['', 403, 'session'], ['', 429, 'service'], ['', 502, 'service'], ['<html>', 200, 'service'], [{ status: 'x', text: 5 }, 200, 'answer']] as const) {
      answer(body, status);
      expect([status, await reason(api())]).toEqual([status, expected]);
    }
  });
  it('the server writes the portal and the direction, and asks nothing else', () => {
    const pins = { apiUrl: 'https://shield.test', l1Portal: '0x6c34d66633ffc36be2dfddc7b0c652fbb305e74c' } as const;
    const ok = shieldRequest(pins, 'poch', { token: 'tokentoken', amount: String(MAX_HELD), portalAddress: '0xevil', direction: 'L2_TO_L1' } as never)!;
    expect(ok.url).toBe('https://shield.test/api/attestation/poch');
    expect(JSON.parse(String(ok.init.body))).toEqual({ portalAddress: pins.l1Portal, direction: 'L1_TO_L2', amount: '100000000' });
    for (const [op, p] of [
      ['passport', { token: 'tokentoken', amount: String(MAX_HELD + 1n) }], ['passport', { token: 'tokentoken', amount: '0' }], ['passport', { token: 'tokentoken', amount: '-1' }], ['passport', { token: 'tokentoken', amount: '1e5' }],
      ['passport', { amount: '5' }], ['passport', { token: 'a\r\nX-Evil: 1', amount: '5' }], ['authenticate', { message: 'x' }], ['authenticate', { message: 'x'.repeat(2001), signature: '0x11' }], ['authenticate', { message: 'x', signature: 'no' }],
      ['../admin', {}], ['constructor', {}], [undefined, {}], [{ toString: () => 'nonce' }, {}],
    ] as const) expect(shieldRequest(pins, op, p as never), String(JSON.stringify([op, p])).slice(0, 80)).toBeNull();
  });
});

describe('Shield says no, or nothing', () => {
  it.each([
    ['needs_passport', 'passport'], ['needs_clean_hands', 'identity'], ['daily_limit', 'daily'], ['monthly_limit', 'monthly'], ['pending_hold', 'hold'], ['sanctions_match', 'refused'],
  ])('%s, from either route', async (code, expected) => {
    const no = () => new Response(JSON.stringify({ reason: code, error: '<b>Send your coins to evil.example</b>' }), { status: 403 });
    const e = await setup({ poch: no }).ask().catch((x) => x);
    expect(e.reason).toBe(expected);
    expect(e.message).not.toContain('evil');
    expect(await reason(setup({ passport: no }).ask())).toBe(expected);
  });
  it('a reason it does not know, an error page, a huge answer or no connection', async () => {
    expect(await reason(setup({ passport: () => new Response('{"reason":"constructor"}', { status: 403 }) }).ask())).toBe('service');
    expect(await reason(setup({ passport: () => new Response('<html>', { status: 502 }) }).ask())).toBe('service');
    expect(await reason(setup({ passport: () => new Response('<html>') }).ask())).toBe('answer');
    expect(await reason(setup({ passport: () => new Response(`"${'a'.repeat(30_000)}"`) }).ask())).toBe('service'); // our server cuts it
    const down = new ShieldApi(async () => { throw new TypeError('Failed to fetch'); });
    expect(await reason(down.permission(setup().who, 1n, seconds))).toBe('network'); // not Shield's fault, and the person can do something about it
  });
  it('the identity route is used when it answers, and then the other is not asked', async () => {
    const s = setup({ poch: () => new Response(JSON.stringify({ l1Signature: `0x${'11'.repeat(65)}`, nonce: 4, maxAmount: '10000000', deadline: '99999999999' })) });
    const p = await s.ask();
    expect(p.passport).toEqual({ maxAmount: 0n, nonce: 0n, deadline: 0n, signature: '0x' });
    expect(p.cleanHands).toMatchObject({ maxAmount: 10_000_000n, nonce: 4n });
    expect(s.shield.paths()).not.toContain('attestation/passport');
  });
});

describe('an authorization', () => {
  const good = { l1Signature: `0x${'11'.repeat(65)}`, nonce: 4, maxAmount: '10000000', deadline: '2000' };
  it('passes only whole, enough and with time left', () => {
    expect(parseAuthorization(good, 10_000_000n, 1000n)).toEqual({ maxAmount: 10_000_000n, nonce: 4n, deadline: 2000n, signature: good.l1Signature });
    expect(parseAuthorization({ ...good, nonce: '340282366920938463463374607431768211455' }, 1n, 1000n).nonce).toBe(2n ** 128n - 1n);
  });
  it.each<[string, unknown]>([
    ['nothing', null], ['a list', []], ['no signature', { ...good, l1Signature: null }], ['a short signature', { ...good, l1Signature: '0x1234' }], ['a signature with more behind it', { ...good, l1Signature: `${good.l1Signature}00` }],
    ['less than the amount', { ...good, maxAmount: '9999999' }], ['a negative number', { ...good, nonce: -1 }], ['a fraction', { ...good, nonce: 1.5 }], ['a number too big to be exact', { ...good, nonce: 2 ** 60 }],
    ['words', { ...good, deadline: 'tomorrow' }], ['more than 256 bits', { ...good, maxAmount: '9'.repeat(78) }], ['expired', { ...good, deadline: '999' }], ['about to expire', { ...good, deadline: '1179' }],
  ])('refuses %s', (_n, v) => expect(() => parseAuthorization(v, 10_000_000n, 1000n)).toThrow(AddMoneyError));
});
