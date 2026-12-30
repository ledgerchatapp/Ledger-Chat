/**
 * The state of alerts on this device, for Settings → Notifications (design 208, 14 Dec 2026):
 * one word with its icon tone, one sentence, and the one action that applies. Pure, so the
 * screen and its test read the same table.
 *
 *  - Push needs a service worker and the Push API (lib/push/usePushNotifications.ts). Without them a
 *    browser can still show alerts while the app is open, through the Notification API.
 *  - With Ledger Chat closed they arrive only where the relay wakes devices (lib/push/wake), and from
 *    people this person has written to: it is said only then (until 30 Dec 2026 it was said always).
 *  - On iPhone and iPad, web push exists only for a site added to the Home Screen.
 */

export type PushDeviceState = 'on' | 'off' | 'blocked' | 'ask' | 'open-only' | 'unsupported';
export type PushDeviceAction = 'subscribe' | 'unsubscribe' | 'allow' | null;

export interface PushDeviceInput {
  /** Service worker + Push API available. */
  pushSupported: boolean;
  /** This browser holds a push subscription. */
  subscribed: boolean;
  /** Notification.permission, or null when the browser has no Notification API. */
  permission: 'default' | 'granted' | 'denied' | null;
}

export function pushDeviceState(p: PushDeviceInput): PushDeviceState {
  if (p.permission === 'denied') return 'blocked';
  if (p.pushSupported) return p.subscribed ? 'on' : 'off';
  if (p.permission === null) return 'unsupported';
  return p.permission === 'granted' ? 'open-only' : 'ask';
}

export const PUSH_DEVICE_COPY: Record<PushDeviceState, { word: string; tone: 'ok' | 'muted' | 'danger'; text: string; action: PushDeviceAction; actionLabel: string | null }> = {
  on: { word: 'Receives alerts', tone: 'ok', text: 'Alerts arrive while Ledger Chat is open or in the background.', action: 'unsubscribe', actionLabel: 'Turn off' },
  off: { word: 'Off', tone: 'muted', text: 'Turn them on to know when someone writes to you.', action: 'subscribe', actionLabel: 'Turn on' },
  blocked: { word: 'Blocked', tone: 'danger', text: 'Blocked in your browser. Allow them in the site settings.', action: null, actionLabel: null },
  ask: { word: 'Off', tone: 'muted', text: 'This browser shows alerts only while Ledger Chat is open.', action: 'allow', actionLabel: 'Allow' },
  'open-only': { word: 'While open', tone: 'ok', text: 'This browser shows alerts only while Ledger Chat is open.', action: null, actionLabel: null },
  unsupported: { word: 'Not supported', tone: 'muted', text: 'Not supported in this browser', action: null, actionLabel: null },
};

/** The sentence under the state. */
export const WHEN_CLOSED_TEXT = 'Alerts arrive even when Ledger Chat is closed, from people you have written to.';
export const pushDeviceText = (state: PushDeviceState, whenClosed: boolean): string => (state === 'on' && whenClosed ? WHEN_CLOSED_TEXT : PUSH_DEVICE_COPY[state].text);

/** iPhone or iPad outside the Home Screen app, where alerts cannot arrive with the app closed. */
export function needsHomeScreenForPush(state: PushDeviceState, ios: boolean, standalone: boolean): boolean {
  return ios && !standalone && state !== 'on' && state !== 'blocked';
}

/** iPhone, iPod, iPad, and iPadOS that reports a Mac user agent (as lib/auth/wc-sign-request.ts). */
export function isAppleMobile(ua: string, maxTouchPoints: number): boolean {
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1);
}
