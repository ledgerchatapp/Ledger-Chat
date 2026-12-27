/**
 * lib/brand/stores.ts: where Ledger Chat stands in the app stores, and the one place that names the files of their marks.
 * The operator's words, 27 December 2026: «we are on Google Play in closed beta, we will soon open it all to the public, and
 * later we will open on the App Store».
 *
 * Google Play: the Android app (android/, org.ledgerchat.app) has been in closed testing since 25 December 2026
 * (docs/play/README.md §3). Its listing does not open for people outside the test, so nothing links to it yet: set
 * `href` once the app is public, or to the test's join page if the operator publishes one.
 * App Store: no build has been submitted. It comes after Google Play, without a date. Apple licenses its badge and its App
 * Store icon only for apps available on the App Store (https://developer.apple.com/app-store/marketing/guidelines), so until
 * then the name is written in text (the operator's choice, 27-12-2026); Apple's own badge comes with the listing.
 *
 * The Google Play file is the one the operator supplied, cropped and nothing else; its record is in public/brand/README.md.
 * components/brand/StoreBadges.tsx draws them. The Android app (lib/edition/play.ts) does not show them: it is the app.
 */
export type StoreState = 'closed-beta' | 'later';

export interface Store {
  id: 'google-play' | 'app-store';
  name: string;
  /** The file as served, and its size in px. Null: the name, in text. */
  mark: { src: string; width: number; height: number } | null;
  state: StoreState;
  /** The line under the state, in English: the key of its translation. */
  line: string;
  href: string | null;
}

export const STORES: readonly Store[] = [
  {
    id: 'google-play',
    name: 'Google Play',
    mark: { src: '/brand/stores/google-play.webp', width: 567, height: 128 },
    state: 'closed-beta',
    line: 'Open to everyone soon.',
    href: null,
  },
  {
    id: 'app-store',
    name: 'App Store',
    mark: null,
    state: 'later',
    line: 'After Google Play.',
    href: null,
  },
];

/** The word of each state, in English: the key of its translation (both are in lib/i18n/messages already). */
export const STATE_LABEL: Record<StoreState, string> = { 'closed-beta': 'Closed beta', later: 'Later' };

/** Height of a mark on screen, in px: the logo carries its own name. */
export const MARK_HEIGHT = 28;
