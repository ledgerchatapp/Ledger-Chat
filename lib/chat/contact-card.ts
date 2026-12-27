/**
 * lib/chat/contact-card.ts — share a contact in a chat (design 099, wave 106, 27 Dec 2026).
 *
 * Ficha docs/plan/fichas/099-compartir-un-contacto.md, approved by the operator's delegation
 * (docs/plan/DECISIONES_2026-12-27.md) in its narrowest form: only what is already public.
 *
 * The message is `__CONTACT__::{"u":"<username>"}`: the exact username and nothing else. Never an
 * address, never the name you gave that person (193), never a verified mark. It goes through XMTP,
 * end to end encrypted like any other message; nothing new is stored anywhere.
 *
 * Whoever reads it sees a card whose name comes from the reader's own exact lookup
 * (/api/chat/username/lookup, signed in and rate limited), not from the message: a sender cannot make
 * a card say somebody else's name. The card shows no verified mark (decision of 27 Dec 2026); it is
 * seen on the person's profile once the chat is open.
 */
import { canonicalUsername, usernameProblem } from '@/lib/chat/usernames';

export const CONTACT_PREFIX = '__CONTACT__::';
/** A username is at most 32 characters; the whole message never needs more than this. */
export const CONTACT_MAX_CHARS = 80;
/** The card asks the chat to open (or request) a chat with this username; detail: { username }. */
export const CONTACT_OPEN_EVENT = 'ledger:contact-card-open';

export interface ContactCard { u: string }

/** The message for a username, or null when it could never be anybody's (reserved included). */
export function encodeContactCard(input: string): string | null {
  const u = canonicalUsername(input);
  if (usernameProblem(u) !== null) return null;
  return `${CONTACT_PREFIX}${JSON.stringify({ u })}`;
}

/**
 * The username in a contact message, or null. Only the canonical form of a username that could be
 * saved is accepted; any other field in the JSON is ignored, so nothing else a sender writes there
 * ever reaches the screen.
 */
export function parseContactCard(content: unknown): ContactCard | null {
  if (typeof content !== 'string' || !content.startsWith(CONTACT_PREFIX) || content.length > CONTACT_MAX_CHARS) return null;
  let data: unknown;
  try { data = JSON.parse(content.slice(CONTACT_PREFIX.length)); } catch { return null; }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const u = (data as { u?: unknown }).u;
  if (typeof u !== 'string' || u !== canonicalUsername(u) || usernameProblem(u) !== null) return null;
  return { u };
}

/** What stands for it in the list of chats, notifications and quotes (translated by lib/i18n/preview.ts). */
export function contactCardPreview(card: ContactCard | null): string {
  return card ? `Contact: @${card.u}` : 'Contact';
}

// ── What the card shows ───────────────────────────────────────────────────

export interface FoundContact { address: string; username: string; name: string | null; moved: boolean }

/** Who the shared person is to the reader: themselves, someone they already have a chat with, or new. */
export type ContactRelation = 'self' | 'contact' | 'new';

export type ContactCardState =
  | { kind: 'looking' }
  | { kind: 'found'; name: string; address: string; relation: ContactRelation; moved: boolean }
  | { kind: 'gone' }
  | { kind: 'offline' }
  | { kind: 'error' };

/**
 * The state of a card from its lookup: `undefined` while it runs, the account or null (nobody has
 * that name), or the error it threw. Offline wins over a lookup that failed, so the card says why.
 * The name is the server's; without one, the username itself.
 */
export function contactCardState(
  card: ContactCard,
  lookup: FoundContact | null | undefined,
  error: unknown,
  online: boolean,
  relationOf: (address: string) => ContactRelation = () => 'new',
): ContactCardState {
  if (error !== undefined && error !== null) return online ? { kind: 'error' } : { kind: 'offline' };
  if (lookup === undefined) return online ? { kind: 'looking' } : { kind: 'offline' };
  if (lookup === null) return { kind: 'gone' };
  const address = lookup.address.toLowerCase();
  const name = (lookup.name ?? '').trim() || `@${card.u}`;
  return { kind: 'found', name, address, relation: relationOf(address), moved: lookup.moved };
}

/** Two letters for the avatar, from the name or the username. */
export function contactInitials(label: string): string {
  const words = label.replace(/^@+/, '').split(/[\s._-]+/).filter(Boolean);
  const letters = words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? '').slice(0, 2);
  return letters.toUpperCase() || '·';
}

// ── One lookup per username at a time ─────────────────────────────────────

/** A chat with many cards asks once per username, not once per card or per render. */
export const CONTACT_LOOKUP_TTL_MS = 5 * 60_000;
type Entry = { at: number; promise: Promise<FoundContact | null> };
const cache = new Map<string, Entry>();

/**
 * Looks a username up once and shares the answer for a few minutes, found or not. A failure is not
 * kept: the next card tries again.
 */
export function lookupContactOnce(username: string, lookup: (u: string) => Promise<FoundContact | null>, now: number = Date.now()): Promise<FoundContact | null> {
  const key = canonicalUsername(username);
  const hit = cache.get(key);
  if (hit && now - hit.at < CONTACT_LOOKUP_TTL_MS) return hit.promise;
  const promise = lookup(key);
  cache.set(key, { at: now, promise });
  promise.catch(() => { if (cache.get(key)?.promise === promise) cache.delete(key); });
  return promise;
}

/** For tests. */
export function clearContactLookups(): void {
  cache.clear();
}
