// scripts/ui/wake-alerts.mjs: the alerts with Ledger Chat closed, in a real Chrome, with the real worker, the real relay and a
// real PeerJS on the other side. 30 Dec 2026.
//
//   PLAYWRIGHT_CORE=/path/to/playwright-core/index.js CHROMIUM=/path/to/chrome node scripts/ui/wake-alerts.mjs
//
// Only the push service is a stand-in: it opens what the relay sends, as a browser would (RFC 8291), and hands it to Chrome with
// the order Chrome has for tests. Google and Apple are not in it: that is docs/runbooks/avisos-app-cerrada.md, with two phones.
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { createDecipheriv, createECDH, hkdfSync, randomBytes, createHash } from 'node:crypto';
import { createRelay } from '../../relay/src/server.mjs';
import { readConfig } from '../../relay/src/config.mjs';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const pw = (await import(process.env.PLAYWRIGHT_CORE || 'playwright-core')).default;
let bad = 0; const say = (ok, words) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${words}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 8_000) => { const end = Date.now() + ms; for (;;) { const v = await f(); if (v || Date.now() > end) return v; await sleep(100); } };

/* The site: a page, the worker and PeerJS. */
const files = { '/wake-sw.js': ['public/wake-sw.js', 'text/javascript'], '/peerjs.js': ['node_modules/peerjs/dist/peerjs.min.js', 'text/javascript'], '/icon-192.png': ['public/icon-192.png', 'image/png'], '/badge-96.png': ['public/badge-96.png', 'image/png'] };
const site = http.createServer((q, r) => { const f = files[new URL(q.url, 'http://x').pathname]; r.writeHead(200, { 'content-type': f ? f[1] : 'text/html' }); r.end(f ? readFileSync(f[0]) : '<!doctype html><title>Ledger Chat</title><script src="/peerjs.js"></script>'); });
await new Promise((r) => site.listen(0, r)); const SITE = `http://localhost:${site.address().port}`;

/* The phone's keys, and the push service. */
const ecdh = createECDH('prime256v1'), pub = ecdh.generateKeys(), auth = randomBytes(16);
const open = (b) => {
  const h = (ikm, salt, info, n) => Buffer.from(hkdfSync('sha256', ikm, salt, info, n)), salt = b.subarray(0, 16), theirs = b.subarray(21, 21 + b[20]), sealed = b.subarray(21 + b[20]);
  const ikm = h(ecdh.computeSecret(theirs), auth, Buffer.concat([Buffer.from('WebPush: info\0'), pub, theirs]), 32), d = createDecipheriv('aes-128-gcm', h(ikm, salt, 'Content-Encoding: aes128gcm\0', 16), h(ikm, salt, 'Content-Encoding: nonce\0', 12));
  d.setAuthTag(sealed.subarray(-16)); return Buffer.concat([d.update(sealed.subarray(0, -16)), d.final()]).subarray(0, -1).toString();
};
let deliver = async () => {}; const heard = [];
const relay = createRelay(readConfig({ PORT: '0', RELAY_ALLOWED_ORIGINS: SITE, RELAY_PUSH: '1', RELAY_PUSH_DIR: mkdtempSync(path.join(tmpdir(), 'wake-')) }), { fetchImpl: async (_u, init) => { const t = open(init.body); heard.push(t); await deliver(t); return { status: 201 }; } });
await relay.attachSignalling(); await new Promise((r) => relay.server.listen(0, r)); const RELAY = `http://localhost:${relay.server.address().port}`;

const browser = await pw.chromium.launch({ executablePath: process.env.CHROMIUM || undefined, headless: true, args: ['--no-sandbox'] });
const context = await browser.newContext({ permissions: ['notifications'] });
const page = await context.newPage(); await page.goto(`${SITE}/chat`);

/* What the app leaves on this device (lib/push/wake/book.ts). */
const ANA = `0x${'a'.repeat(40)}`, token = randomBytes(16).toString('base64url'), waker = createHash('sha256').update(token).digest().subarray(0, 16).toString('base64url');
const HER = 'ledgeraaaaaaaaaa', ME = 'ledgerbbbbbbbbbb', call = (n) => `callnumber${n}`;
await page.evaluate(async ({ waker, ANA, HER, ME, ws }) => {
  const reg = await navigator.serviceWorker.register('/wake-sw.js', { scope: '/wake/' });
  await new Promise((r) => { const w = reg.active ?? reg.installing ?? reg.waiting; if (reg.active) r(); w.addEventListener('statechange', () => reg.active && r()); });
  await (await caches.open('hl-wake')).put('/__wake/book', new Response(JSON.stringify({ chats: { [waker]: { c: ANA, n: 'Ana', p: HER } }, s: ws, i: ME })));
  await (await caches.open('hl-i18n')).put('/__i18n/wake', new Response(JSON.stringify({ call: 'Llamada entrante', missed: 'Llamada perdida', wrote: 'Te ha escrito', yes: 'Responder', no: 'Rechazar' })));
}, { waker, ANA, HER, ME, ws: `${RELAY.replace('http', 'ws')}/peerjs/peerjs?key=peerjs` });
const cdp = await context.newCDPSession(page); let registrationId = '';
cdp.on('ServiceWorker.workerRegistrationUpdated', (e) => { for (const r of e.registrations) if (r.scopeURL.endsWith('/wake/')) registrationId = r.registrationId; });
await cdp.send('ServiceWorker.enable'); await until(() => registrationId);
deliver = (data) => cdp.send('ServiceWorker.deliverPushMessage', { origin: SITE, registrationId, data });
const post = (p, body, method = 'POST') => fetch(`${RELAY}/v0/push/${p}`, { method, body: JSON.stringify(body) });
const secret = randomBytes(32).toString('base64url');
say((await post('device', { v: 2, secret, endpoint: 'https://fcm.googleapis.com/fcm/send/x', p256dh: pub.toString('base64url'), auth: auth.toString('base64url'), wakers: [[waker, 0]] }, 'PUT')).status === 201, 'the relay knows the phone');

