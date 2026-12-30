// public/wake-sw.js — the worker that a message or a call wakes when Ledger Chat is closed (docs/protocol/WAKE_SPEC.md).
//
// It lives under /wake/, where there is no page, so it touches nothing of the site: only alerts. The relay that wakes it does
// not know who wrote, to whom or what, so it cannot say it either: «New message», «Incoming call». With the app open or on its
// way, the app draws a better one (lib/push/local-alert.ts), here too, and this one gives way.

const ICON = '/icon-192.png';
const BADGE = '/badge-96.png';
const MESSAGE = 'ledger-wake', CALL = 'ledger-wake-call';
// How long a call rings at whoever calls (lib/calls). After it, the alert says that it was missed.
const RINGS_MS = 40_000;
// The page that is alive in the background hears of the message by itself: it is given this long.
const GIVES_WAY_MS = 2_500;
// Chrome lets a push go unseen when the app is on the screen. Safari takes the subscription away for it.
const ALWAYS_SEEN = /AppleWebKit/.test(self.navigator?.userAgent || '') && !/Chrom/.test(self.navigator?.userAgent || '');

self.addEventListener('install', () => self.skipWaiting());

const WORDS = { newMessage: 'New message', open: 'Open Ledger Chat to read it.', call: 'Incoming call', answer: 'Open Ledger Chat to answer.', missed: 'Missed call' };
/** In the language of the person: the page leaves them here (lib/push/wake/words.ts). */
async function words() {
  try {
    const kept = await (await caches.open('hl-i18n')).match('/__i18n/wake');
    const said = kept ? await kept.json() : {};
    return Object.fromEntries(Object.entries(WORDS).map(([k, v]) => [k, typeof said[k] === 'string' && said[k] && said[k].length <= 200 ? said[k] : v]));
  } catch { return WORDS; }
}

const windows = () => self.clients.matchAll({ type: 'window', includeUncontrolled: true });
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
/** An alert that the app itself has just drawn for this. */
async function drawn(call, since) {
  return (await self.registration.getNotifications()).some((n) => (call ? n.tag === 'ledger-call' : (n.tag || '').startsWith('ledger-msg:')) && Number(n.data && n.data.at) >= since - 15_000);
}

async function woken(call) {
  const now = Date.now(), open = await windows();
  if (open.some((w) => w.visibilityState === 'visible') && !ALWAYS_SEEN) return;
  if (open.length) {
    for (let waited = 0; waited < GIVES_WAY_MS; waited += 250) { if (await drawn(call, now)) return; await pause(250); }
  }
  const say = await words();
  const alert = { icon: ICON, badge: BADGE, data: { url: '/chat', at: now } };
  if (!call) { await self.registration.showNotification(say.newMessage, { ...alert, body: say.open, tag: MESSAGE, renotify: true, vibrate: [200, 100, 200] }); return; }
  await self.registration.showNotification(say.call, { ...alert, body: say.answer, tag: CALL, renotify: true, requireInteraction: true, vibrate: [500, 300, 500, 300, 500, 300, 500] });
  await pause(RINGS_MS);
  // Still there: nobody has opened the app.
  if ((await self.registration.getNotifications({ tag: CALL })).some((n) => n.data && n.data.at === now)) {
    await self.registration.showNotification(say.missed, { ...alert, body: '', tag: CALL, silent: true });
  }
}

self.addEventListener('push', (event) => {
  let kind = 'm';
  try { kind = event.data ? event.data.json().k : 'm'; } catch { /* not one of ours: something has to be seen all the same */ }
  event.waitUntil(woken(kind === 'c'));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  event.waitUntil(windows().then((all) => {
    const mine = all.filter((w) => w.url.startsWith(self.location.origin) && 'focus' in w);
    // «Decline» on the alert of a call that the app drew (lib/calls/call-notification.ts): its page declines it.
    if (data.kind === 'call' && event.action === 'decline') {
      mine.forEach((w) => w.postMessage({ type: 'CALL_ACTION', action: 'decline', peer: typeof data.peer === 'string' ? data.peer : '' }));
      return undefined;
    }
    const page = mine.find((w) => new URL(w.url).pathname === '/chat') || mine[0];
    if (page) {
      if (data.kind !== 'call' && data.peerAddress) page.postMessage({ type: 'NAVIGATE_CHAT', peerAddress: data.peerAddress });
      return page.focus();
    }
    const to = new URL('/chat', self.location.origin);
    if (typeof data.peerAddress === 'string' && data.peerAddress) to.hash = `chat=${data.peerAddress}`; // what follows the # never reaches a server
    return self.clients.openWindow ? self.clients.openWindow(to.href) : undefined;
  }));
});
