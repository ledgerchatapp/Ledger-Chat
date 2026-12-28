/**
 * lib/dashboard/account.ts: what the dashboard reads from our server about the signed-in account.
 * Only four GET paths, only the account's own address in a URL, only whitelisted fields on screen,
 * and alerts that state only what the server said (with the end of the temporary Ethereum access
 * tested at simulated dates).
 */
import { describe, expect, it, vi } from 'vitest';
import {
  ACCOUNT_READS, accountAlerts, accountName, accountUrl, parseBeta, parseIdentity, parseProfile, parseService, readAccount, type ServerGet,
} from '@/lib/dashboard/account';

const ME = '0x8F3A2B9C4D5E6F708192A3B4C5D6E7F8091A2B3C';
const answer = (status: number, body: unknown): ReturnType<ServerGet> => Promise.resolve({ ok: status < 400, status, json: async () => body });

describe('account reads', () => {
  it('asks only the four paths, and puts only the account’s own address in a URL', async () => {
    const seen: string[] = [];
    const get: ServerGet = (url) => {
      seen.push(url);
      if (url.startsWith('/api/personhood')) return answer(200, { required: true, verified: false });
      if (url.startsWith('/api/beta')) return answer(200, { open: true, member: false });
      if (url.startsWith('/api/user/profile')) return answer(200, { success: true, data: {} });
      return answer(200, { overall: 'operational' });
    };
    for (const r of ['identity', 'beta', 'profile', 'service'] as const) await readAccount(r, ME, get);
    expect(seen).toEqual([
      '/api/personhood/status',
      '/api/beta/cusdc/status',
      `/api/user/profile?walletAddress=${ME.toLowerCase()}`,
      '/api/status/summary?lite=1',
    ]);
    expect(Object.values(ACCOUNT_READS)).toHaveLength(4);
  });

  it('refuses to read without a signed-in account, and never calls the server then', async () => {
    const get = vi.fn<ServerGet>();
    await expect(readAccount('identity', '', get)).rejects.toThrow(/signed in/);
    await expect(readAccount('profile', 'not-an-address', get)).rejects.toThrow();
    expect(get).not.toHaveBeenCalled();
  });

  it('an account address cannot smuggle anything into the URL', () => {
    expect(accountUrl('profile', ME)).toBe(`/api/user/profile?walletAddress=${ME.toLowerCase()}`);
    expect(accountUrl('identity', ME)).toBe('/api/personhood/status');
  });

  it('a missing profile is an empty one; a 401 says the session ended; other failures are failures', async () => {
    await expect(readAccount('profile', ME, () => answer(404, { error: 'User not found' }))).resolves.toEqual({ displayName: null, username: null, language: null });
    await expect(readAccount('identity', ME, () => answer(401, {}))).rejects.toThrow(/session ended/);
    await expect(readAccount('service', ME, () => answer(503, {}))).rejects.toThrow(/did not answer/);
    // An answer that is not the expected shape is a failure, never "not verified".
    await expect(readAccount('identity', ME, () => answer(200, { error: 'x' }))).rejects.toThrow();
    await expect(readAccount('beta', ME, () => answer(200, {}))).rejects.toThrow();
    await expect(readAccount('service', ME, () => answer(200, { overall: 'great' }))).rejects.toThrow();
  });
});

