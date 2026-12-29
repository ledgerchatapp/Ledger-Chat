/**
 * Requests and names against a real Postgres (29 Dec 2026). It only runs when it is given a database of
 * its own, already migrated: it writes accounts, contacts and notifications in it.
 *
 *   NAMES_TEST_DATABASE_URL=postgresql://postgres@localhost:5432/scratch npx vitest run test/live/requests-and-names.live.test.ts
 *
 * The routes are the real ones. Only the session is replaced: `x-t` says who asks. Thirty of these
 * thirty-four fail on the code of the day before; the list is in docs/audit/VERIFICATION_2026-12-29_NOMBRES_Y_SOLICITUDES.md.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const URL_OF_TEST = process.env.NAMES_TEST_DATABASE_URL;
vi.hoisted(() => { if (process.env.NAMES_TEST_DATABASE_URL) process.env.DATABASE_URL = process.env.NAMES_TEST_DATABASE_URL; });
vi.mock('@/lib/security/verifiedCaller', () => ({ getVerifiedCaller: async (r: any) => r.headers.get('x-t') }));
vi.mock('@/lib/security/premium-security', () => ({ validateSecureRequest: async (r: any) => ({ valid: !!r.headers.get('x-t'), userId: r.headers.get('x-t') ?? undefined }) }));
vi.mock('@/lib/security/requireWallet', () => ({ requireWallet: async (r: any) => ({ walletAddress: r.headers.get('x-t') }) }));
vi.mock('@/lib/security/rateLimiter', async (o) => ({ ...(await o() as any), checkRateLimit: async () => ({ allowed: true }) }));
vi.mock('@/lib/events/publish', () => ({ publishUserEvent: async () => {} }));

import { NextRequest } from 'next/server';
import { prisma as p0 } from '@/lib/prisma';
import * as reqs from '@/app/api/chat/contacts/request/route';
import * as act from '@/app/api/chat/contacts/request/[action]/route';
import * as profile from '@/app/api/user/profile/route';
import * as profiles from '@/app/api/user/profiles/route';
import * as register from '@/app/api/user/register/route';
import * as inbox from '@/app/api/notifications/inbox/route';
import * as search from '@/app/api/chat/users/search/route';
import * as username from '@/app/api/chat/username/route';
import * as settings from '@/app/api/chat/settings/route';
import * as contacts from '@/app/api/chat/contacts/route';
import { memberNames } from '@/lib/communities/member-names';
const prisma = p0 as any;
let n = 0; const run = Date.now().toString(16).slice(-8);
const W = () => '0x' + (run + (++n).toString(16).padStart(4, '0')).padEnd(40, 'c');
const R = (who: string, url: string, body?: any, method = body ? 'POST' : 'GET') => new NextRequest('http://localhost' + url, { method, headers: { 'x-t': who, 'x-verified-session-address': who, 'content-type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) } as any);
const user = (w: string, d: any = {}) => prisma.user.create({ data: { walletAddress: w, ...d } });
const send = async (a: string, b: string) => { const r = await reqs.POST(R(a, '/x', { toAddress: b })); return { s: r.status, ...(await r.json()) }; };
const list = async (a: string, d = 'incoming') => (await (await reqs.GET(R(a, `/x?direction=${d}`))).json()).requests as any[];
const answer = async (a: string, id: string, action: string) => { const r = await act.POST(R(a, '/x', { requestId: id }), { params: Promise.resolve({ action }) }); return { s: r.status, ...(await r.json()) }; };
const rename = async (a: string, name: any) => (await profile.PUT(R(a, '/x', { walletAddress: a, displayName: name }, 'PUT')));
let A: string, B: string;
const nameOf = async (viewer: string, w: string) => (await (await profiles.POST(R(viewer, '/x', { addresses: [w] }))).json()).profiles[w]?.displayName;
beforeEach(() => { A = W(); B = W(); });

describe.skipIf(!URL_OF_TEST)('names in requests', () => {
  it('N1 a person who set a name is shown with it, not "Ledger User"', async () => {
    await user(A); await user(B); await rename(A, 'Ana Ruiz');
    await send(A, B);
    expect((await list(B))[0].user.nickname).toBe('Ana Ruiz');
  });
  it('N2 with no name: @username, else the short wallet; never "Ledger User"', async () => {
    await user(A); await user(B); await send(A, B);
    expect((await list(B))[0].user.nickname).toBe(`${A.slice(0, 6)}…${A.slice(-4)}`);
    await prisma.chatUsername.create({ data: { walletAddress: A, username: 'ana' + n + run, linkToken: 't' + A } });
    expect((await list(B))[0].user.nickname).toBe('@ana' + n + run);
  });
  it('N3 the notification of an accepted request says who', async () => {
    await user(A); await user(B); await rename(B, 'Bea');
    await send(A, B); await answer(B, (await list(B))[0].id, 'accept');
    const got = await (await inbox.GET(R(A, '/x'))).json();
    expect(got.notifications[0].message).toMatch(/^Bea accepted/);
  });
  it('N4 an old notification written with "Ledger User" is repaired when read', async () => {
    const u = await user(A); await user(B, { displayName: 'Bea' });
    await prisma.notification.create({ data: { userId: u.id, title: 'Contact Request Accepted', message: 'Ledger User accepted your contact request. You can now message each other.', type: 'CONTACT_ACCEPTED', actionUrl: `/chat?peer=${B}`, read: false } });
    const got = await (await inbox.GET(R(A, '/x'))).json();
    expect(got.notifications[0].message).toMatch(/^Bea accepted/);
  });
  it('N5 the verified name wins in a request', async () => {
    await user(A, { displayName: 'Whatever' }); await user(B);
    await prisma.personhoodBinding.create({ data: { wallet: A, docKey: 'd' + A, displayName: 'Ana G.', method: 'zkpassport', facematch: true } });
    await send(A, B);
    expect((await list(B))[0].user.nickname).toBe('Ana G.');
  });
  it('N6 the same name everywhere: request, profile, batch, search, community', async () => {
    const h1 = 'anita' + run + n;
    await user(A, { chatName: h1 }); await user(B); await rename(A, 'Ana Ruiz'); await send(A, B);
    const req1 = (await list(B))[0].user.nickname;
    const one = (await (await profile.GET(R(B, `/x?walletAddress=${A}`))).json()).data.displayName;
    const many = (await (await profiles.POST(R(B, '/x', { addresses: [A] }))).json()).profiles[A].displayName;
    const s = (await (await search.GET(R(B, `/x?q=${A}`))).json()).users[0].name;
    const comm = (await memberNames([A])).get(A);
    expect([req1, one, many, s, comm]).toEqual(Array(5).fill('Ana Ruiz'));
  });
  it('N7 the batch route never names somebody "Ledger User"', async () => {
    await user(A);
    expect((await (await profiles.POST(R(B, '/x', { addresses: [A] }))).json()).profiles[A].displayName).toBeNull();
  });
  it('N8 the photo in a request obeys the owner\'s privacy', async () => {
    await user(A, { displayName: 'Ana', avatarUrl: '/api/chat/avatars/abc', extendedSettings: { privacy_profile_photo: 'nobody', ledgerChat: { privacy_profile_photo: 'nobody' } } }); await user(B); await send(A, B);
    expect((await list(B))[0].user.avatarUrl).toBeNull();
  });
});

describe.skipIf(!URL_OF_TEST)('changing the name', () => {
  it('C1 a new account can save its name and everything else in one go', async () => {
    const r = await profile.PUT(R(A, '/x', { walletAddress: A, displayName: 'Ana', theme: 'dark' }, 'PUT'));
    const j = await r.json();
    expect(r.status).toBe(200); expect(j.warning).toBeUndefined();
    expect((await prisma.user.findUnique({ where: { walletAddress: A } })).theme).toBe('dark');
  });
  it('C2 invisible and direction characters, spaces and lines are cleaned', async () => {
    await user(A); await rename(A, '  Ana\u202e \n\u200b Ruiz\u0007 ');
    expect((await prisma.user.findUnique({ where: { walletAddress: A } })).displayName).toBe('Ana Ruiz');
  });
  it('C3 a long name with emoji is not cut through a character', async () => {
    await user(A); const r = await rename(A, 'a'.repeat(39) + '👩‍👩‍👧');
    expect(r.status).toBe(200);
    const d = (await prisma.user.findUnique({ where: { walletAddress: A } })).displayName;
    expect(d).not.toMatch(/\ufffd/); expect((d as any).isWellFormed()).toBe(true); expect(d.endsWith('\u200d')).toBe(false);
  });
  it('C4 the default name or a wallet is not a name', async () => {
    await user(A, { displayName: 'Ana' }); await rename(A, 'Ledger User');
    expect((await prisma.user.findUnique({ where: { walletAddress: A } })).displayName ?? '').toBe('');
    await rename(A, B); expect((await prisma.user.findUnique({ where: { walletAddress: A } })).displayName ?? '').toBe('');
  });
  it('C5 others see the new name on their next request', async () => {
    await user(A); await user(B); await rename(A, 'Uno'); await send(A, B);
    const name = async () => (await (await profiles.POST(R(B, '/x', { addresses: [A] }))).json()).profiles[A].displayName;
    expect(await name()).toBe('Uno'); await rename(A, 'Dos'); expect(await name()).toBe('Dos');
    expect((await list(B))[0].user.nickname).toBe('Dos');
  });
  it('C6 nobody can take another account\'s @username as chat name', async () => {
    const u = 'marina' + run; await user(A); await user(B);
    await prisma.chatUsername.create({ data: { walletAddress: A, username: u, linkToken: 'z' + A } });
    expect((await register.POST(R(B, '/x', { chatName: u, displayName: 'B' }))).status).toBe(409);
    expect((await profile.PUT(R(B, '/x', { walletAddress: B, chatName: u }, 'PUT'))).status).toBe(409);
  });
});

describe.skipIf(!URL_OF_TEST)('the same name each time it is asked', () => {
  it('S1 the answer kept for two minutes says the same as the first one', async () => {
    await user(A); await prisma.chatUsername.create({ data: { walletAddress: A, username: 'ana' + n + run, linkToken: 's' + A } });
    const seen = [];
    for (let i = 0; i < 3; i++) seen.push(await nameOf(B, A));
    expect(seen).toEqual(Array(3).fill('@ana' + n + run));
  });
  it('S2 also when the profile was opened first', async () => {
    await user(A); await prisma.chatUsername.create({ data: { walletAddress: A, username: 'eva' + n + run, linkToken: 'r' + A } });
    await profile.GET(R(B, `/x?walletAddress=${A}`));
    expect(await nameOf(B, A)).toBe('@eva' + n + run);
  });
  it('S3 a new @username shows at once', async () => {
    await user(A); const one = 'uno' + n + run, two = 'dos' + n + run;
    await username.PUT(R(A, '/x', { username: one }, 'PUT')); expect(await nameOf(B, A)).toBe('@' + one);
    await username.PUT(R(A, '/x', { username: two }, 'PUT')); expect(await nameOf(B, A)).toBe('@' + two);
  });
  it('S4 an old answer that arrives after the change is forgotten too', async () => {
    const { safeRedisSet } = await import('@/lib/redis');
    await user(A); await rename(A, 'Dos');
    await safeRedisSet(`profile:pub:${A}`, JSON.stringify({ walletAddress: A, displayName: 'Uno', name: 'Uno' }), 'EX', 120);
    await new Promise((r) => setTimeout(r, 2_900));
    expect(await nameOf(B, A)).toBe('Dos');
  }, 10_000);
  it('S5 a name that was removed stays removed', async () => {
    await user(A, { chatName: 'viejo' + n }); await rename(A, 'Ana'); await rename(A, '');
    expect((await (await profile.GET(R(A, `/x?walletAddress=${A}`))).json()).data.displayName).toBe('');
  });
  it('S6 the settings of two devices: each one saves what it changed', async () => {
    const save = (body: any) => settings.POST(R(A, '/x', body));
    await save({ settings: { displayName: 'Ana', bio: '', last_synced_at: 1000 } });
    await Promise.all([
      save({ settings: { displayName: 'Ana Ruiz', bio: '', last_synced_at: 3000 }, changed: ['displayName'] }),
      save({ settings: { displayName: 'Ana', bio: 'Hola', last_synced_at: 2000 }, changed: ['bio'] }),
    ]);
    const got = (await (await settings.GET(R(A, '/x'))).json()).settings;
    expect(got).toMatchObject({ displayName: 'Ana Ruiz', bio: 'Hola', last_synced_at: 3000 });
  });
  it('S7 searching «led» does not list people who never chose a name', async () => {
    await user(A); await user(B, { displayName: 'Ledicia' + run });
    const got = (await (await search.GET(R(W(), `/x?q=led`))).json()).users;
    expect(got.map((u: any) => u.address)).toContain(B); expect(got.map((u: any) => u.address)).not.toContain(A);
  });
});

describe.skipIf(!URL_OF_TEST)('requests', () => {
  it('Q1 two taps at once make one request and no error', async () => {
    for (let i = 0; i < 12; i++) {
      const X = W(), Y = W(); await user(X); const b = await user(Y);
      const r = await Promise.all(Array.from({ length: 6 }, () => send(X, Y)));
      expect(r.map((x) => x.s)).toEqual(Array(6).fill(200));
      expect(await prisma.chatContactRequest.count({ where: { fromAddress: X } })).toBe(1);
      expect(await prisma.notification.count({ where: { userId: b.id } })).toBe(1);
    }
  });
  it('Q2 accepting on two devices at once tells the requester once', async () => {
    const a = await user(A); await user(B); await send(A, B); const id = (await list(B))[0].id;
    await Promise.all([1, 2, 3, 4].map(() => answer(B, id, 'accept')));
    expect(await prisma.notification.count({ where: { userId: a.id } })).toBe(1);
  });
  it('Q3 accept and reject at once end in one coherent state', async () => {
    for (let i = 0; i < 25; i++) {
      const X = W(), Y = W(); await user(X); await user(Y); await send(X, Y); const id = (await list(Y))[0].id;
      await Promise.all([answer(Y, id, 'accept'), answer(Y, id, 'reject')]);
      const st = (await prisma.chatContactRequest.findUnique({ where: { id } })).status;
      const both = await prisma.chatContact.count({ where: { OR: [{ owner: X, peer: Y }, { owner: Y, peer: X }] } });
      expect([st, both]).toEqual(st === 'ACCEPTED' ? ['ACCEPTED', 2] : ['REJECTED', 0]);
    }
  });
  it('Q4 a chat saved only on my side is not "already connected": the other person gets the request', async () => {
    await user(A); await user(B); await prisma.chatContact.create({ data: { owner: A, peer: B } });
    expect((await send(A, B)).status).toBe('SENT'); expect(await list(B)).toHaveLength(1);
  });
  it('Q5 both add each other: connected, nothing left waiting', async () => {
    await user(A); await user(B); await send(A, B);
    expect((await send(B, A)).status).toBe('ALREADY_CONNECTED');
    expect(await list(A)).toHaveLength(0); expect(await list(B)).toHaveLength(0);
    expect(await prisma.chatContact.count({ where: { owner: { in: [A, B] } } })).toBe(2);
  });
  it('Q6 crossed requests from before: accepting one closes the other', async () => {
    await user(A); await user(B);
    await prisma.chatContactRequest.createMany({ data: [{ fromAddress: A, toAddress: B }, { fromAddress: B, toAddress: A }] });
    await answer(B, (await list(B))[0].id, 'accept');
    expect(await list(A)).toHaveLength(0);
  });
  it('Q7 a declined request can be sent again after 24 h, not before, and looks new', async () => {
    await user(A); await user(B); await send(A, B); const id = (await list(B))[0].id; await answer(B, id, 'reject');
    expect((await send(A, B)).s).toBe(429);
    await prisma.$executeRawUnsafe(`UPDATE "ChatContactRequest" SET "updatedAt" = (now() at time zone 'utc') - interval '25 hours', "createdAt" = (now() at time zone 'utc') - interval '9 days' WHERE id = $1`, id);
    expect((await send(A, B)).status).toBe('SENT');
    const again = (await list(B))[0]; expect(Date.now() - Date.parse(again.createdAt)).toBeLessThan(60_000);
  });
  it('Q8 only the recipient can answer', async () => {
    await user(A); await user(B); await send(A, B); const id = (await list(B))[0].id;
    expect((await answer(A, id, 'accept')).s).toBe(403);
  });
  it('Q10 the new contact is in both lists at once', async () => {
    const peers = async (w: string) => (await (await contacts.GET(R(w, '/x'))).json()).peers;
    await user(A); await user(B); expect(await peers(A)).toEqual([]); expect(await peers(B)).toEqual([]);
    await send(A, B); await answer(B, (await list(B))[0].id, 'accept');
    expect(await peers(A)).toEqual([B]); expect(await peers(B)).toEqual([A]);
  });
  it('Q11 both add each other at the same instant: connected once, nothing waits', async () => {
    for (let i = 0; i < 15; i++) {
      const X = W(), Y = W(); await user(X); await user(Y);
      const r = await Promise.all([send(X, Y), send(Y, X)]);
      expect(r.map((x) => x.s)).toEqual([200, 200]);
      expect(await prisma.chatContactRequest.count({ where: { status: 'PENDING', fromAddress: { in: [X, Y] } } })).toBe(0);
      expect(await prisma.chatContact.count({ where: { owner: { in: [X, Y] } } })).toBe(2);
    }
  });
  it('Q12 each one accepts the request of the other at the same instant: no deadlock', async () => {
    for (let i = 0; i < 15; i++) {
      const X = W(), Y = W(); await user(X); await user(Y);
      await prisma.chatContactRequest.createMany({ data: [{ fromAddress: X, toAddress: Y }, { fromAddress: Y, toAddress: X }] });
      const [a, b] = await Promise.all([answer(X, (await list(X))[0].id, 'accept'), answer(Y, (await list(Y))[0].id, 'accept')]);
      expect([a.s, b.s, a.status, b.status]).toEqual([200, 200, 'ACCEPTED', 'ACCEPTED']);
    }
  });
  it('Q13 accepting what was already declined on another device does not connect', async () => {
    await user(A); await user(B); await send(A, B); const id = (await list(B))[0].id;
    await answer(B, id, 'reject');
    expect((await answer(B, id, 'accept')).status).toBe('REJECTED');
    expect(await prisma.chatContact.count({ where: { owner: { in: [A, B] } } })).toBe(0);
  });
  it('Q9 the bell sees every waiting request, not only 50', async () => {
    await user(B); const who = Array.from({ length: 60 }, W);
    await prisma.chatContactRequest.createMany({ data: who.map((w) => ({ fromAddress: w, toAddress: B })) });
    const r = await (await reqs.GET(R(B, '/x?direction=incoming'))).json();
    expect(r.total ?? r.requests.length).toBe(60);
  });
});
