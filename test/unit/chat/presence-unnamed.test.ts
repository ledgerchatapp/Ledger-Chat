/**
 * Our server answers «who is online?» without being told whose chat is open (30 Dec 2026).
 * The route with its real list of people, over a small Redis and a small database.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const h = vi.hoisted(() => ({
  redis: new Map<string, string>(),
  contacts: [] as Array<{ owner: string; peer: string }>,
  blocks: [] as Array<{ owner: string; blockedPeer: string }>,
  queries: 0,
  blocksFail: false,
  me: '0x' + 'a'.repeat(40),
}));

vi.mock('@/lib/redis', () => ({
  safeRedisGet: async (k: string) => h.redis.get(k) ?? null,
  safeRedisSet: async (k: string, v: string) => { h.redis.set(k, v); },
  safeRedisMGet: async (ks: string[]) => ks.map((k) => h.redis.get(k) ?? null),
  safeRedisDel: async (...ks: string[]) => { for (const k of ks) h.redis.delete(k); },
}));
vi.mock('@/lib/redis/client', () => ({
  safeRedisGet: async (k: string) => h.redis.get(k) ?? null,
  safeRedisSetMany: async (es: Array<{ key: string; value: string }>) => { for (const e of es) h.redis.set(e.key, e.value); },
  safeRedisDel: async (...ks: string[]) => { for (const k of ks) h.redis.delete(k); },
}));
vi.mock('@/lib/security/requireWallet', () => ({ requireWallet: async () => ({ walletAddress: h.me }) }));
vi.mock('@/lib/prisma', () => ({
  prisma: {
    chatContact: {
      findMany: async ({ where, take }: any) => {
        h.queries++;
        const owners = typeof where.owner === 'string' ? [where.owner] : where.owner.in;
        return h.contacts.filter((c) => owners.includes(c.owner) && (!where.peer || c.peer === where.peer)).slice(0, take ?? Infinity);
      },
    },
    chatBlock: {
      findMany: async ({ where }: any) => {
        if (h.blocksFail) throw new Error('no table');
        const [mine, theirs] = where.OR;
        return h.blocks.filter((b) => (b.owner === mine.owner && mine.blockedPeer.in.includes(b.blockedPeer)) || (theirs.owner.in.includes(b.owner) && b.blockedPeer === theirs.blockedPeer));
      },
      upsert: async ({ create }: any) => { h.blocks.push(create); },
      deleteMany: async () => ({ count: 0 }),
    },
  },
}));

import { POST } from '@/app/api/chat/presence/route';
import { setServerBlock } from '@/lib/chat/blockFirewall';
import { encodePresence, presenceKey, presenceOf, visiblePeople } from '@/lib/chat/presencePolicy';

const person = (n: number) => '0x' + n.toString(16).padStart(2, '0').repeat(20);
const ask = async (body: unknown) => {
  const res = await POST(new NextRequest('https://ledgerchat.org/api/chat/presence', { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }));
  return { status: res.status, body: await res.json() };
};
const both = (a: string, b: string) => { h.contacts.push({ owner: a, peer: b }, { owner: b, peer: a }); };
const online = (a: string, audience: 'contacts' | 'nobody' = 'contacts') => { h.redis.set(`presence:${a}`, encodePresence(Date.now(), audience)); };

beforeEach(() => { h.redis.clear(); h.contacts = []; h.blocks = []; h.queries = 0; h.blocksFail = false; });

describe('one question for everybody', () => {
  it('answers with the contacts who have you back, and nobody else', async () => {
    const [ana, ben, eve] = [person(1), person(2), person(3)];
    both(h.me, ana); both(h.me, ben);
    h.contacts.push({ owner: h.me, peer: eve }); // I added her; she did not add me
    [ana, eve].forEach((p) => online(p));
    const { status, body } = await ask({ state: 'active', visibility: 'contacts', people: true });
    expect(status).toBe(200);
    expect(Object.keys(body.people)).toEqual([presenceKey(ana)]);
    expect(presenceOf(body.people, ana).online).toBe(true);
    expect(presenceOf(body.people, ben)).toEqual({ lastSeen: null, online: false });
    expect(presenceOf(body.people, eve)).toEqual({ lastSeen: null, online: false });
  });

  it('somebody who hides it, or with a block in either direction, is not in the answer', async () => {
    const [hides, blockedMe, blockedByMe] = [person(4), person(5), person(6)];
    for (const p of [hides, blockedMe, blockedByMe]) both(h.me, p);
    online(hides, 'nobody'); online(blockedMe); online(blockedByMe);
    h.blocks.push({ owner: blockedMe, blockedPeer: h.me }, { owner: h.me, blockedPeer: blockedByMe });
    expect((await ask({ state: 'active', visibility: 'contacts', people: true })).body).toEqual({ people: {} });
  });

  it('a new block counts at the next question, not when the list grows old', async () => {
    const ana = person(7);
    both(h.me, ana); online(ana);
    const q = { state: 'active', visibility: 'contacts', people: true };
    expect(presenceOf((await ask(q)).body.people, ana).online).toBe(true);
    await setServerBlock(ana, h.me, true);
    expect((await ask(q)).body).toEqual({ people: {} });
  });

  it('when the blocks cannot be read it shows nobody, and says that it does not know', async () => {
    const ana = person(8);
    both(h.me, ana); online(ana); h.blocksFail = true;
    expect((await ask({ state: 'active', visibility: 'contacts', people: true })).status).toBe(503);
  });

  it('ten questions read the database once', async () => {
    both(h.me, person(9));
    for (let i = 0; i < 10; i++) await ask({ state: 'active', visibility: 'contacts', people: true });
    expect(h.queries).toBe(2); // mine, and who has me back
  });
});

describe('Nobody', () => {
  it('is not written down, and what was there is deleted, also when an older app keeps saying it', async () => {
    online(h.me);
    expect((await ask({ state: 'active', visibility: 'nobody' })).status).toBe(200);
    expect(h.redis.has(`presence:${h.me}`)).toBe(false);
    await ask({ state: 'leaving', visibility: 'nobody' });
    await ask({ state: 'active', visibility: 'nobody', peerAddress: person(1) });
    expect(h.redis.has(`presence:${h.me}`)).toBe(false);
  });
  it('sees nobody either', async () => {
    const ana = person(10);
    both(h.me, ana); online(ana);
    expect((await ask({ state: 'active', visibility: 'nobody', people: true })).body).toEqual({ people: {} });
  });
});

describe('the answer', () => {
  it('names each person with 16 letters, whatever the case of the address', () => {
    const a = '0xABCDEF0123456789' + '0'.repeat(24);
    const people = visiblePeople([a.toLowerCase()], [encodePresence(1_800_000_000_123, 'contacts')], 'contacts', 1_800_000_000_500);
    expect(people).toEqual({ abcdef0123456789: [1_800_000_000, 1] });
    expect(presenceOf(people, a)).toEqual({ lastSeen: 1_800_000_000_000, online: true });
  });
  it('something else than an address, or a broken answer, shows nothing', () => {
    expect(presenceOf({ abcdef0123456789: [1, 1] }, 'abcdef0123456789')).toEqual({ lastSeen: null, online: false });
    expect(presenceOf({ abcdef0123456789: 'x' } as any, '0xabcdef0123456789' + '0'.repeat(24))).toEqual({ lastSeen: null, online: false });
    expect(presenceOf({}, null)).toEqual({ lastSeen: null, online: false });
  });
});
