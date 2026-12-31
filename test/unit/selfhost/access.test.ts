/** Who may open an account on a server that is not ledgerchat.org (lib/selfhost/access.ts, lib/selfhost/invite-code.js). */
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { makeInvite, openInvite } = createRequire(import.meta.url)('../../../lib/selfhost/invite-code.js') as {
  makeInvite: (o: { key?: string; days?: number; people?: number; now?: number }) => string;
  openInvite: (code: unknown, key?: string, now?: number) => { ok: boolean; why?: string; id?: string; people?: number };
};
const KEY = 'k'.repeat(64), HERE = 'https://chat.example.org', NOW = Date.parse('2027-01-10T10:00:00Z'), DAY = 86_400_000;
const ANA = `0x${'a'.repeat(40)}`, BEA = `0x${'b'.repeat(40)}`, CAI = `0x${'c'.repeat(40)}`;

const world = vi.hoisted(() => ({ users: new Set<string>(), out: new Set<string>(), kept: new Map<string, string>(), down: '' }));
vi.mock('@/lib/prisma', () => ({ prisma: { user: { findUnique: async ({ where }: { where: { walletAddress: string } }) => { if (world.down === 'database') throw new Error('down'); return world.users.has(where.walletAddress) ? { id: '1' } : null; } } } }));
vi.mock('@/lib/moderation/store', () => ({ findSuspensionForWallet: async (w: string) => (world.out.has(w) ? { id: 's' } : null) }));
vi.mock('@/lib/redis', () => ({ getRedisClient: async () => { if (world.down === 'redis') throw new Error('down'); return {
  set: async (k: string, v: string) => (world.kept.has(k) ? null : (world.kept.set(k, v), 'OK')), get: async (k: string) => world.kept.get(k) ?? null,
}; } }));
vi.mock('@/lib/security/signInLimit', () => ({ signInLimited: async () => 0 }));

beforeEach(() => { Object.assign(world, { users: new Set(), out: new Set(), kept: new Map(), down: '' }); vi.stubEnv('NEXT_PUBLIC_SELF_HOST', HERE); vi.stubEnv('SELF_HOST_INVITE_KEY', KEY); vi.stubEnv('SELF_HOST_ACCESS', ''); });
afterEach(() => vi.unstubAllEnvs());

describe('an invitation', () => {
  it('says who made it, until when and for how many, and cannot be written by anybody else', () => {
    const code = makeInvite({ key: KEY, days: 7, people: 3, now: NOW });
    expect(openInvite(code, KEY, NOW)).toMatchObject({ ok: true, people: 3 });
    expect(openInvite(code, KEY, NOW + 7 * DAY - 1_000).ok).toBe(true);
    expect(openInvite(code, KEY, NOW + 7 * DAY)).toEqual({ ok: false, why: 'expired' });
    const [body, mac] = code.split('.');
    const more = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(body, 'base64url').toString()), n: 100 })).toString('base64url');
    for (const bad of [`${more}.${mac}`, `${body}.${mac.slice(0, -2)}AA`, body, `${code}.x`, '', 'x'.repeat(500), null, 7, {}]) expect(openInvite(bad, KEY, NOW), String(bad)).toEqual({ ok: false, why: 'bad' });
    for (const key of ['z'.repeat(64), 'short', '', undefined]) expect(openInvite(code, key, NOW).ok).toBe(false);
  });
  it('is not made for ever, for a crowd, or with a key that can be guessed', () => {
    for (const o of [{ days: 0 }, { days: 31 }, { days: 1.5 }, { people: 0 }, { people: 101 }, { people: NaN }]) expect(() => makeInvite({ key: KEY, ...o }), JSON.stringify(o)).toThrow();
    expect(() => makeInvite({ key: 'short' })).toThrow(/32/);
  });
  it('comes as a link whose code no server log can have', () => {
    const run = (...a: string[]) => execFileSync(process.execPath, ['scripts/selfhost/invite.mjs', ...a], { encoding: 'utf8', env: { PATH: process.env.PATH, LEDGER_SELF_HOST: HERE, SELF_HOST_INVITE_KEY: KEY }, stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    const link = new URL(run('2', '3'));
    expect([link.origin, link.pathname, link.search]).toEqual([HERE, '/server', '']);
    expect(openInvite(new URLSearchParams(link.hash.slice(1)).get('invite'), KEY)).toMatchObject({ ok: true, people: 2 });
    expect(() => run('0')).toThrow();
  });
});

