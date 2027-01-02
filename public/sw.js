// Self-unregister immediately on localhost/127.0.0.1 to avoid chunk poisoning in dev
if (typeof self !== 'undefined' && (self.location.hostname === 'localhost' || self.location.hostname === '127.0.0.1')) {
  self.addEventListener('install', () => self.skipWaiting());
  self.addEventListener('activate', (event) => {
    event.waitUntil(
      caches.keys()
        .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
        .then(() => self.registration.unregister())
    );
  });
}

// public/sw.js — the one service worker for Ledger Chat (scope "/").
//
// Before: two different workers (sw.js and ledger-sw.js) were registered on
// the same scope, so whichever registered last replaced the other. The push
// worker also pre-cached four files that do not exist, so its install always
// failed and push notifications could never show. And the cache-first fetch
// handler served an old "/" after every deploy, pointing at chunks that no
// longer existed (the ChunkLoadError the page has a recovery script for).
//
// Now: one worker; pages are network-first (fresh HTML after a deploy,
// cached shell only when offline); hashed build assets are cache-first; the
// API and anything that is not a same-origin GET is never touched.

// Bumped 3 Dec 2026: every device drops its old asset cache once (see the .wasm retry below).
// V02, V03 (18 Dec 2026): the cached pages belong to one build. The page registers this worker as
// /sw.js?v=<build> (lib/pwa/sw-url.ts), so a deploy installs a new worker whose activation drops the
// pages of the previous build: offline, an old page whose scripts no longer exist is never served.
// Scripts, fonts and .wasm have content hashes in their names, so their cache is kept across builds.
const BUILD = (() => { try { return new URL(self.location.href).searchParams.get('v') || 'dev'; } catch { return 'dev'; } })();
const VERSION = `hl-${BUILD}`;
const SHELL_CACHE = `${VERSION}-shell`;
const STATIC_CACHE = 'hl-static-v1';
// V03: the shared asset cache keeps the newest entries only, so it does not grow with every deploy.
const MAX_STATIC_ENTRIES = 600;
async function trimStaticCache() {
  try {
    const cache = await caches.open(STATIC_CACHE);
    const keys = await cache.keys(); // oldest first (insertion order)
    const extra = keys.length - MAX_STATIC_ENTRIES;
    for (let i = 0; i < extra; i++) await cache.delete(keys[i]);
  } catch { /* storage unavailable: nothing to trim */ }
}
const SHELL = ['/manifest.json', '/favicon.ico', '/icon-192.png', '/icon-512.png', '/apple-icon.png'];
// Web Share Target (9 Dec 2026): must match lib/chat/share-target.ts. Kept outside VERSION so an
// update of this worker between a share and the chat opening does not lose it.
const SHARE_CACHE = 'hl-share';
const SHARE_KEY = '/__share/pending';
const SHARE_PATH = '/share-target';
const MAX_SHARED_FILES = 10;
const ICON = '/icon-192.png';
// Android draws only the shape of this one: white on nothing. The favicon has a background, and was a white square.
const BADGE = '/badge-96.png';

// V12: the notification words, in the language the page last said (English until then).
const I18N_CACHE = 'hl-i18n';
const I18N_KEY = '/__i18n/push';
const PUSH_TEXTS_EN = {
  newMessage: 'New message',
  hidden: 'You have a new encrypted message.',
  open: 'Open Ledger Chat to read it.',
};
async function saveTexts(texts) {
  try {
    const cache = await caches.open(I18N_CACHE);
    await cache.put(I18N_KEY, new Response(JSON.stringify(texts), { headers: { 'content-type': 'application/json' } }));
  } catch { /* storage unavailable: English stays */ }
}
async function pushTexts() {
  try {
    const cache = await caches.open(I18N_CACHE);
    const hit = await cache.match(I18N_KEY);
    const saved = hit ? await hit.json() : {};
    return {
      newMessage: saved.newMessage || PUSH_TEXTS_EN.newMessage,
      hidden: saved.hidden || PUSH_TEXTS_EN.hidden,
      open: saved.open || PUSH_TEXTS_EN.open,
    };
  } catch {
    return PUSH_TEXTS_EN;
  }
}

function isImmutableStaticAsset(pathname) {
  return (
    pathname.startsWith('/_next/static/') ||
    pathname.startsWith('/i18n/') ||
    pathname.startsWith('/fonts/') ||
    pathname.startsWith('/globe/') ||
    pathname.startsWith('/textures/') ||
    pathname.endsWith('.wasm')
  );
}