/* The app is closed: what is left is a page of nothing, in another place, to look at the alerts from. */
await page.goto('about:blank'); const eye = await context.newPage(); await eye.goto(`${SITE}/wake/look`);
await page.close();
const seen = async () => (await context.serviceWorkers()).length && eye.evaluate(async () => (await (await navigator.serviceWorker.getRegistration('/wake/')).getNotifications()).map((n) => ({ title: n.title, body: n.body, tag: n.tag, silent: n.silent, stays: n.requireInteraction, actions: (n.actions || []).map((a) => a.title), data: n.data })));
const cdp2 = await context.newCDPSession(eye); await cdp2.send('ServiceWorker.enable'); deliver = (data) => cdp2.send('ServiceWorker.deliverPushMessage', { origin: SITE, registrationId, data });
// A page on the screen would answer for the app: this one says that it is not.
const hide = `Object.defineProperty(self.clients, 'matchAll', { configurable: true, value: async () => [] })`;
const worker = async () => until(async () => { const w = context.serviceWorkers().find((x) => x.url().endsWith('/wake-sw.js')); if (w) { await w.evaluate(hide).catch(() => null); return w; } return null; });
await deliver('{"k":"x"}'); await worker();

let n = await until(async () => (await seen()).find((x) => x.tag === 'ledger-wake-test')); say(!!n, 'the test of Settings is seen');
await post('wake', { tokens: [token], kind: 'message' });
n = await until(async () => (await seen()).find((x) => x.tag === `ledger-msg:${ANA}`)); say(n?.title === 'Ana' && n.body === 'Te ha escrito', `a message: «${n?.title}», «${n?.body}»`);

await worker(); const t0 = Date.now(); await post('wake', { tokens: [token], kind: 'call', call: `${call(1)}`.padEnd(11, '1') });
n = await until(async () => (await seen()).find((x) => x.tag === 'ledger-wake-call')); say(n?.title === 'Ana' && n.body === 'Llamada entrante' && n.stays && n.actions.join() === 'Responder,Rechazar', `a call: «${n?.title}», «${n?.body}», ${n?.actions}`);
const w = await worker(); await w.evaluate(() => { self.__rang = 0; const show = self.registration.showNotification.bind(self.registration); self.registration.showNotification = (t, o) => { if (o.tag === 'ledger-wake-call' && o.data.ringing) self.__rang++; return show(t, o); }; });
await sleep(34_000); // past the half minute at which Chrome puts an idle worker to sleep
say((await seen()).filter((x) => x.tag === 'ledger-wake-call').length === 1 && (await (await worker()).evaluate(() => self.__rang)) >= 3, `it goes on ringing after ${Math.round((Date.now() - t0) / 1000)} s, in one alert (rang again ${await w.evaluate(() => self.__rang)} times)`);
const hung = Date.now(); await post('wake', { tokens: [token], kind: 'over', call: `${call(1)}`.padEnd(11, '1') });
n = await until(async () => (await seen()).find((x) => x.tag === 'ledger-wake-call' && !x.data.ringing)); say(n?.body === 'Llamada perdida' && n.silent === true, `they hang up: «${n?.body}», in silence, ${Date.now() - hung} ms later`);
await sleep(9_000); say((await seen()).filter((x) => x.data.ringing).length === 0, 'and it does not ring again');

/* «Decline» with the app closed: whoever calls has the app open, with PeerJS. */
const other = await browser.newContext(), hers = await other.newPage(); await hers.goto(`${SITE}/chat`);
await hers.evaluate(({ HER, port }) => new Promise((ok, no) => { window.got = []; window.errs = []; const p = window.peer = new Peer(HER, { host: 'localhost', port, path: '/peerjs/', key: 'peerjs', secure: false }); p.on('open', ok); p.on('error', (e) => { window.errs.push(String(e.type)); no(e); }); p.on('connection', (dc) => { window.got.push({ from: dc.peer, kind: dc.metadata?.kind }); try { dc.close(); } catch {} }); }), { HER, port: relay.server.address().port });
await worker(); await post('wake', { tokens: [token], kind: 'call', call: `${call(2)}`.padEnd(11, '2') });
n = await until(async () => (await seen()).find((x) => x.tag === 'ledger-wake-call' && x.data.ringing));
const no = Date.now(); const said = await (await worker()).evaluate((d) => sayNo(d), n.data); // the tap itself is the system's: what it runs is this
const got = await until(() => hers.evaluate(() => window.got[0])); say(said && got?.kind === 'decline' && got.from === ME, `«Decline» reaches whoever calls, from ${got?.from}, in ${Date.now() - no} ms, and no page was opened`);
await sleep(1_500); say((await hers.evaluate(() => window.errs)).length === 0 && !(await hers.evaluate(() => window.peer.destroyed || window.peer.disconnected)), 'and their connection to the server is still good');
say(new Set(heard.filter((t) => t.includes('"w"')).map((t) => t.length)).size === 1 && !heard.join().includes('Ana') && !heard.join().includes('0x'), 'everything the relay sent weighs the same, and names nobody');

await browser.close(); await relay.close(); site.close();
console.log(bad ? `${bad} wrong` : 'all well'); process.exit(bad ? 1 : 0);
