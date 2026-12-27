/**
 * lib/sync/new-device-here.ts — design 015, form B (docs/plan/fichas/015-recuperacion-completada.md,
 * approved by the operator's delegation on 27 Dec 2026): «This device is new on your account».
 *
 * The device does not know whether the person recovered the account or only added another device: the
 * three ways in all end in the same sign-in. It knows that this installation is new and where its first
 * run is (lib/sync/device-setup.ts), so the sheet says only that, once per installation:
 *   - due only when a new installation's first run has finished here (`ready` or `partial`), never with
 *     `none` (not a new device) nor `opening` (nothing true to say yet), and only with its installation id;
 *   - once per installation: a mark in localStorage, set when it is shown, so it never comes back;
 *   - storage blocked: not shown at all (it could not be kept to once).
 * Nothing is sent anywhere.
 */
import type { DeviceSetup } from '@/lib/sync/device-setup';

export const NEW_DEVICE_HERE_KEY = (installation: string) => `hl.sync.new-device-here.v1.${installation}`;

type Store = Pick<Storage, 'getItem' | 'setItem'>;

export function browserStore(): Store | null {
  try { return typeof window === 'undefined' ? null : window.localStorage; } catch { return null; }
}

/** Whether the sheet is due now on this device. */
export function newDeviceHereDue(setup: DeviceSetup, store: Store | null, online = true): boolean {
  if (setup.phase !== 'ready' && setup.phase !== 'partial') return false;
  const inst = typeof setup.installation === 'string' ? setup.installation.trim() : '';
  if (!inst || !store || !online) return false;
  try { return !store.getItem(NEW_DEVICE_HERE_KEY(inst)); } catch { return false; }
}

/** Remembers that the sheet was shown for this installation. False when it could not be kept. */
export function markNewDeviceHereShown(installation: string, store: Store | null, now: number = Date.now()): boolean {
  const inst = installation.trim();
  if (!inst || !store) return false;
  try { store.setItem(NEW_DEVICE_HERE_KEY(inst), String(now)); return true; } catch { return false; }
}