// WebAssembly.instantiateStreaming (and the engines' compiled-code cache) requires
// Content-Type: application/wasm; a cached copy without it would fall back to slow
// ArrayBuffer compilation in both V8 and JavaScriptCore.
function asWasm(pathname, res) {
  // An error answer is passed on as it is: labelling a 404 as WebAssembly only hid what went wrong.
  if (!res.ok || !pathname.endsWith('.wasm') || res.headers.get('content-type') === 'application/wasm') return res;
  const headers = new Headers(res.headers);
  headers.set('content-type', 'application/wasm');
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

self.addEventListener('install', (event) => {
  // Pre-cache lightweight static shell icons only (never hit SSR HTML on install across 3M users).
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) =>
      Promise.all(SHELL.map((url) => cache.add(new Request(url)).catch(() => {}))),
    ),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    // Navigation Preload: the page request starts while this worker boots (Chrome, Safari 15.4+).
    Promise.resolve(self.registration.navigationPreload && self.registration.navigationPreload.enable()).catch(() => {})
      // Whoever had the direct link kept (app/direct) has it in this build too, without having to open it again.
      .then(() => Promise.all([DIRECT, GUESS].map((page) => caches.match(page).then((had) => { if (had) void keepNearby(page); })))).catch(() => {}) // not waited for: pages wait for this worker
      .then(() => caches.keys())
      .then((keys) => Promise.all(keys.filter((k) => k !== SHELL_CACHE && k !== STATIC_CACHE && k !== SHARE_CACHE && k !== I18N_CACHE).map((k) => caches.delete(k))))
      .then(() => trimStaticCache())
      .then(() => self.clients.claim()),
  );
});

// Nearby messages (app/nearby, lib/nearby): the page of whoever has them on has to open with no network, also the first
// time after a deploy, which drops the pages kept before. The chat asks for it when it opens with internet: the page and
// the files it names, once for each build. The page itself needs nothing else (components/nearby/NearbyScreen.tsx).
// The same for the direct link and for Guess me (app/guess), for whoever has opened them.
const NEARBY = '/nearby', DIRECT = '/direct', GUESS = '/guess';
async function keepNearby(page) {
  try {
    const shell = await caches.open(SHELL_CACHE);
    if (await shell.match(page)) return;
    const res = await fetch(page, { cache: 'no-store', credentials: 'same-origin' });
    if (!res.ok || res.redirected || !res.headers.get('content-type')?.includes('text/html')) return;
    const html = await res.clone().text();
    const files = new Set((html.match(/\/_next\/static\/[\w\-./%~@()[\]]+\.(?:js|css|woff2)|\/i18n\/[\w\-.]+\.js/g) || []));
    const kept = await caches.open(STATIC_CACHE);
    // The page is kept last: half of it would open to nothing.
    await Promise.all([...files].map(async (f) => {
      if (await kept.match(f)) return;
      const got = await fetch(f, { credentials: 'same-origin' });
      if (!got.ok) throw new Error(f);
      await kept.put(f, got);
    }));
    await shell.put(page, res);
  } catch { /* the next time the chat opens */ }
}

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'NEARBY') {
    const page = event.data.page === GUESS ? GUESS : event.data.page === DIRECT ? DIRECT : NEARBY;
    if (event.waitUntil) event.waitUntil(keepNearby(page)); else void keepNearby(page);
    return;
  }
  if (event.data && event.data.type === 'I18N') {
    // V12: the page's own translations of the words above, kept for pushes that arrive while no
    // page is open. Only these three strings, each a short plain string.
    const pick = (v) => (typeof v === 'string' && v.length > 0 && v.length <= 200 ? v : undefined);
    const t = event.data.texts || {};
    const texts = { newMessage: pick(t.newMessage), hidden: pick(t.hidden), open: pick(t.open) };
    if (event.waitUntil) event.waitUntil(saveTexts(texts));
    else saveTexts(texts);
    return;
  }
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  } else if (event.data && event.data.type === 'CLEAR_ALL_CACHES') {
    caches.keys()
      .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
      .then(() => {
        if (event.ports && event.ports[0]) event.ports[0].postMessage({ cleared: true });
      })
      .catch(() => {
        if (event.ports && event.ports[0]) event.ports[0].postMessage({ cleared: false });
      });
  }
});

