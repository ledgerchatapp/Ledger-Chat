// "Last seen" privacy, applied on the server.
//
// Each heartbeat stores `<timestamp>|<audience>` under presence:<address>.
// A peer's online status and last-seen time are only returned when
//  - the two wallets are mutual contacts (checked by the route), and
//  - the peer has not chosen "Nobody", and
//  - the person asking has not chosen "Nobody" either. As in other
//    messengers, hiding your own last seen hides everyone else's from you.

export type PresenceAudience = 'everybody' | 'contacts' | 'nobody';
export const DEFAULT_PRESENCE_AUDIENCE: PresenceAudience = 'contacts';

export function normalizeAudience(value: unknown): PresenceAudience {
  if (typeof value !== 'string') return DEFAULT_PRESENCE_AUDIENCE;
  const v = value.trim().toLowerCase();
  if (v === 'everybody' || v === 'all') return 'everybody';
  if (v === 'nobody') return 'nobody';
  if (v === 'contacts') return 'contacts';
  return DEFAULT_PRESENCE_AUDIENCE;
}

/**
 * "Online" means: a Ledger Chat window of that person is open and in the foreground, and it said so
 * within this window. Foreground clients heartbeat every 25 s; a window that goes to the background
 * or closes says "off" at once, so "Online" disappears within seconds, as in WhatsApp.
 */
export const ONLINE_WINDOW_MS = 60_000; // 2 Dec 2026: was 30 s (heartbeat now 25 s)
/** "Last seen" is kept for 30 days (the key's TTL), not the 2 minutes it used to live. */
export const PRESENCE_TTL_S = 30 * 24 * 3600;

export type PresenceState = 'on' | 'off';

export function encodePresence(timestampMs: number, audience: PresenceAudience, state: PresenceState = 'on'): string {
  const base = `${Math.floor(timestampMs)}|${audience}`;
  return state === 'off' ? `${base}|off` : base;
}

export function decodePresence(raw: string | null | undefined): { at: number; audience: PresenceAudience; offline?: true } | null {
  if (!raw || raw === 'TIMEOUT') return null;
  const [ts, aud, state] = raw.split('|');
  const at = Number(ts);
  if (!Number.isFinite(at) || at <= 0) return null;
  // Values written before this format carry no audience; treat as the default.
  const out: { at: number; audience: PresenceAudience; offline?: true } = { at, audience: aud ? normalizeAudience(aud) : DEFAULT_PRESENCE_AUDIENCE };
  if (state === 'off') out.offline = true;
  return out;
}

export function visibleLastActive(peerRaw: string | null | undefined, callerAudience: PresenceAudience): number | null {
  if (callerAudience === 'nobody') return null;
  const peer = decodePresence(peerRaw);
  if (!peer || peer.audience === 'nobody') return null;
  return peer.at;
}

/**
 * What the caller may see of a peer: their last-seen time (or null when either side hides it) and
 * whether they are online right now. Online is never shown when last seen is hidden.
 */
export function visiblePresence(
  peerRaw: string | null | undefined,
  callerAudience: PresenceAudience,
  now: number = Date.now(),
): { lastActiveAt: number | null; online: boolean } {
  const lastActiveAt = visibleLastActive(peerRaw, callerAudience);
  if (lastActiveAt == null) return { lastActiveAt: null, online: false };
  const peer = decodePresence(peerRaw)!;
  return { lastActiveAt, online: !peer.offline && now - peer.at < ONLINE_WINDOW_MS };
}

/* ------------------------------------------------------------------ one question for everybody */

/**
 * 30 Dec 2026. Until this day the app asked about one person: the one whose chat was open. So every
 * 25 seconds, and on each change of chat, our server was told who was reading whom. It needs none of
 * that to answer. The app now asks for all of its contacts with the same words whatever is open, and
 * looks for the right one by itself.
 */
export const MAX_PRESENCE_CONTACTS = 500;
/** How long the server remembers who is a contact of whom, both ways. Blocking somebody forgets it at once. */
export const PRESENCE_PEOPLE_TTL_S = 120;
export const presencePeopleCacheKey = (address: string) => `presence:people:${address.toLowerCase()}`;

/** Said on the device when the person changes who sees their last seen. */
export const LAST_SEEN_CHANGED_EVENT = 'ledger_last_seen_changed';

/** `[last seen, in seconds, 1 if online]` under the start of each address (`presenceKey`). */
export type PeoplePresence = Record<string, [number, 0 | 1]>;

/**
 * The 16 letters that name somebody in the answer. The whole address would be most of what travels.
 * Making an address that starts like another one's takes 2^64 tries, and it has to be a contact too.
 */
export function presenceKey(address: string): string {
  return address.trim().toLowerCase().replace(/^0x/, '').slice(0, 16);
}

/** What the caller may see of all of these people, and only of those who show something. */
export function visiblePeople(
  addresses: readonly string[],
  raws: ReadonlyArray<string | null | undefined>,
  callerAudience: PresenceAudience,
  now: number = Date.now(),
): PeoplePresence {
  const out: PeoplePresence = {};
  if (callerAudience === 'nobody') return out;
  addresses.forEach((address, i) => {
    const { lastActiveAt, online } = visiblePresence(raws[i], callerAudience, now);
    if (lastActiveAt != null) out[presenceKey(address)] = [Math.floor(lastActiveAt / 1000), online ? 1 : 0];
  });
  return out;
}

/** The person whose chat is open, found on the device. */
export function presenceOf(people: PeoplePresence, address: string | null | undefined): { lastSeen: number | null; online: boolean } {
  if (!address || !/^0x[a-f0-9]{40}$/i.test(address.trim())) return { lastSeen: null, online: false };
  const hit = people[presenceKey(address)];
  if (!Array.isArray(hit) || !Number.isFinite(hit[0])) return { lastSeen: null, online: false };
  return { lastSeen: hit[0] * 1000, online: hit[1] === 1 };
}
