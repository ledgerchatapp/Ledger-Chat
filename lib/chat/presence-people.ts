/**
 * lib/chat/presence-people.ts — the people whose presence somebody may see (server only).
 *
 * Contacts of each other, with no block between them in either direction. The answer to «is this
 * person online?» used to need the name of that person; this list is what lets the app ask without it.
 */
import * as prismaModule from '@/lib/prisma';
import { blockedAmong } from '@/lib/chat/blockFirewall';
import { MAX_PRESENCE_CONTACTS, PRESENCE_PEOPLE_TTL_S, presencePeopleCacheKey } from '@/lib/chat/presencePolicy';
import { safeRedisGet, safeRedisSet } from '@/lib/redis';

const ADDRESS = /^0x[0-9a-f]{40}$/;

function readDb() {
  return Object.prototype.hasOwnProperty.call(prismaModule, 'prismaRead')
    ? (prismaModule as { prismaRead?: typeof prismaModule.prisma }).prismaRead ?? prismaModule.prisma
    : prismaModule.prisma;
}

const list = (rows: Array<{ address: string }>) => [...new Set(rows.map((r) => r.address.toLowerCase()))].filter((a) => ADDRESS.test(a));

/**
 * The most recent contacts who have `me` back. Null when the database does not say who is a contact or
 * who blocked whom: then nobody is shown, because a block that cannot be read must not be passed over.
 */
export async function presencePeople(me: string): Promise<string[] | null> {
  const self = me.toLowerCase();
  const key = presencePeopleCacheKey(self);
  const cached = await safeRedisGet(key);
  if (cached && cached !== 'TIMEOUT') {
    try {
      const people = JSON.parse(cached);
      if (Array.isArray(people)) return people.filter((a): a is string => typeof a === 'string' && ADDRESS.test(a));
    } catch { /* read it again below */ }
  }
  try {
    const db = readDb();
    const mine = await db.chatContact.findMany({
      where: { owner: self },
      orderBy: { updatedAt: 'desc' },
      select: { peer: true },
      take: MAX_PRESENCE_CONTACTS,
    });
    const candidates = list(mine.map((r: { peer: string }) => ({ address: r.peer }))).filter((a) => a !== self);
    let people: string[] = [];
    if (candidates.length) {
      const back = await db.chatContact.findMany({ where: { owner: { in: candidates }, peer: self }, select: { owner: true } });
      const theyHaveMe = new Set(list(back.map((r: { owner: string }) => ({ address: r.owner }))));
      const mutual = candidates.filter((a) => theyHaveMe.has(a));
      const blocked = await blockedAmong(self, mutual);
      people = mutual.filter((a) => !blocked.has(a));
    }
    await safeRedisSet(key, JSON.stringify(people), 'EX', PRESENCE_PEOPLE_TTL_S);
    return people;
  } catch (e) {
    console.warn('[presence] who is a contact could not be read', (e as Error)?.name);
    return null;
  }
}
