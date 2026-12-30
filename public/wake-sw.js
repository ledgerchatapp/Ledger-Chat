// public/wake-sw.js — the worker that a message or a call wakes when Ledger Chat is closed (docs/protocol/WAKE_SPEC.md).
//
// It lives under /wake/, where there is no page, so it touches nothing of the site: only alerts. The relay that wakes it does
// not know who wrote, to whom or what: it gives back the hash of a random token, and only this device can tell which chat that
// is of, from the book the app left here (lib/push/wake/book.ts). Without the book it says «New message», «Incoming call».
// With the app open or on its way, the app draws a better one (lib/push/local-alert.ts), here too, and this one gives way.

const ICON = '/icon-192.png';
const BADGE = '/badge-96.png';
const MESSAGE = 'ledger-wake', CALL = 'ledger-wake-call', GROUP_CALL = 'ledger-wake-group', TEST = 'ledger-wake-test', GLIMPSE = 'ledger-wake-glimpse';
/** How long somebody calls (OFFER_FRESH_MS, lib/calls/pending-offer.ts). Their app says when it ends; this is for when it cannot. */
const RINGS_MS = 60_000;
/** It rings again this often, until somebody picks up. */
const AGAIN_MS = 8_000;
// The page that is alive in the background hears of the message by itself: it is given this long.
const GIVES_WAY_MS = 2_500;
// Chrome lets a push go unseen when the app is on the screen. Safari takes the subscription away for it.
const ALWAYS_SEEN = /AppleWebKit/.test(self.navigator?.userAgent || '') && !/Chrom/.test(self.navigator?.userAgent || '');
const OWN = 'hl-wake', BOOK = '/__wake/book', DIARY = '/__wake/diary', CALLS = '/__wake/calls', ANSWER = '/__wake/answer';
const NO_CALL = 'AAAAAAAAAAA';

self.addEventListener('install', () => self.skipWaiting());

const pause = (ms) => new Promise((r) => setTimeout(r, ms));
/** Nothing here waits for a storage that does not answer: the alert comes first. */
const soon = (p, otherwise) => Promise.race([Promise.resolve(p).catch(() => otherwise), pause(1_000).then(() => otherwise)]);
async function get(cache, key) { const r = await (await caches.open(cache)).match(key); return r ? r.json() : null; }
async function put(key, v) { await (await caches.open(OWN)).put(key, new Response(JSON.stringify(v), { headers: { 'content-type': 'application/json' } })); }

const WORDS = {
  newMessage: 'New message', open: 'Open Ledger Chat to read it.', wrote: 'Wrote to you', inGroup: 'New message in the group',
  call: 'Incoming call', answer: 'Open Ledger Chat to answer.', yes: 'Answer', no: 'Decline', missed: 'Missed call',
  taken: 'Attended on another device', declined: 'Call declined', inCall: 'Call in progress',
  groupCall: 'Group call', join: 'Tap to join.', test: 'Alerts reach this device', tested: 'This is the test you asked for.',
};
/** In the language of the person: the page leaves them here (lib/push/wake/words.ts). */
async function words() {
  const said = await soon(get('hl-i18n', '/__i18n/wake'), null) || {};
  return Object.fromEntries(Object.entries(WORDS).map(([k, v]) => [k, typeof said[k] === 'string' && said[k] && said[k].length <= 200 ? said[k] : v]));
}
/** The chat of a push, or nothing: an address or the id of a group, and what the person lets an alert call it. */
async function chatOf(waker) {
  const book = await soon(get(OWN, BOOK), null), c = book && book.chats && Object.hasOwn(book.chats, waker) ? book.chats[waker] : null;
  return c && typeof c.c === 'string' && /^(?:0x[0-9a-f]{40}|[0-9a-f]{32})$/i.test(c.c) ? { chat: c.c.toLowerCase(), name: typeof c.n === 'string' ? c.n.slice(0, 80) : '', group: !!c.g, at: typeof c.p === 'string' ? c.p : '', book } : null;
}
/** What was heard and shown, for «Try the alerts» in Settings. Never whose. */
async function write(k, seen) {
  try { const d = await get(OWN, DIARY); await put(DIARY, [...(Array.isArray(d) ? d : []).slice(-49), { k, at: Date.now(), seen }]); } catch { /* storage closed */ }
}