describe('parsers keep only what the page shows', () => {
  it('identity', () => {
    const v = parseIdentity({ required: true, verified: true, since: '2026-11-29T10:00:00Z', method: 'zkpassport', name: 'Ana G.', needsName: false, wallet: ME, chipAt: 'x', secret: 'no' });
    expect(v).toEqual({ required: true, verified: true, method: 'zkpassport', since: Date.parse('2026-11-29T10:00:00Z'), name: 'Ana G.', needsName: false });
    expect(parseIdentity({ verified: false, method: 'other', since: 'garbage' })).toMatchObject({ method: null, since: null, required: false });
  });

  it('beta drops the notice text and anything unknown', () => {
    const v = parseBeta({ open: true, member: true, active: true, access: true, accessReasons: [], visibility: 'send', capacity: 100, remaining: 3, notice: { version: 'v3', text: ['long'] }, request: 'none', since: '2026-12-02', wallet: ME, extra: 1 });
    expect(v.notice).toEqual({ version: 'v3', text: [] });
    expect(v).not.toHaveProperty('wallet');
    expect(v).not.toHaveProperty('extra');
    expect(parseBeta({ open: false, member: false, visibility: 'everything', request: 'hack' })).toMatchObject({ visibility: 'hidden', request: 'none', access: false });
  });

  it('profile keeps name, username (without @) and language only', () => {
    const v = parseProfile({ success: true, data: { displayName: 'Ana', chatName: '@ana', language: 'es', creditsBalance: 9, humanityScore: 80, walletAddress: ME } });
    expect(v).toEqual({ displayName: 'Ana', username: 'ana', language: 'es' });
  });

  it('service keeps the overall state, maintenance, the short commit and when it was checked', () => {
    expect(parseService({ overall: 'limited', maintenance: { on: true, reason: 'manual' }, build: { commit: '7da7b63a1f2cdeadbeef', uptimeMinutes: 4 }, checkedAt: '2026-12-28T11:00:00Z' })).toEqual({
      overall: 'limited', maintenance: true, commit: '7da7b63a1f2c', checkedAt: Date.parse('2026-12-28T11:00:00Z'),
    });
  });

  it('the name: the verified one, then the chosen one, then the username', () => {
    expect(accountName({ name: 'Ana G.' } as never, { displayName: 'Ana', username: 'ana', language: null })).toBe('Ana G.');
    expect(accountName({ name: null } as never, { displayName: null, username: 'ana', language: null })).toBe('@ana');
    expect(accountName(null, null)).toBeNull();
  });
});

describe('account alerts', () => {
  const unverified = parseIdentity({ required: true, verified: false });
  const UNTIL = '2026-12-31T23:59:59Z';

  it('before the end of the Ethereum access: how many days are left, and the way to verify', () => {
    const a = accountAlerts({ identity: unverified, now: Date.parse('2026-12-28T12:00:00Z'), until: UNTIL });
    expect(a).toHaveLength(1);
    expect(a[0]).toMatchObject({ id: 'verify', level: 'action', href: '/connect?verify=1&redirect=%2Fdashboard' });
    expect(a[0].text).toMatch(/until \{date\}/);
    expect(a[0].vars?.n).toBe(4);
  });

  it('after it: the access text goes by itself', () => {
    const a = accountAlerts({ identity: unverified, now: Date.parse('2027-01-02T12:00:00Z'), until: UNTIL });
    expect(a[0].text).not.toMatch(/until/);
    expect(a[0].text).toMatch(/asks every account/);
  });

  it('nothing for a verified account, or where verification is not asked, or when nothing was read', () => {
    expect(accountAlerts({ identity: parseIdentity({ required: true, verified: true, method: 'zkpassport', name: 'A.' }), now: 0 })).toEqual([]);
    expect(accountAlerts({ identity: parseIdentity({ required: false, verified: false }), now: 0 })).toEqual([]);
    expect(accountAlerts({ now: 0 })).toEqual([]);
  });

  it('maintenance and a service not working normally, from /status’s own answer', () => {
    expect(accountAlerts({ service: parseService({ overall: 'outage', maintenance: { on: true } }), now: 0 }).map((x) => x.id)).toEqual(['maintenance']);
    expect(accountAlerts({ service: parseService({ overall: 'degraded' }), now: 0 }).map((x) => x.id)).toEqual(['service']);
    expect(accountAlerts({ service: parseService({ overall: 'operational' }), now: 0 })).toEqual([]);
  });

  it('the beta asks for something only when the notice changed', () => {
    const notice = parseBeta({ open: true, member: true, active: true, access: false, accessReasons: ['Read and confirm the beta notice first.'] });
    const paused = parseBeta({ open: false, member: true, active: true, access: false, accessReasons: ['The cUSDC beta is not open.'] });
    expect(accountAlerts({ beta: notice, now: 0 }).map((x) => x.id)).toEqual(['beta']);
    expect(accountAlerts({ beta: paused, now: 0 })).toEqual([]);
  });

  it('a verified name that was never kept is a gentle note', () => {
    expect(accountAlerts({ identity: parseIdentity({ required: true, verified: true, method: 'zkpassport', needsName: true }), now: 0 })).toMatchObject([{ id: 'name', level: 'info' }]);
  });
});
