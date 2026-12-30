/**
 * lib/push/local-alert.ts: the system alert of a message, drawn by the device that received it.
 *
 * Chrome on Android (so the app of Google Play too) and the web app on an iPhone do not let a page make an alert:
 * `new Notification()` throws there, and only the service worker may show one. Until 30 Dec 2026 the chat made it from the
 * page, in the middle of handling the message: on a phone there was no alert, and what came after it did not run either (the
 * line of that chat did not move and its unread count did not grow). Here the worker is asked first, and nothing throws.
 *
 * Who wrote stays on this device: the address travels from the page to its own worker, which gives it back when the alert is
 * tapped (public/sw.js, NAVIGATE_CHAT), and the chat opens that conversation. It is never sent to a server.
 */

/** The alert of a chat: the next one of the same chat replaces it. */
export const messageTag = (peer: string): string => `ledger-msg:${peer.toLowerCase()}`;
/** White on nothing: Android draws only the shape. The favicon has a full background, and came out as a white square. */
export const ALERT_BADGE = '/badge-96.png';
/** What the worker says to the page when an alert is tapped. */
export const OPEN_CHAT_MESSAGE = 'NAVIGATE_CHAT';

export interface LocalAlert {
  title: string;
  body: string;
  tag: string;
  /** The chat a tap opens: an address or the id of a group. */
  peer?: string;
  /** The app already made its own sound. */
  silent?: boolean;
  /** Rings also when it replaces the one before: a new message, and not one that the network gave twice. */
  again?: boolean;
  /** Stays until it is answered. */
  stays?: boolean;
  /** Only when this browser gets no push: the push of the same message is already on its way here. */
  unlessPush?: boolean;
}

interface Worker {
  showNotification(title: string, options: object): Promise<void>;
  getNotifications?(filter: { tag: string }): Promise<{ close(): void }[]>;
  pushManager?: { getSubscription(): Promise<unknown> };
}
export interface AlertEnv {
  worker(): Promise<Worker | undefined | null>;
  /** The alert a page may make by itself, on a computer. */
  page?(title: string, options: object): void;
}

const here: AlertEnv = {
  worker: async () => (typeof navigator !== 'undefined' && navigator.serviceWorker ? navigator.serviceWorker.getRegistration('/sw.js') as Promise<Worker | undefined> : undefined),
  page: (title, options) => { new Notification(title, options as NotificationOptions); },
};

/** Shows it, and says who drew it. Never throws: a message is handled the same with an alert or without one. */
export async function showAlert(a: LocalAlert, env: AlertEnv = here): Promise<'worker' | 'page' | 'push' | 'none'> {
  const common = { body: a.body, tag: a.tag, ...(a.stays ? { requireInteraction: true } : {}), ...(a.silent ? { silent: true } : {}) };
  try {
    const worker = await env.worker();
    if (worker && typeof worker.showNotification === 'function') {
      if (a.unlessPush && await worker.pushManager?.getSubscription().catch(() => null)) return 'push';
      await worker.showNotification(a.title, {
        ...common,
        icon: '/icon-192.png',
        badge: ALERT_BADGE,
        ...(a.again && !a.silent ? { renotify: true } : {}),
        data: { url: '/chat', ...(a.peer ? { peerAddress: a.peer } : {}) },
      });
      return 'worker';
    }
  } catch { /* the worker could not: the page tries */ }
  try {
    if (!env.page) return 'none';
    env.page(a.title, { ...common, icon: '/favicon.ico' });
    return 'page';
  } catch { return 'none'; }
}

/** On a phone with the app in front, its own notice and its sound are enough: the system's would come down over them. */
export const noticedInApp = (): boolean => typeof document !== 'undefined' && document.visibilityState === 'visible' && !!window.matchMedia?.('(pointer: coarse)').matches;

/** Takes away the alerts of a chat that is being read. On a phone they stay until somebody does. */
export async function closeAlerts(peer: string, env: AlertEnv = here): Promise<void> {
  try {
    const worker = await env.worker();
    for (const n of await worker?.getNotifications?.({ tag: messageTag(peer) }) ?? []) n.close();
  } catch { /* nothing to take away */ }
}

/** An address or the id of a group, as it was given; anything else is null. */
const chatId = (v: unknown): string | null => (typeof v === 'string' && /^(?:0x[0-9a-f]{40}|[0-9a-f]{32})$/i.test(v) ? v : null);

/** The chat a tapped alert asks for, from what the worker posts. Null for any other message. */
export function tappedChat(data: unknown): string | null {
  const d = data as { type?: unknown; peerAddress?: unknown } | null;
  return d && typeof d === 'object' && d.type === OPEN_CHAT_MESSAGE ? chatId(d.peerAddress) : null;
}
/** The same when no window was open: the worker opens one at /chat#chat=<peer>. What follows the # never reaches a server. */
export const chatInHash = (hash: string): string | null => chatId(/^#chat=([^&]+)$/.exec(hash)?.[1]);