const windows = () => self.clients.matchAll({ type: 'window', includeUncontrolled: true });
const show = (title, o) => self.registration.showNotification(title, { icon: ICON, badge: BADGE, ...o });
/** An alert that the app itself has just drawn for this, and not one of ours. */
async function drawn(call, since) {
  return (await self.registration.getNotifications()).some((n) => !(n.data && n.data.w) && (call ? n.tag === 'ledger-call' : (n.tag || '').startsWith('ledger-msg:')) && Number(n.data && n.data.at) >= since - 15_000);
}
/** The app has it in front, and Safari counts a push that leaves nothing: a line without sound, gone in a second. */
async function glimpse(title) {
  if (!ALWAYS_SEEN) return;
  await show(title, { body: '', tag: GLIMPSE, silent: true, data: { at: Date.now(), w: 1 } });
  await pause(1_000);
  for (const n of await self.registration.getNotifications({ tag: GLIMPSE })) n.close();
}
const inFront = async () => (await windows()).some((w) => w.visibilityState === 'visible');
/** Whether the app deals with this one: on the screen, or alive behind and quick enough to say it better. */
async function theApp(call, now) {
  if (await inFront()) { const say = await words(); await glimpse(call ? say.call : say.newMessage); return true; }
  const open = await windows();
  if (open.length) for (let waited = 0; waited < GIVES_WAY_MS; waited += 250) { if (await drawn(call, now)) return true; await pause(250); }
  return false;
}
/** What happened to a call here: answered, declined, over. */
async function calls(n, how) {
  const all = await soon(get(OWN, CALLS), null) || {};
  if (!how) return n !== NO_CALL && Object.hasOwn(all, n) ? all[n].how : undefined;
  if (n === NO_CALL) return how;
  const now = Date.now();
  await soon(put(CALLS, { ...Object.fromEntries(Object.entries(all).filter(([, v]) => v && now - v.at < 600_000)), [n]: { how, at: now } }), null);
  return how;
}

async function message(p) {
  const now = Date.now();
  if (await theApp(false, now)) return false;
  const [say, who] = await Promise.all([words(), chatOf(p.w)]), data = { url: '/chat', at: now, w: 1, ...(who ? { peerAddress: who.chat } : {}) };
  // The alert of a chat has the tag the app gives it: reading the chat takes it away, and the next one of it takes its place.
  await show(who && who.name ? who.name : say.newMessage, { body: who && who.name ? (who.group ? say.inGroup : say.wrote) : say.open, tag: who ? `ledger-msg:${who.chat}` : MESSAGE, data, renotify: true, vibrate: [200, 100, 200] });
  return true;
}

const missed = (say, who, data, quiet) => show(who && who.name ? who.name : say.missed, { body: who && who.name ? say.missed : '', tag: CALL, data: { ...data, ringing: false }, ...(quiet ? { silent: true } : { renotify: true }) });

async function call(p) {
  const now = Date.now();
  if (await theApp(true, now)) return false;
  const [say, who, was] = await Promise.all([words(), chatOf(p.w), calls(p.n)]);
  const data = { url: '/chat', at: now, w: 1, kind: 'wake-call', n: p.n, ...(who ? { peerAddress: who.chat, peer: who.chat, p: who.at, s: who.book.s, i: who.book.i } : {}) };
  // Its end came first: the push services do not keep the order.
  if (was) return ended({ ...p, k: was === 'over' ? 'o' : 't' }, true);
  const ring = () => show(who && who.name ? who.name : say.call, {
    body: who && who.name ? say.call : say.answer, tag: CALL, data: { ...data, ringing: true }, renotify: true, requireInteraction: true, vibrate: [500, 300, 500, 300, 500, 300, 500],
    actions: [{ action: 'answer', title: say.yes }, { action: 'decline', title: say.no }],
  });
  const mine = async () => (await self.registration.getNotifications({ tag: CALL })).find((n) => n.data && n.data.at === now && n.data.ringing);
  await ring();
  for (;;) {
    const left = now + RINGS_MS - Date.now();
    await pause(Math.max(0, Math.min(AGAIN_MS, left)));
    const still = await mine();
    if (!still) return true; // opened, taken away, or its end has come
    if (await drawn(true, now)) { still.close(); return true; }
    if (left <= AGAIN_MS) break;
    if (ALWAYS_SEEN) still.close(); // there a second one with the same tag may not sound
    await ring();
  }
  await missed(say, who, data, true);
  return true;
}

/** Nobody picked up («o»), or another device of this person did («t»). */
async function ended(p, told = false) {
  const [how, say, who] = await Promise.all([calls(p.n), words(), chatOf(p.w)]);
  if (!how) void calls(p.n, p.k === 't' ? 'taken' : 'over');
  const note = (await self.registration.getNotifications({ tag: CALL })).find((n) => n.data && n.data.n === p.n);
  if (await inFront()) { note?.close(); await glimpse(p.k === 'o' ? say.missed : say.taken); return false; }
  const data = { url: '/chat', at: Date.now(), w: 1, kind: 'wake-call', n: p.n, ...(who ? { peerAddress: who.chat } : {}) };
  if (p.k === 'o' && how !== 'answered' && how !== 'declined') { await missed(say, who, data, told || !!note); return true; }
  // Every push has to leave something to be seen, or the browser takes the right away: one line, in silence.
  const line = how === 'answered' ? say.inCall : how === 'declined' ? say.declined : say.taken;
  await show(who && who.name ? who.name : line, { body: who && who.name ? line : '', tag: CALL, silent: true, data: { ...data, ringing: false } });
  return true;
}