describe('the door', () => {
  const door = async () => (await import('@/lib/selfhost/access')).mayEnter;
  it('on ledgerchat.org it is not there: nobody is asked, and nothing is read', async () => {
    vi.stubEnv('NEXT_PUBLIC_SELF_HOST', ''); world.down = 'database';
    expect(await (await door())(ANA, undefined)).toEqual({ ok: true });
  });
  it('lets in who has an account, and whoever is new with an invitation, once', async () => {
    const enter = await door(), one = makeInvite({ key: KEY });
    world.users.add(ANA);
    expect(await enter(ANA, undefined)).toEqual({ ok: true });
    expect(await enter(BEA, undefined)).toMatchObject({ ok: false, status: 403, detail: 'server_invite' });
    expect(await enter(BEA, 'made-up.code')).toMatchObject({ ok: false, status: 403 });
    expect(await enter(BEA, one)).toEqual({ ok: true });
    expect(await enter(BEA, one)).toEqual({ ok: true }); // the sign-in failed after this: the same person tries again
    expect(await enter(CAI, one)).toMatchObject({ ok: false, error: expect.stringContaining('already used') });
  });
  it('an invitation for two is for two', async () => {
    const enter = await door(), two = makeInvite({ key: KEY, people: 2 });
    expect([(await enter(ANA, two)).ok, (await enter(BEA, two)).ok, (await enter(ANA, two)).ok, (await enter(CAI, two)).ok]).toEqual([true, true, true, false]);
  });
  it('is closed to whoever was put out, with an account, with an invitation and in an open server', async () => {
    const enter = await door(); world.users.add(ANA); world.out.add(ANA);
    expect(await enter(ANA, makeInvite({ key: KEY }))).toMatchObject({ ok: false, detail: 'server_closed' });
    vi.stubEnv('SELF_HOST_ACCESS', 'open');
    expect(await enter(ANA, undefined)).toMatchObject({ ok: false, detail: 'server_closed' });
    expect(await enter(BEA, undefined)).toEqual({ ok: true });
  });
  it('only the word open opens it, and when nobody can be asked it stays closed', async () => {
    const enter = await door();
    for (const v of ['OPEN', 'yes', '1', 'invite']) { vi.stubEnv('SELF_HOST_ACCESS', v); expect((await enter(BEA, undefined)).ok, v).toBe(false); }
    for (const down of ['database', 'redis']) { world.down = down; expect(await enter(BEA, makeInvite({ key: KEY }))).toMatchObject({ ok: false, status: 503 }); }
    world.down = ''; vi.stubEnv('SELF_HOST_INVITE_KEY', '');
    expect((await enter(BEA, makeInvite({ key: KEY }))).ok).toBe(false);
  });
});

describe('POST /api/server/invite', () => {
  const ask = async (code: unknown) => (await import('@/app/api/server/invite/route')).POST(new NextRequest(`${HERE}/api/server/invite`, { method: 'POST', body: JSON.stringify({ code }), headers: { 'content-type': 'application/json' } }));
  it('keeps a good one where no script reads it, and takes no place of it', async () => {
    const res = await ask(makeInvite({ key: KEY }));
    expect(res.status).toBe(200);
    expect(res.headers.get('set-cookie')).toMatch(/^hl_server_invite=.+; Path=\/api\/siwe;.*Max-Age=86400.*HttpOnly/i);
    expect(world.kept.size).toBe(0);
  });
  it('refuses the others, and does not exist on ledgerchat.org', async () => {
    const bad = await ask('nonsense');
    expect([bad.status, bad.headers.get('set-cookie')]).toEqual([403, null]);
    expect((await (await ask(makeInvite({ key: KEY, days: 1, now: Date.now() - 2 * DAY }))).json()).error).toMatch(/has ended/);
    vi.stubEnv('NEXT_PUBLIC_SELF_HOST', '');
    expect((await ask(makeInvite({ key: KEY }))).status).toBe(404);
  });
});

describe('the ways in', () => {
  it('there is one, and it asks at the door before it writes anything or gives a session', async () => {
    const route = (await import('node:fs')).readFileSync('app/api/siwe/verify/route.ts', 'utf8');
    const [signature, door, write, session] = ['await siweMessage.verify(', 'await mayEnter(', 'prisma.user.upsert(', 'await mintJWT('].map((s) => route.indexOf(s));
    expect([signature, door, write, session].every((n) => n > 0)).toBe(true);
    expect([signature, door, write, session]).toEqual([signature, door, write, session].slice().sort((a, b) => a - b));
    // The other two give a new session to who already has one. A third would have to be looked at.
    const minters = execFileSync('git', ['grep', '-l', '-E', 'mintJWT\\(\\{', '--', 'app', 'lib'], { encoding: 'utf8' }).trim().split('\n').sort();
    expect(minters).toEqual(['app/api/auth/qr-mobile-link/route.ts', 'app/api/auth/session-heal/route.ts', 'app/api/siwe/verify/route.ts']);
  });
});

describe('whoever was put out', () => {
  it('has no permission to reach the messages, also when the end of their session is not known yet', async () => {
    vi.resetModules();
    vi.doMock('@/lib/security/requireWallet', () => ({ requireWallet: async () => ({ walletAddress: ANA }) }));
    vi.doMock('@/lib/security/rateLimiter', () => ({ checkRateLimit: async () => ({ allowed: true }) }));
    vi.doMock('@/lib/wire/token', () => ({ wireKey: () => ({}), issueWireToken: async () => ({ token: 't', expiresAt: 1 }) }));
    const { POST } = await import('@/app/api/wire/token/route');
    const ask = async () => (await POST(new NextRequest(`${HERE}/api/wire/token`, { method: 'POST' }))).status;
    expect(await ask()).toBe(200);
    world.out.add(ANA);
    expect(await ask()).toBe(403);
    // On ledgerchat.org this route is as it was.
    vi.stubEnv('NEXT_PUBLIC_SELF_HOST', '');
    expect(await ask()).toBe(200);
  });
});
