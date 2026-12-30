/**
 * lib/privacy/maximum.ts — Settings › Privacy › Maximum privacy (30 Dec 2026).
 *
 * One tap for every setting that gives something away, with what each one costs said before. It is not
 * a setting of its own: whether it is on is read from the settings themselves, so it can never say
 * «on» while one of them is off, on this device or another.
 *
 * What it does not touch, on purpose: disappearing messages (they delete things) and the PIN or
 * passkey lock (it needs one to exist). What it cannot hide is said on the same screen.
 */
import { alertShows } from '@/lib/privacy/defaults';
import { DEFAULT_PXE_SETTINGS, type LedgerProtocolSettings } from '@/lib/settings/schema';

type Settings = Partial<LedgerProtocolSettings>;

export interface MaximumItem {
  id: string;
  /** English keys, shown through t(). */
  label: string;
  cost: string;
  /** What is written when it is not in place. */
  set: Settings;
  inPlace: (s: Settings) => boolean;
}

const orDefault = <K extends keyof LedgerProtocolSettings>(s: Settings, k: K): LedgerProtocolSettings[K] => s[k] ?? DEFAULT_PXE_SETTINGS[k];

export const MAXIMUM_PRIVACY: readonly MaximumItem[] = [
  {
    id: 'last-seen',
    label: 'Nobody is shown when you are online',
    cost: 'The app stops telling our server too. You do not see when others are online.',
    set: { privacy_last_seen: 'nobody' },
    inPlace: (s) => orDefault(s, 'privacy_last_seen') === 'nobody',
  },
  {
    id: 'read',
    label: 'Nobody sees when you have read a message',
    cost: 'You do not see when others read yours.',
    set: { show_read_receipts: false },
    inPlace: (s) => orDefault(s, 'show_read_receipts') === false,
  },
  {
    id: 'typing',
    label: 'Nobody sees when you are typing',
    cost: 'You do not see when others are typing.',
    set: { typing_indicators: false },
    inPlace: (s) => orDefault(s, 'typing_indicators') === false,
  },
  {
    id: 'links',
    label: 'Links do not ask for a preview',
    cost: 'You see the link without its picture. Neither our server nor that site learns that you received it.',
    set: { link_previews: false },
    inPlace: (s) => orDefault(s, 'link_previews') === false,
  },
  {
    id: 'alerts',
    label: 'Alerts say only “New message”',
    cost: 'You open the app to know who wrote.',
    set: { hide_notification_content: true, notification_show_sender: false },
    inPlace: (s) => alertShows(s) === 'none',
  },
  {
    id: 'calls',
    label: 'Calls hide your IP address from the other person',
    cost: 'They go through a relay, and may sound worse on a slow network.',
    set: { webrtc_ip_masking: true },
    inPlace: (s) => orDefault(s, 'webrtc_ip_masking') === true,
  },
  {
    id: 'profile',
    label: 'Only your contacts see your photo and your info',
    cost: 'Whoever finds you by your username sees neither.',
    set: { privacy_profile_photo: 'contacts', privacy_bio: 'contacts' },
    inPlace: (s) => orDefault(s, 'privacy_profile_photo') !== 'everybody' && orDefault(s, 'privacy_bio') !== 'everybody',
  },
  {
    id: 'groups',
    label: 'Only your contacts can add you to groups',
    cost: 'Anybody else has to be your contact first.',
    set: { privacy_group_invites: 'contacts' },
    inPlace: (s) => orDefault(s, 'privacy_group_invites') !== 'everybody',
  },
  {
    id: 'strangers',
    label: 'Strangers wait in Requests',
    cost: 'Their first message does not ring or alert you.',
    set: { g8_privacy_shield: true },
    inPlace: (s) => orDefault(s, 'g8_privacy_shield') === true,
  },
  {
    id: 'screen',
    label: 'The chat is covered when you leave it',
    cost: 'You cannot select text in the chat.',
    set: { anti_screenshot: true },
    inPlace: (s) => orDefault(s, 'anti_screenshot') === true,
  },
];

export const maximumMissing = (s: Settings): MaximumItem[] => MAXIMUM_PRIVACY.filter((i) => !i.inPlace(s));

/**
 * What to write to put everything in place, and what was there before. A stricter choice that the
 * person had already made (a photo that nobody sees) is in place, so it is left as it is.
 */
export function turnOnMaximum(s: Settings): { set: Settings; before: Settings } {
  const set: Settings = {};
  const before: Settings = {};
  for (const item of maximumMissing(s)) {
    for (const k of Object.keys(item.set) as Array<keyof LedgerProtocolSettings>) {
      // Of two settings in one line, only the one that is loose changes.
      if ((k === 'privacy_profile_photo' || k === 'privacy_bio') && orDefault(s, k) !== 'everybody') continue;
      if (orDefault(s, k) === item.set[k]) continue;
      (set as Record<string, unknown>)[k] = item.set[k];
      (before as Record<string, unknown>)[k] = orDefault(s, k);
    }
  }
  return { set, before };
}

/** Back to how it was, except for what the person has changed by hand since. */
export function goBack(s: Settings, before: Settings): Settings {
  const written: Settings = Object.assign({}, ...MAXIMUM_PRIVACY.map((i) => i.set));
  const out: Settings = {};
  for (const [k, v] of Object.entries(before)) {
    const key = k as keyof LedgerProtocolSettings;
    if (!(key in written) || typeof v !== typeof DEFAULT_PXE_SETTINGS[key]) continue;
    if (s[key] === written[key]) (out as Record<string, unknown>)[key] = v;
  }
  return out;
}

/* ---- how it was, kept on this device only ---- */

const beforeKey = (account: string) => `ledger_privacy_before_${account.toLowerCase()}`;

export function rememberBefore(account: string, before: Settings): void {
  try { if (Object.keys(before).length) localStorage.setItem(beforeKey(account), JSON.stringify(before)); } catch { /* then there is no way back in one tap */ }
}
export function readBefore(account: string): Settings | null {
  try {
    const v = JSON.parse(localStorage.getItem(beforeKey(account)) || 'null');
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Settings) : null;
  } catch { return null; }
}
export function forgetBefore(account: string): void {
  try { localStorage.removeItem(beforeKey(account)); } catch { /* nothing was kept */ }
}

/** Every English text of the screen that comes from here, for the translation check. */
export const maximumPrivacyKeys = (): string[] => MAXIMUM_PRIVACY.flatMap((i) => [i.label, i.cost]);
