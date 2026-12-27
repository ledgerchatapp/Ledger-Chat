/**
 * lib/communities/community-unread.ts: what is new in each community, for the list (design 146,
 * wave 104, 27 Dec 2026; form (a) of docs/plan/fichas/146-silenciar-una-comunidad.md).
 *
 * Worked out on this device only, from what it already holds: for an encrypted community, the posts
 * of each channel kept in this device's XMTP database (`readGroupPosts(..., { held: true })`, no
 * network), against where you stopped reading that channel (lib/communities/reading.ts). Nothing is
 * asked from our server or from XMTP to count, so nothing new is learnt about you.
 *
 * What is not counted, on purpose:
 * - a channel you never opened on this device (the reader opens it at the newest post: there is
 *   nothing to come back to, as `firstUnreadId` says);
 * - your own posts, reactions, votes, receipts and other control messages (`isControlMessage`);
 * - open communities, whose posts are on our server: counting them would mean asking it for every
 *   community each time the list opens. Their row shows no number.
 */
import { isControlMessage } from './media-index';
import { mentionsMe } from './daily';
import { channelKey } from './reading';
import type { CommunityUnread } from './community-mute';

export interface CountablePost {
  senderInboxId: string;
  content: string;
  createdAt: number;
}

export interface CountableChannel {
  /** channelKey(communityId, channelId) */
  key: string;
  posts: readonly CountablePost[];
}

/** Unread posts and mentions across the channels of one community. */
export function countUnread(
  channels: readonly CountableChannel[],
  lastReadOf: (key: string) => number,
  selfInbox: string,
  me: string,
): CommunityUnread {
  let posts = 0;
  let mentions = 0;
  const self = selfInbox.toLowerCase();
  for (const ch of channels) {
    const last = lastReadOf(ch.key);
    if (!last) continue;
    for (const p of ch.posts) {
      if (!p || (self && String(p.senderInboxId || '').toLowerCase() === self)) continue;
      if (isControlMessage(p.content)) continue;
      if (!(p.createdAt > last)) continue;
      posts++;
      if (mentionsMe(p.content, me)) mentions++;
    }
  }
  return { posts, mentions };
}

export interface ListedCommunity {
  id: string;
  communityMls?: boolean | null;
  channels?: ReadonlyArray<{ id: string; xmtpGroupId?: string | null }> | null;
}

/** The encrypted channels of a community this device could count: [channelKey, groupId]. */
export function countableChannels(c: ListedCommunity): Array<[string, string]> {
  if (c.communityMls !== true) return [];
  return (c.channels ?? [])
    .filter((ch) => ch && typeof ch.xmtpGroupId === 'string' && ch.xmtpGroupId.length > 0)
    .map((ch) => [channelKey(c.id, ch.id), ch.xmtpGroupId as string]);
}

/** Waits at most `ms`; a database that does not answer counts as nothing held. */
function within<T>(p: Promise<T>, ms: number, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    p.catch(() => fallback),
    new Promise<T>((resolve) => { timer = setTimeout(() => resolve(fallback), ms); }),
  ]).finally(() => { if (timer) clearTimeout(timer); });
}

export const HELD_READ_LIMIT_MS = 3_000;

/**
 * Counts for every encrypted community in the list, one channel after another (the list is short and
 * each read stays on the device). `readHeld` is `readGroupPosts(client, id, { held: true })`.
 * Communities with nothing countable are left out of the result: their row shows no number.
 */
export async function unreadByCommunity(
  communities: readonly ListedCommunity[],
  readHeld: (groupId: string) => Promise<CountablePost[]>,
  lastReadOf: (key: string) => number,
  selfInbox: string,
  me: string,
): Promise<Record<string, CommunityUnread>> {
  const out: Record<string, CommunityUnread> = {};
  for (const c of communities) {
    const pairs = countableChannels(c).filter(([key]) => lastReadOf(key) > 0);
    if (!pairs.length) continue;
    const channels: CountableChannel[] = [];
    for (const [key, gid] of pairs) channels.push({ key, posts: await within(readHeld(gid), HELD_READ_LIMIT_MS, [] as CountablePost[]) });
    out[c.id] = countUnread(channels, lastReadOf, selfInbox, me);
  }
  return out;
}
