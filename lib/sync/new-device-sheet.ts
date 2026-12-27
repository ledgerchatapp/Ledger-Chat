/**
 * lib/sync/new-device-sheet.ts — «New device on your account», shown once on the device itself after
 * its first run (design 015, form B of docs/plan/fichas/015-recuperacion-completada.md, approved by the
 * operator's delegation of 27-12-2026, docs/plan/DECISIONES_2026-12-27.md).
 *
 * The device does not know whether the person recovered a lost account or added one more device: every
 * way in ends in the same sign-in. So the sheet never says «Account recovered». It says what this device
 * knows (lib/sync/device-setup.ts, through lib/sync/first-sync.ts) and, as a condition, what to do if
 * another device was lost: a linked computer can be unlinked; a phone with its own passkey cannot be
 * signed out from here (components/link/LinkedDevicesPanel.tsx).
 *
 * Rules:
 * - Only after this tab saw the first run of a new installation start («opening») and end in «ready» or
 *   «partial». Never on «none» or while «opening»; never on a device that already had the account.
 * - Once per account on this browser: a mark in localStorage (try/catch), like lib/link/new-device-notice.ts.
 *   A run tried again («partial» again) does not bring it back.
 * - Nothing is sent anywhere; no new data on the server.
 */
import type { DeviceSetup } from '@/lib/sync/device-setup';
import { firstSyncView, type FirstSyncStatus } from '@/lib/sync/first-sync';

export const NEW_DEVICE_SHEET_KEY = 'hl.sync.new-device-sheet.v1';
/** Accounts remembered per browser; the oldest are forgotten first. */
export const NEW_DEVICE_SHEET_MAX = 20;

export const NEW_DEVICE_SHEET_NOTE = 'Lost another device? A linked computer is unlinked in Settings › Linked devices. A phone with its own passkey cannot be signed out from here.';

export interface NewDeviceSheetView {
  chatsStatus: FirstSyncStatus;
  chatsWord: string;
  earlier: string;
}

/** Whether the sheet is due now. `sawOpening`: this tab saw the first run start. */
export function newDeviceSheetDue(s: DeviceSetup, sawOpening: boolean, alreadyShown: boolean): boolean {
  if (!sawOpening || alreadyShown) return false;
  return s.phase === 'ready' || s.phase === 'partial';
}

/** What the sheet says about the chats and the earlier messages, from the same words as design 030. */
export function newDeviceSheetView(s: DeviceSetup): NewDeviceSheetView | null {
  if (s.phase !== 'ready' && s.phase !== 'partial') return null;
  // `now = at`: the words of the moment the run ended, not the 12 s life of the desktop panel.
  const v = firstSyncView(s, s.at);
  return v ? { chatsStatus: v.chatsStatus, chatsWord: v.chatsWord, earlier: v.earlier } : null;
}

type Store = Pick<Storage, 'getItem' | 'setItem'>;
const browserStore = (): Store | undefined => {
  try {
    return typeof window === 'undefined' ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
};

const norm = (address: string | null | undefined) => (typeof address === 'string' ? address.trim().toLowerCase() : '');

function readList(store: Store | undefined): string[] {
  try {
    const raw = store?.getItem(NEW_DEVICE_SHEET_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** Whether this browser already showed the sheet for this account. No account: treated as shown. */
export function newDeviceSheetShown(address: string | null | undefined, store: Store | undefined = browserStore()): boolean {
  const a = norm(address);
  if (!a) return true;
  return readList(store).includes(a);
}

/** Remembers that the sheet was shown for this account. Storage blocked: it may show again next visit. */
export function markNewDeviceSheetShown(address: string | null | undefined, store: Store | undefined = browserStore()): void {
  const a = norm(address);
  if (!a) return;
  const list = readList(store).filter((x) => x !== a);
  list.push(a);
  try {
    store?.setItem(NEW_DEVICE_SHEET_KEY, JSON.stringify(list.slice(-NEW_DEVICE_SHEET_MAX)));
  } catch {
    /* blocked storage: nothing to remember with */
  }
}