// ── Web Share Target ────────────────────────────────────────────────────────
// Another app shared a title, text or link (manifest share_target, POST multipart). They are read here
// and kept on this device until the person adds them to a message or discards them; the page opens
// /chat?shared=1. Nothing shared is sent to our server. Texts are cut to 8,000 characters. Photos, videos and
// other files (30 Dec 2026) are kept beside them, up to ten, each under its own key (lib/chat/share-target.ts).
async function receiveShare(req) {
  try {
    const form = await req.formData();
    const pick = (k) => { const v = form.get(k); return typeof v === 'string' ? v.slice(0, 8000) : ''; };
    const payload = { title: pick('title'), text: pick('text'), url: pick('url'), at: Date.now() };
    const cache = await caches.open(SHARE_CACHE);
    const sent = form.getAll('files').filter((f) => typeof f !== 'string' && f.size > 0);
    // The share before this one goes, with its files: there is one at a time.
    for (const k of cache.keys ? await cache.keys() : []) await cache.delete(k);
    payload.files = [];
    for (const f of sent.slice(0, MAX_SHARED_FILES)) {
      try {
        await cache.put(`${SHARE_KEY}/${payload.files.length}`, new Response(f, { headers: { 'content-type': f.type || 'application/octet-stream' } }));
        payload.files.push({ name: String(f.name || '').slice(0, 200), type: f.type || '', size: f.size });
      } catch { break; /* no room on the phone: those that fit */ }
    }
    payload.left = sent.length - payload.files.length;
    await cache.put(SHARE_KEY, new Response(JSON.stringify(payload), { headers: { 'content-type': 'application/json' } }));
  } catch {
    // Nothing kept: the chat opens without a shared text.
  }
  const chat = new URL('/chat?shared=1', self.location.origin);
  // The Android app says which edition it is in ?source= (lib/edition/play.ts): the chat has to hear it too.
  const source = new URL(req.url).searchParams.get('source') || '';
  if (/^twa[a-z0-9-]{0,24}$/.test(source)) chat.searchParams.set('source', source);
  return Response.redirect(chat.href, 303);
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method === 'POST') {
    const target = new URL(req.url);
    if (target.origin === self.location.origin && target.pathname === SHARE_PATH) event.respondWith(receiveShare(req));
    return;
  }
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;
  if (url.pathname.startsWith('/_next/webpack-hmr') || url.pathname.includes('hot-update')) return;

  // Hashed build chunks, fonts, globe data, and WASM prover bundles: cache-first.
  if (isImmutableStaticAsset(url.pathname)) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit && hit.ok) return asWasm(url.pathname, hit);
        if (hit) cache.delete(req).catch(() => {});
        // A phone waking up loses the first request: asked once more, or a piece of the app is missing and the
        // page cannot be drawn (24 Dec 2026, iPhone).
        let res;
        try { res = await fetch(req); } catch {
          await new Promise((r) => setTimeout(r, 400));
          res = await fetch(req.url, { cache: 'reload', credentials: 'same-origin' });
        }
        // A hashed asset never changes: an error answer (an edge or a deploy in progress) is asked
        // once more past the HTTP cache before the page sees it (3 Dec 2026, account creation on iPhone).
        if (!res.ok) { try { res = await fetch(req.url, { cache: 'reload', credentials: 'same-origin' }); } catch { /* keep the first answer */ } }
        // The texts of a language (lib/i18n/dictionary-file.ts): one version is enough, and one that a server gave under
        // another name (no-store) is not kept.
        if (url.pathname.startsWith('/i18n/')) {
          if (!res.ok || /no-store/.test(res.headers.get('cache-control') || '')) return res;
          event.waitUntil(cache.put(req, res.clone()).then(() => cache.keys()).then((all) => Promise.all(all
            .filter((k) => { const p = new URL(k.url).pathname; return p.startsWith('/i18n/') && p !== url.pathname; })
            .map((k) => cache.delete(k)))).catch(() => {}));
          return res;
        }
        if (res.ok) cache.put(req, res.clone()).catch(() => {});
        return asWasm(url.pathname, res);
      }),
    );
    return;
  }

  // Pages: always ask the network first (fresh CSP nonce HTML after deploy); offline fallback only.
  if (req.mode === 'navigate') {
    event.respondWith(
      Promise.resolve(event.preloadResponse)
        .then((pre) => pre || fetch(req, { cache: 'no-store' }))
        .then((res) => {
          if (res.ok && res.headers.get('content-type')?.includes('text/html')) {
            const copy = res.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put(req, copy).catch(() => {}));
          }
          return res;
        })
        // Without a network: this very page, or the same one opened another way (/chat from an alert, from the icon, from the app).
        .catch(async () => (await caches.match(req)) || (await caches.match(req, { ignoreSearch: true }))
          // The chat was not kept, and this phone writes by Bluetooth: that page, and not the front one.
          || (url.pathname.startsWith('/chat') && (await caches.match(NEARBY)) ? Response.redirect(NEARBY, 302) : null)
          || (await caches.match('/')) || Response.error()),
    );
  }
});

