/**
 * lib/chat/public-name.ts: the one rule for the name of a person (29 Dec 2026).
 *
 * Until today each screen had its own: requests, communities, stories and the search put the old
 * onboarding handle (User.chatName) first, the profile put the name first. An account that chose
 * neither has the database default in chatName, so people who HAD set their name in Settings were
 * still announced as "Ledger User" in requests, and a new name never reached half of the screens.
 *
 * Now every route and every screen asks here. In this order:
 *   1. the name of their document, when they are verified with ZKPassport;
 *   2. the name they wrote in Settings (User.displayName);
 *   3. their @username (ChatUsername);
 *   4. the handle of the old onboarding (User.chatName), unless it is the default;
 *   5. nobody's name: null, and the screen shows the shortened wallet.
 * A name you save for a contact goes before 2 to 5, on your devices only (lib/wallet/localAddressBook.ts).
 *
 * Pure: no React, no database. Server lookups are in lib/chat/public-names.ts.
 */

/** What the database writes for an account that never chose a name. It names nobody. */
export const DEFAULT_PROFILE_NAME = 'Ledger User';

/** Characters, as people count them, that a name can have. */
export const PROFILE_NAME_MAX = 40;
/** Room for names made of long emoji, without letting one name carry a page of marks. */
const PROFILE_NAME_MAX_UNITS = 96;

/**
 * Control characters, characters that change the direction of the text around them, and spaces that
 * take no room. The joiners (U+200C, U+200D) stay: emoji and several alphabets need them.
 */
const INVISIBLE = /[\u0000-\u0008\u000e-\u001f\u007f-\u009f\u00ad\u061c\u180e\u200b\u200e\u200f\u202a-\u202e\u2060-\u206f\ufeff\ufff9-\ufffb]/g;
/** Letters and marks that draw nothing: a name of only these is an empty name. */
const DRAWS_NOTHING = /[\s\u034f\u115f\u1160\u17b4\u17b5\u200c\u200d\u2800\u3164\ufe00-\ufe0f\uffa0]/g;
/** A wallet, whole or shortened ("0x12ab…cd34"). "0xMaki" is a name. */
const WALLET = /^0x(?:[0-9a-f]{6,}|[0-9a-f]{2,}(?:…|\.{2,})[0-9a-f]*)$/i;
/** What accepting a filtered message used to save as the name of the person. */
const CHAT_WALLET = /^chat 0x[0-9a-f]{2,}$/i;

/** The characters of a text as people see them, so that no emoji or accented letter is cut in two. */
function characters(s: string): string[] {
  const I = Intl as unknown as { Segmenter?: new (l?: string, o?: { granularity: 'grapheme' }) => { segment(t: string): Iterable<{ segment: string }> } };
  if (typeof I.Segmenter === 'function') return Array.from(new I.Segmenter(undefined, { granularity: 'grapheme' }).segment(s), (x) => x.segment);
  return Array.from(s);
}

function clip(s: string, dots: boolean): string {
  const all = characters(s);
  if (all.length <= PROFILE_NAME_MAX && s.length <= PROFILE_NAME_MAX_UNITS) return s;
  let out = '';
  let n = 0;
  const max = dots ? PROFILE_NAME_MAX - 1 : PROFILE_NAME_MAX;
  for (const c of all) {
    if (n + 1 > max || out.length + c.length > PROFILE_NAME_MAX_UNITS) break;
    out += c;
    n += 1;
  }
  return dots ? `${out.trimEnd()}…` : out.trimEnd();
}

function tidy(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  // Half an emoji (a text cut by its units) is dropped: Array.from gives it alone.
  const s = Array.from(raw).filter((c) => !(c.length === 1 && c >= '\ud800' && c <= '\udfff')).join('')
    .replace(/[\t-\r\u2028\u2029]/g, ' ').replace(INVISIBLE, '').normalize('NFC').replace(/\s+/g, ' ').trim();
  return s.replace(DRAWS_NOTHING, '') ? s : '';
}

/** Text that stands where a name should be and names nobody: nothing, the default, or a wallet. */
export function isPlaceholderName(raw: unknown): boolean {
  const s = tidy(raw);
  return !s || s.toLowerCase() === DEFAULT_PROFILE_NAME.toLowerCase() || WALLET.test(s) || CHAT_WALLET.test(s);
}

/** A name as it is saved: one line, nothing invisible, at most 40 characters. '' when it names nobody. */
export function cleanProfileName(raw: unknown): string {
  return isPlaceholderName(raw) ? '' : clip(tidy(raw), false);
}

/** A name as it is shown, or null when it names nobody. A longer one, saved before, ends in "…". */
export function profileNameOrNull(raw: unknown): string | null {
  return isPlaceholderName(raw) ? null : clip(tidy(raw), true);
}

export interface NameParts {
  /** The name of their document (lib/personhood/store.ts verifiedNames). */
  verified?: string | null;
  displayName?: string | null;
  username?: string | null;
  chatName?: string | null;
}

/** The name of a person for everybody, by the order at the top of this file, or null. */
export function publicName(p: NameParts): string | null {
  return profileNameOrNull(p.verified) ?? profileNameOrNull(p.displayName)
    ?? (p.username ? `@${p.username}` : null) ?? profileNameOrNull(p.chatName);
}

export const shortWallet = (a: string): string => (a.length > 12 ? `${a.slice(0, 6)}…${a.slice(-4)}` : a);

/**
 * What this device should take from your public profile as your own name, when it has none.
 * undefined: nothing to change. A name you removed on purpose (saved as '') does not come back.
 */
export function ownNameToAdopt(mine: string | null | undefined, profile: { displayName?: string | null; chatName?: string | null } | null | undefined): string | undefined {
  if (!isPlaceholderName(mine)) return undefined;
  const removed = profile?.displayName === '';
  const theirs = cleanProfileName(profile?.displayName) || (removed ? '' : cleanProfileName(profile?.chatName));
  // "Ledger User" or a wallet kept as your name by an older version is cleaned even with nothing to put there.
  return theirs === (mine ?? '') ? undefined : theirs;
}

/** Your name is on this device and the server never got it (a failed save): it has to be sent again. */
export function ownNameToPublish(mine: string | null | undefined, profile: { displayName?: string | null } | null | undefined): string | null {
  const name = cleanProfileName(mine);
  if (!name || !profile || profile.displayName === '') return null;
  return isPlaceholderName(profile.displayName) ? name : null;
}