async function groupCall(p) {
  const [say, who] = await Promise.all([words(), chatOf(p.w)]);
  if (await inFront()) { await glimpse(say.groupCall); return false; }
  await show(who && who.name ? who.name : say.groupCall, { body: who && who.name ? `${say.groupCall}. ${say.join}` : say.join, tag: GROUP_CALL, renotify: true, vibrate: [500, 300, 500], data: { url: '/chat', at: Date.now(), w: 1, ...(who ? { peerAddress: who.chat } : {}) } });
  return true;
}
async function test() {
  const say = await words();
  await show(say.test, { body: say.tested, tag: TEST, renotify: true, vibrate: [200, 100, 200], data: { url: '/chat', at: Date.now(), w: 1 } });
  return true;
}

const WHAT = { m: message, c: call, o: ended, t: ended, g: groupCall, x: test };
self.addEventListener('push', (event) => {
  let p = {};
  try { p = (event.data && event.data.json()) || {}; } catch { /* not one of ours: something has to be seen all the same */ }
  const k = Object.hasOwn(WHAT, p.k) ? p.k : 'm', at = { k, w: typeof p.w === 'string' ? p.w : '', n: typeof p.n === 'string' ? p.n : NO_CALL };
  event.waitUntil((async () => {
    const heard = k === 'x' ? null : write(k, true); // the ring lasts a minute: it is written when it starts
    let seen = true;
    try { seen = await WHAT[k](at); } catch { await show(WORDS[k === 'c' ? 'call' : 'newMessage'], { body: '', tag: k === 'c' ? CALL : MESSAGE, renotify: true, data: { url: '/chat', at: Date.now(), w: 1 } }); }
    await soon(k === 'x' ? write(k, seen) : heard, null);
  })());
});

/** What a data connection says to be one: the app that hears it reads who and why, and opens nothing. */
const SDP = 'v=0\r\no=- 1 2 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\na=group:BUNDLE 0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\nc=IN IP4 0.0.0.0\r\na=ice-ufrag:none\r\na=ice-pwd:nonenonenonenonenonenone\r\na=fingerprint:sha-256 00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00\r\na=setup:actpass\r\na=mid:0\r\na=sctp-port:5000\r\n';
/** Says no to whoever calls without opening the app, as the app does it (sendDirectHangup): through the server that set the call up. */
function sayNo(d) {
  if (!d.s || !d.i || !d.p || !/^(?:wss:\/\/|ws:\/\/localhost[:/])/.test(d.s)) return Promise.resolve(false);
  return new Promise((done) => {
    const id = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');
    let ws; const end = (ok) => { try { ws.close(); } catch { /* closed */ } done(ok); };
    try { ws = new WebSocket(`${d.s}&id=${encodeURIComponent(d.i)}&token=${id()}&version=1.5.5`); } catch { done(false); return; }
    const t = setTimeout(() => end(false), 8_000);
    ws.onerror = () => { clearTimeout(t); end(false); };
    ws.onmessage = (e) => {
      let type = ''; try { type = JSON.parse(e.data).type; } catch { return; }
      if (type === 'OPEN') {
        ws.send(JSON.stringify({ type: 'OFFER', dst: d.p, payload: { type: 'data', connectionId: `dc_${id()}`, label: `dc_${id()}`, reliable: false, serialization: 'binary', metadata: { kind: 'decline' }, sdp: { type: 'offer', sdp: SDP } } }));
        clearTimeout(t); setTimeout(() => end(true), 1_500);
      } else if (type === 'ID-TAKEN' || type === 'ERROR') { clearTimeout(t); end(false); }
    };
  });
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {}, rang = data.kind === 'wake-call';
  event.waitUntil((async () => {
    const mine = (await windows()).filter((w) => w.url.startsWith(self.location.origin) && 'focus' in w);
    // «Decline»: on the alert of a call that the app drew (lib/calls/call-notification.ts), its page declines it; on ours, with no page, this does.
    if ((data.kind === 'call' || rang) && event.action === 'decline') {
      mine.forEach((w) => w.postMessage({ type: 'CALL_ACTION', action: 'decline', peer: typeof data.peer === 'string' ? data.peer : '' }));
      if (rang) { await calls(data.n, 'declined'); await sayNo(data); }
      return undefined;
    }
    // «Answer»: the app answers by itself when that call rings in it, if it may already use the microphone (LedgerChatV2).
    if (rang && event.action === 'answer') await soon(put(ANSWER, { n: data.n, at: Date.now() }), null);
    const page = mine.find((w) => new URL(w.url).pathname === '/chat') || mine[0];
    if (page) {
      if (rang && event.action === 'answer') page.postMessage({ type: 'CALL_ACTION', action: 'answer', peer: typeof data.peer === 'string' ? data.peer : '' });
      if (data.kind !== 'call' && data.peerAddress) page.postMessage({ type: 'NAVIGATE_CHAT', peerAddress: data.peerAddress });
      return page.focus();
    }
    const to = new URL('/chat', self.location.origin);
    if (typeof data.peerAddress === 'string' && data.peerAddress) to.hash = `chat=${data.peerAddress}`; // what follows the # never reaches a server
    return self.clients.openWindow ? self.clients.openWindow(to.href) : undefined;
  })());
});
