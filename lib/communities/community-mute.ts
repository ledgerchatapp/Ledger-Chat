/**
 * lib/communities/community-mute.ts: mute a community (design 146, wave 104, 27 Dec 2026).
 *
 * Ficha docs/plan/fichas/146-silenciar-una-comunidad.md, form (a), approved by the operator's
 * delegation (docs/plan/DECISIONES_2026-12-27.md): communities say what is new only inside the app.
 * The list of communities shows a number per community, worked out on this device from the posts it
 * already holds (lib/communities/community-unread.ts); nothing new goes to our server or to a push
 * service. Muting a community takes that number away, except for mentions of you while «Notify me
 * if I'm mentioned» is on (on by default, decision 2 of the ficha). There is no announcements
 * channel (decision 3), so the board's «Notify me of announcements» is not offered.
 *
 * Stored like a chat's mute (lib/chat/mute.ts), in the account's device store (lib/sync/deviceState.ts),
 * synced encrypted to your other devices only, under keys of their own so the muted-chats list
 * (`muted:<peer>`) never shows a community:
 *   `cmute:<communityId>`     true (Always) or the end in ms (8 hours, 1 week); null when not muted
 *   `cmuteall:<communityId>`  true when mentions are muted too; null (the default) when they still count
 *
 * Pure: no storage, no React.
 */
import { muteEnd, muteExpired, type MuteChoice } from '@/lib/chat/mute';

/** A community id as our server makes them (cuid), checked before it becomes a synced key. */
export const COMMUNITY_ID_RE = /^[A-Za-z0-9_-]{6,64}$/;

export const communityMuteKey = (id: string) => `cmute:${id}`;
export const communityMuteAllKey = (id: string) => `cmuteall:${id}`;

export interface CommunityMute {
  muted: boolean;
  /** The end in ms, or null for Always (and when not muted). */
  until: number | null;
  /** Mentions of you still count while muted. */
  mentions: boolean;
}

export const NOT_MUTED: CommunityMute = { muted: false, until: null, mentions: true };

/** What to store when muting: Always keeps no end. Null for an id that cannot be a key. */
export function communityMuteChanges(id: string, choice: MuteChoice, notifyMentions: boolean, now = Date.now()): Record<string, true | number | null> | null {
  if (!COMMUNITY_ID_RE.test(id)) return null;
  const end = muteEnd(choice, now);
  return { [communityMuteKey(id)]: end ?? true, [communityMuteAllKey(id)]: notifyMentions ? null : true };
}

/** What to store when unmuting (also when a timed mute ends). */
export function communityUnmuteChanges(id: string): Record<string, null> | null {
  if (!COMMUNITY_ID_RE.test(id)) return null;
  return { [communityMuteKey(id)]: null, [communityMuteAllKey(id)]: null };
}

/** The mute of one community, read through `get`. A mute whose end has passed reads as not muted. */
export function readCommunityMute(get: (key: string) => unknown, id: string, now = Date.now()): CommunityMute {
  if (!COMMUNITY_ID_RE.test(id)) return NOT_MUTED;
  const v = get(communityMuteKey(id));
  const timed = typeof v === 'number' && Number.isFinite(v) && v > 0;
  if (v !== true && !timed) return NOT_MUTED;
  if (timed && muteExpired(v, now)) return NOT_MUTED;
  return { muted: true, until: timed ? (v as number) : null, mentions: get(communityMuteAllKey(id)) !== true };
}

/** Communities whose timed mute has ended: the list clears them, as the chat list does for chats. */
export function expiredCommunityMutes(ids: Iterable<string>, get: (key: string) => unknown, now = Date.now()): string[] {
  const out: string[] = [];
  for (const id of ids) {
    if (!COMMUNITY_ID_RE.test(id)) continue;
    const v = get(communityMuteKey(id));
    if (typeof v === 'number' && muteExpired(v, now)) out.push(id);
  }
  return out;
}

/** True for a device-sync key this file owns, so the list knows when to read again. */
export function isCommunityMuteKey(key: string): boolean {
  return key.startsWith('cmute:') || key.startsWith('cmuteall:');
}

export interface CommunityUnread {
  /** Posts from others you have not read, on this device. */
  posts: number;
  /** Of those, the ones that mention you. */
  mentions: number;
}

export interface CommunityBadge {
  /** The number on the row; 0 shows nothing. */
  count: number;
  /** The number counts mentions only (the community is muted, mentions still count). */
  mentionsOnly: boolean;
}

/** What the row shows: everything unread, or while muted only the mentions (if they still count). */
export function communityBadge(unread: CommunityUnread | null | undefined, mute: CommunityMute): CommunityBadge {
  const posts = Math.max(0, Math.floor(unread?.posts ?? 0));
  const mentions = Math.min(posts, Math.max(0, Math.floor(unread?.mentions ?? 0)));
  if (!mute.muted) return { count: posts, mentionsOnly: false };
  if (mute.mentions && mentions > 0) return { count: mentions, mentionsOnly: true };
  return { count: 0, mentionsOnly: false };
}

/** "99+" above 99, as the chat list. */
export function badgeText(n: number): string {
  return n > 99 ? '99+' : String(n);
}