// ── Push notifications ──────────────────────────────────────────────────────
self.addEventListener('push', (event) => {
  // An empty one is a wake-up with nothing to read (relay/src/push.mjs). Chrome wants every push to be seen: with no alert of
  // ours it writes one of its own, about a site that changed in the background.
  let data = { hideContent: true };
  if (event.data) { try { data = event.data.json() || data; } catch { data = { body: event.data.text() }; } }

  // Privacy-first: a payload can ask for the content to stay hidden.
  // V12 (18 Dec 2026): the words the worker writes itself are in the person's language (sent by the
  // page, see the I18N message below); English only when no page has told it yet.
  event.waitUntil(
    pushTexts().then((tx) => {
      const title = data.hideContent ? tx.newMessage : data.title || 'Ledger Chat';
      const body = data.hideContent ? tx.hidden : data.body || tx.open;
      return self.registration.showNotification(title, {
        body,
        icon: ICON,
        badge: BADGE,
        vibrate: [200, 100, 200],
        data: { url: data.url || '/chat', peerAddress: data.peerAddress },
        tag: data.peerAddress || 'ledger-notification',
        renotify: true,
      });
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};

  // Design 291: the alert of a ringing call (lib/calls/call-notification.ts). «Decline» is passed to
  // the open pages, which decline that call if it still rings; nothing is brought to the front. A tap
  // on the alert brings Ledger Chat to the front with the call ringing. No new window: a call rings
  // only in the page that received it.
  if (data.kind === 'call') {
    const peer = typeof data.peer === 'string' ? data.peer : '';
    event.waitUntil(
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
        const mine = windows.filter((client) => client.url.startsWith(self.location.origin));
        if (event.action === 'decline') {
          mine.forEach((client) => client.postMessage({ type: 'CALL_ACTION', action: 'decline', peer }));
          return undefined;
        }
        const first = mine.find((client) => 'focus' in client);
        return first ? first.focus() : undefined;
      }),
    );
    return;
  }
  const page = new URL(data.url || '/chat', self.location.origin);
  // Alerts of this device only (lib/push/local-alert.ts): the chat goes after the #, which never reaches a server.
  if (typeof data.peerAddress === 'string' && data.peerAddress) page.hash = `chat=${data.peerAddress}`;
  const target = page.href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      const mine = windows.filter((client) => client.url.startsWith(self.location.origin) && 'focus' in client);
      // A page of its own (a ticket, the operator's panel, the status): the window that already shows it, or one for it. Until 2 Jan 2027
      // the tap only brought the chat to the front. Never over the chat, which may be in a call or have something half written.
      if (page.pathname !== '/chat') {
        const same = mine.find((c) => c.url === target);
        if (same) return same.focus();
        if (self.clients.openWindow) return self.clients.openWindow(target).catch(() => (mine[0] ? mine[0].focus() : undefined));
      }
      // The one with the chat, when there are several: only that one can open the conversation.
      const client = mine.find((c) => new URL(c.url).pathname === '/chat') || mine[0];
      if (client) {
        client.postMessage({ type: 'NAVIGATE_CHAT', peerAddress: data.peerAddress });
        return client.focus();
      }
      return self.clients.openWindow ? self.clients.openWindow(target) : undefined;
    }),
  );
});

// ── Background sync: ask an open tab to flush the offline outbox ─────────────
self.addEventListener('sync', (event) => {
  if (event.tag !== 'sync-messages') return;
  event.waitUntil(
    self.clients.matchAll({ type: 'window' }).then((clients) => {
      clients.forEach((client) => client.postMessage({ type: 'FLUSH_OUTBOX' }));
    }),
  );
});
