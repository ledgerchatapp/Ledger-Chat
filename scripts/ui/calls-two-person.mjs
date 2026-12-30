// scripts/ui/calls-two-person.mjs: two people call each other in the real chat, and every word the call
// screen shows on both sides is written down with its time.
//   npm install --no-save playwright; sudo apt-get install -y --no-install-recommends coturn
//   NEXT_PUBLIC_E2E_HARNESS=1 npx next dev -p 3100
//   node scripts/ui/calls-two-person.mjs http://localhost:3100 <outDir>
//   DELAY=150 KINDS=audio ONLY=hang-up,tap node scripts/ui/calls-two-person.mjs ...
//   MEASURE=P5,P6 TIMES=10 ...   what they hear on those roads; WHAT=return: how long until they hear again
//   LOG=1 ...                    everything the two pages write, in <outDir>/console.txt
//   STORM=40 SEED=1 ...          forty stories that nobody wrote (scripts/ui/call-storm.mjs)
//   ONLY=closed-phone ...        what a phone with Ledger Chat closed is told of a call. It needs the server started with
//                                NEXT_PUBLIC_WAKE_RELAY=https://wake.test, which this bench plays (nothing goes out)
//
// Real: components/terminal/LedgerChatV2.tsx, PeerJS, WebRTC, the relay (TURN on this machine; calls stay
// relay-only) and our own signalling hub (relay/src/signalling.mjs) behind the socket PeerJS opens. DELAY
// is the time in ms for each hop to that hub.
// Played: the session, and the messaging client, which delivers nothing. So every case also proves that
// the two screens agree without waiting for a message, which is what a weak network looks like.
// Not covered: Safari, a real phone, a real network, the sound itself.
//
// Development server only: the messaging client is put in place in the module as `next dev` serves it.
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PeerHub } from '../../relay/src/signalling.mjs';
import { PROFILES, slowLink } from './slow-link.mjs';
import { measureCall, measureReturn, save, summary } from './call-measures.mjs';
import { keep, storm } from './call-storm.mjs';

const base = process.argv[2] || 'http://localhost:3100';
/** ANA=<url> or BRUNO=<url>: that person uses the app served there, for example an older version. */
const home = { ana: process.env.ANA || base, bruno: process.env.BRUNO || base };
const out = process.argv[3] || 'calls-two-person';
const DELAY = Number(process.env.DELAY || 40);
const kinds = (process.env.KINDS || 'video,audio').split(',');
const only = (process.env.ONLY || '').split(',').filter(Boolean);
/** VOICE=/path/speech.wav: what both say (without it, a beep each second). */
/** TIMES=10 plays each situation ten times. CPU=6 makes both people's processor six times slower, like a modest phone. APART=80: ms between the taps of two people who do the same at once. */
const TIMES = Number(process.env.TIMES || 1); const CPU = Number(process.env.CPU || 1); const APART = Number(process.env.APART || 0);
fs.mkdirSync(out, { recursive: true });

// ── The relay ────────────────────────────────────────────────────────────────
// coturn, the same kind of server the calls use. (node-turn 0.0.6 does not read channel data: every call
// through it dropped at 40 s, with or without Ledger Chat.)
const ip = Object.values(os.networkInterfaces()).flat().find((i) => i && i.family === 'IPv4' && !i.internal)?.address || '127.0.0.1';
const TURN_PORT = Number(process.env.TURN_PORT || 3489); // two benches at once: 3489 and 3589
const startRelay = () => {
  const p = spawn('turnserver', ['-n', `--listening-port=${TURN_PORT}`, `--listening-ip=${ip}`, `--relay-ip=${ip}`, '--user=u:p', '--realm=ledger', '--lt-cred-mech', '--no-tls', '--no-dtls', '--no-cli',
    '--allow-loopback-peers', '--log-file=stdout', '--simple-log', `--pidfile=${path.join(os.tmpdir(), `calls-turn-${TURN_PORT}.pid`)}`, `--userdb=${path.join(os.tmpdir(), `calls-turn-${TURN_PORT}.db`)}`, `--min-port=${TURN_PORT === 3489 ? 49152 : 57000}`, `--max-port=${TURN_PORT === 3489 ? 56999 : 65535}`], { stdio: 'ignore' });
  p.on('error', (e) => { console.error('The relay did not start. Install coturn.', String(e)); process.exit(1); });
  return p;
};
let turn = startRelay();
process.on('exit', () => turn.kill());
/** Every path through the relay is gone for good, as when a phone changes network; a new one can be made. */
const losePath = async () => { const gone = new Promise((r) => turn.once('exit', r)); turn.kill('SIGKILL'); await gone; turn = startRelay(); };

/** Each person reaches the relay by their own road, free until a case slows it down. */
const road = { ana: await slowLink({ host: ip, port: TURN_PORT + 2, to: TURN_PORT }), bruno: await slowLink({ host: ip, port: TURN_PORT + 3, to: TURN_PORT }) };
const roadPort = { ana: TURN_PORT + 2, bruno: TURN_PORT + 3 };

// ── Two people ───────────────────────────────────────────────────────────────
const sockets = {}; const lines = {}; const names = {}; let server = null;
/** Every message sent with `mail` on. */
const posts = [];
const PEOPLE = { ana: '0x' + 'a1'.repeat(20), bruno: '0x' + 'b2'.repeat(20) };
const other = (n) => (n === 'ana' ? 'bruno' : 'ana');
/** How long the server takes to say whether the other person can be called (/api/calls/preflight). */
let preflightMs = 0;
/** The signalling server lets nobody in while this is shut. */
const gate = { shut: false };
/** While on, whoever arrives at the server is let in and never told. */
const mute = { on: false };
/** The socket to the signalling server stays open and carries nothing, until the page opens another. */
const deaf = new Set();
const later = (f) => (DELAY ? setTimeout(f, DELAY) : f());

/** Runs in the page before the app: signed in, PIN passed, and a messaging client that never delivers (unless `mail`). */
function person({ address, friend, mail }) {
  try {
    localStorage.setItem('system_session_v2', JSON.stringify({ wallet: address, exp: Date.now() + 9e9 }));
    sessionStorage.setItem('system_wallet_addr', address);
    sessionStorage.setItem('portfolio_unlocked', 'true');
    const ts = Date.now(); const token = 'two-person'; const text = `${token}:${ts}:ledger_enclave`;
    let h = 0; for (let i = 0; i < text.length; i++) h = ((h << 5) - h + text.charCodeAt(i)) | 0;
    for (const st of [localStorage, sessionStorage]) {
      st.setItem('__enclave_clearance_v2__', 'granted'); st.setItem('ledger_enclave_clearance', token);
      st.setItem('ledger_enclave_ts', String(ts)); st.setItem('__enclave_fp__', Math.abs(h).toString(36));
      st.setItem('ledger_pin_configured', 'true');
    }
    localStorage.setItem('ledger_onboarded_' + address, 'true');
    localStorage.setItem('ledger_onboarded_global', 'true');
  } catch { /* storage of about:blank */ }
  // What the page opens, to look at and to break: connections, and the tracks of the microphone and camera.
  window.__pcs = []; window.__tracks = [];
  const RealPc = window.RTCPeerConnection;
  // What each connection agrees on, for a story that fails (`record`).
  const parts = (d) => (d?.sdp ?? '').split(/^m=/m).slice(1).map((m) => [/^\w+/.exec(m)[0], /^a=(sendrecv|sendonly|recvonly|inactive)/m.exec(m)?.[1], /^a=ptime:\d+/m.exec(m)?.[0], `ssrc ${/^a=ssrc:(\d+)/m.exec(m)?.[1] ?? 'none'}`, /^a=setup:\w+/m.exec(m)?.[0], /^a=rid|^a=simulcast/m.test(m) ? 'layers' : ''].filter(Boolean).join(' ')).join(', ');
  const wrote = (pc, what, d) => (window.__flow ||= []).push([Date.now(), `#${window.__pcs.indexOf(pc)} ${pc.signalingState}: ${what} ${d?.type ?? 'by itself'} (${parts(d)})`]);
  window.RTCPeerConnection = class extends RealPc {
    constructor(...a) { super(...a); window.__pcs.push(this); wrote(this, 'made', null); }
    setLocalDescription(d) { wrote(this, 'local', d); return super.setLocalDescription(d); }
    setRemoteDescription(d) { wrote(this, 'remote', d); return super.setRemoteDescription(d); }
    close() { wrote(this, 'closed', null); return super.close(); }
  };
  if (navigator.mediaDevices) {
    const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (c) => { const st = await real(c); window.__tracks.push(...st.getTracks()); return st; };
  }
  const never = () => new Promise(() => {});
  const stream = { [Symbol.asyncIterator]: () => ({ next: never, return: async () => ({ done: true }) }), return: async () => {}, end: async () => {} };
  // With `mail`, what one person sends reaches the other (and their own stream) through the bench.
  const inboxOf = (a) => 'inbox' + a.slice(2, 10); const waiting = []; let wake = () => {};
  window.__deliver = (m) => { waiting.push(m); wake(); };
  const live = { [Symbol.asyncIterator]: () => ({ next: async () => { while (!waiting.length) await new Promise((r) => { wake = r; }); return { value: waiting.shift(), done: false }; }, return: async () => ({ done: true }) }), return: async () => {}, end: async () => {} };
  const kept = [];
  const dm = {
    id: 'd'.repeat(32), conversationType: 'dm', metadata: { conversationType: 'dm', creatorInboxId: inboxOf(address) }, createdAtNs: 1n,
    peerInboxId: async () => inboxOf(friend), consentState: async () => 1, updateConsentState: async () => {}, sync: async () => {}, isActive: async () => true,
    members: async () => [address, friend].map((a) => ({ inboxId: inboxOf(a), installationIds: ['one'], accountIdentifiers: [{ identifier: a, identifierKind: 'Ethereum' }], permissionLevel: 0, consentState: 1 })),
    messages: async () => [...kept], lastMessage: async () => kept.at(-1),
    sendOptimistic: async (t) => { const m = { id: [...crypto.getRandomValues(new Uint8Array(32))].map((x) => x.toString(16).padStart(2, '0')).join(''), content: t, senderInboxId: inboxOf(address), conversationId: 'd'.repeat(32), sentAtMs: Date.now() }; window.__post(m); return m.id; },
    publishMessages: async () => {}, send: async (t) => dm.sendOptimistic(t), sendText: async (t) => dm.sendOptimistic(t),
  };
  window.__arrive = (m) => { const full = { ...m, sentAtNs: BigInt(m.sentAtMs) * 1000000n, contentType: { authorityId: 'xmtp.org', typeId: 'text', versionMajor: 1, versionMinor: 0 }, deliveryStatus: 'published', kind: 'application', conversation: dm }; kept.push(full); window.__deliver(full); };
  const api = (answer) => new Proxy({}, { get: (_, k) => (k === 'then' ? undefined : /stream/i.test(String(k)) && !mail ? async () => stream : answer(String(k)))});
  const base = {
    ownEngine: undefined, // the SDK, whose messages are out when it says so
    inboxId: 'inbox' + address.slice(2, 10), installationId: 'one', accountIdentifier: { identifier: address, identifierKind: 'Ethereum' },
    conversations: mail ? api((k) => (/^list(Dms)?$/.test(k) ? async () => [dm] : /^list/.test(k) ? async () => [] : /^stream(AllMessages|AllDmMessages)$/.test(k) ? async () => live : /stream/i.test(k) ? async () => stream : /dm|ConversationById/i.test(k) ? async () => dm : async () => undefined)) : api((k) => (/^list/.test(k) ? async () => [] : /dm/i.test(k) ? async () => { throw new Error('two-person bench: no messages'); } : async () => undefined)),
    preferences: api(() => async () => []),
  };
  window.__benchClient = new Proxy(base, { get: (t, k) => (k in t ? t[k] : k === 'then' ? undefined : async () => undefined) });
}

/** Writes down every change of what the call shows. Both pages share this machine's clock. */
function watch() {
  const seen = (window.__seen = []); let last;
  const parts = { 'call-screen': '[data-testid="call-screen"]', 'call-summary': '[data-testid="call-summary"]', 'call-failed': '[data-testid="call-failed"]', outgoing: '[data-kind="outgoing"]', incoming: '[data-kind="incoming"]' };
  const read = () => {
    const now = Object.entries(parts).map(([name, sel]) => {
      const e = document.querySelector(sel);
      return e && e.getClientRects().length ? `<${name}> ` + e.innerText.replace(/\d+:\d\d(:\d\d)?/g, 'TIME').replace(/\s*\n\s*/g, ' / ').slice(0, 240) : '';
    }).filter(Boolean).join(' ') || '(no call)';
    if (now !== last) { last = now; seen.push([Date.now(), now]); }
    setTimeout(read, 8);
  };
  read();
}

/** What each person asks the relay that wakes closed phones (lib/push/wake/theirs.ts). The other one has a phone more, with this token. */
const WAKE = 'https://wake.test'; const woken = { ana: [], bruno: [] }; const PHONE = 'tokenofthephone'.padEnd(22, 'x');

async function open(mail = 0) {
  const hub = (server = new PeerHub({ key: 'peerjs', expireMs: 5000, aliveMs: 60000, maxClients: 100 }));
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream=fps=15', '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--disable-gpu', '--mute-audio', ...(process.env.VOICE ? [`--use-file-for-fake-audio-capture=${process.env.VOICE}`] : [])],
  });
  const pages = {}; const errors = [];
  for (const [name, address] of Object.entries(PEOPLE)) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-US', isMobile: true, hasTouch: true, permissions: ['microphone', 'camera'] });
    await ctx.addCookies([{ name: 'system_handshake', value: address, url: home[name] }]);
    if (mail) await ctx.exposeFunction('__post', (m) => { posts.push({ from: name, ...m }); for (const to of Object.keys(PEOPLE)) setTimeout(() => void pages[to]?.evaluate((x) => window.__arrive(x), m).catch(() => {}), to === name ? 5 : mail); });
    await ctx.addInitScript(person, { address, friend: PEOPLE[other(name)], mail });
    await ctx.route((u) => u.protocol.startsWith('http') && !u.href.startsWith(home[name]), (r) => r.abort());
    await ctx.route(`${WAKE}/**`, (r) => {
      const at = new URL(r.request().url()).pathname; if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } });
      if (at === '/v0/push/wake') woken[name].push(JSON.parse(r.request().postData()));
      return r.fulfill({ status: at === '/v0/push/wake' ? 202 : 200, headers: { 'access-control-allow-origin': '*' }, json: at === '/v0/push/wake' ? { gone: [] } : { capabilities: { push: false } } }).catch(() => {});
    });
    await ctx.addInitScript((at) => { const real = window.fetch; window.fetch = function (u, o) { if (String(u) === at) try { localStorage.setItem('__asked', JSON.stringify([...JSON.parse(localStorage.getItem('__asked') || '[]'), { body: o.body, keepalive: o.keepalive }])); } catch { /* full */ } return real.call(this, u, o); }; }, `${WAKE}/v0/push/wake`);
    await ctx.addInitScript(({ me, them, token }) => { try { localStorage.setItem(`hl.wake.theirs.v1.${me}`, JSON.stringify({ [`i:${them}`]: { [`${them}.phone`]: { t: token, at: 1 } } })); } catch { /* not a page of ours */ } }, { me: `inbox${address.slice(2, 10)}`, them: `inbox${PEOPLE[other(name)].slice(2, 10)}`, token: PHONE });
    await ctx.route('**/api/**', async (r) => {
      const u = new URL(r.request().url()).pathname;
      const json = u.startsWith('/api/auth/session') ? { user: { address, walletAddress: address, isZkVerified: true }, authenticated: true, address, walletAddress: address }
        : u.startsWith('/api/auth/enclave-pin') ? { hasPin: true, configured: true }
        : u.startsWith('/api/calls/ice') ? { iceServers: [{ urls: [`turn:${ip}:${roadPort[name]}?transport=udp`], username: 'u', credential: 'p' }], ttl: 21600, source: 'coturn' }
        : u.startsWith('/api/calls/preflight') ? { ok: true }
        : u.startsWith('/api/personhood/status') ? { verified: true, since: '2026-12-01T00:00:00Z', name } : {};
      if (preflightMs && u.startsWith('/api/calls/preflight')) await new Promise((ok) => setTimeout(ok, preflightMs));
      return r.fulfill({ json }).catch(() => {});
    });
    await ctx.route('**/*LedgerChatV2_tsx.js*', async (r) => {
      const res = await r.fetch({ timeout: 180000 });
      const src = await res.text();
      const body = src.replace(/(const \[client, setClient\] = \(0,react__WEBPACK_IMPORTED_MODULE_\d+__\.useState\))\(null\)/, '$1(window.__benchClient)');
      if (body === src) throw new Error('The messaging client was not found in LedgerChatV2.tsx: this bench needs `next dev`.');
      return r.fulfill({ response: res, body });
    });
    await ctx.routeWebSocket(/\/peerjs/, (ws) => {
      const q = Object.fromEntries(new URL(ws.url()).searchParams);
      const socket = { send: (d) => later(() => { if (deaf.has(socket)) return; try { ws.send(d); } catch { /* left */ } }), close: (code, reason) => later(() => ws.close({ code, reason })) }; // after what was said before it
      if (gate.shut) return ws.close({ code: 1001 });
      if (mute.on) deaf.add(socket);
      if (!hub.connect(socket, q)) return;
      sockets[name] = socket; lines[name] = ws; names[name] = q.id;
      ws.onMessage((m) => later(() => { if (!deaf.has(socket)) hub.message(q.id, String(m)); }));
      ws.onClose(() => hub.disconnect(q.id, socket));
    });
    const page = (pages[name] = await ctx.newPage());
    page.__said = []; page.on('console', (m) => { if (m.type() === 'warning' && m.text().startsWith('[Call]')) page.__said.push([Date.now(), m.text().slice(0, 160)]); if (process.env.LOG) fs.appendFileSync(path.join(out, 'console.txt'), `${Date.now()} ${name} ${m.text().slice(0, 260).replaceAll('\n', ' ')}\n`); });
    page.on('pageerror', (e) => errors.push(`${name}: ${String(e).slice(0, 200)}`));
    await page.goto(`${home[name]}/chat?to=${PEOPLE[other(name)]}`, { timeout: 280000, waitUntil: 'domcontentloaded' });
  }
  for (const page of Object.values(pages)) await settled(page);
  if (CPU > 1) for (const page of Object.values(pages)) await (page.__cdp ||= await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: CPU });
  return { browser, pages, errors };
}
/** The chat is open and can call. */
async function settled(page) {
  {
    await page.getByRole('button', { name: 'Voice call', exact: true }).first().waitFor({ timeout: 180000 });
    await page.addStyleTag({ content: 'nextjs-portal{display:none!important}' });
    await page.getByRole('button', { name: /using Ledger Chat/i }).first().click({ timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(600);
    await page.evaluate(watch);
  }
}

// ── What a person does and sees ──────────────────────────────────────────────
const last = (p) => p.evaluate(() => window.__seen.at(-1)[1]);
const since = (p, t) => p.evaluate((f) => window.__seen.filter((x) => x[0] >= f), t);
async function until(p, re, ms = 20000) {
  for (const t0 = Date.now(); Date.now() - t0 < ms;) { if (re.test(await last(p))) return; await p.waitForTimeout(25); }
  throw new Error(`never saw ${re}; it says: ${await last(p)}`);
}
/** A finger, which is never still: down, a small move, up. */
async function finger(p, x, y, move = 3) {
  const c = (p.__cdp ||= await p.context().newCDPSession(p));
  await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  if (move) await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + move, y }] });
  await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
const controls = (p) => p.evaluate(() => { const d = document.querySelector('[data-testid="call-screen"] [role="toolbar"]'); return !!d && d.getAttribute('aria-hidden') !== 'true'; });
async function showControls(p) { for (let i = 0; i < 4 && !(await controls(p)); i++) { await finger(p, 190, 330); await p.waitForTimeout(400); } }
/** Taps a button of the call, once it is there, still and not covered, and gives back the moment of the tap. */
async function press(p, name, stays = false) {
  for (let i = 0; ; i++) {
    await showControls(p);
    await p.mouse.move(190 + i, 420); // any movement keeps the controls for 4.5 s more
    const b = p.locator(`[data-testid="call-screen"] button[aria-label="${name}"]`).first();
    try {
      await b.tap({ timeout: 5000, trial: true });
      const r = await b.boundingBox();
      const t = Date.now(); await finger(p, r.x + r.width / 2, r.y + r.height / 2, 0);
      // Every button here changes its name or goes away.
      if (!stays) await b.waitFor({ state: 'detached', timeout: 1500 });
      return t;
    } catch (e) { if (i === 2) throw e; }
  }
}
const wakeFor = async (a, b, name) => { await a.screenshot({ path: path.join(out, `${name}-ana.png`) }); await b.screenshot({ path: path.join(out, `${name}-bruno.png`) }); };
const dial = (p, kind) => p.getByRole('button', { name: kind === 'video' ? 'Video call' : 'Voice call', exact: true }).first().click();
const ringing = async (from, to, kind) => { await dial(from, kind); await until(to, /<incoming>/, 40000); };
const answer = (p) => p.locator('[data-kind="incoming"]').getByRole('button', { name: /Answer/ }).first().click();
async function connected(from, to, kind) { await ringing(from, to, kind); await answer(to); await until(from, /<call-screen>.*TIME/); await until(to, /<call-screen>.*TIME/); await from.waitForTimeout(1500); }

const OVER = /^\(no call\)$|<call-summary>|<call-failed>/;
const WRONG = /Reconnecting|Couldn't connect|Connecting/;
const at = (rows, re, t) => { const r = rows.find((x) => re.test(x[1])); return r ? r[0] - t : null; };
/** Both screens end, close together, and neither says anything that is not true on the way. */
async function bothEnd(t, me, them, within) {
  await me.waitForTimeout(3500);
  const a = await since(me, t); const b = await since(them, t);
  const mine = at(a, OVER, t); const theirs = at(b, OVER, t);
  const wrong = [...a, ...b].map((x) => x[1].match(WRONG)?.[0]).filter(Boolean);
  return { ok: mine != null && theirs != null && Math.abs(theirs - mine) <= within && !wrong.length, why: `this side ${mine} ms, the other ${theirs} ms, untrue words: ${[...new Set(wrong)].join(', ') || 'none'}` };
}

/** What arrives at one side in `ms`: sound packets with something in them, and pictures. */
async function arrives(p, ms = 1500) {
  const read = () => p.evaluate(async () => {
    const o = { packets: 0, energy: 0, frames: 0 };
    for (const pc of window.__pcs) if (pc.connectionState === 'connected') (await pc.getStats()).forEach((r) => { if (r.type !== 'inbound-rtp') return; if (r.kind === 'audio') { o.packets += r.packetsReceived; o.energy += r.totalAudioEnergy || 0; } else o.frames += r.framesDecoded || 0; });
    return o;
  });
  const a = await read(); await p.waitForTimeout(ms); const b = await read();
  return { packets: b.packets - a.packets, energy: b.energy - a.energy, frames: b.frames - a.frames };
}
/** From here on, the longest time in which the voice that is being played received nothing. */
const listen = (p) => p.evaluate(() => {
  const o = window.__heard = { gap: 0, now: 0, at: performance.now(), n: -1, track: null, on: true };
  const look = async () => {
    if (!o.on) return;
    const track = [...document.querySelectorAll('audio')].map((a) => a.srcObject?.getAudioTracks?.()[0]).find(Boolean);
    let n = 0;
    for (const pc of window.__pcs) if (pc.connectionState !== 'closed') (await pc.getStats()).forEach((r) => { if (r.type === 'inbound-rtp' && r.kind === 'audio' && r.trackIdentifier === track?.id) n += r.packetsReceived; });
    const t = performance.now();
    if (n > 0 && (n !== o.n || track?.id !== o.track)) { o.at = t; o.n = n; o.track = track?.id; }
    o.now = Math.round(t - o.at); o.gap = Math.max(o.gap, o.now);
    setTimeout(look, 60);
  };
  void look();
});
const heard = (p) => p.evaluate(() => { window.__heard.on = false; return window.__heard; });
const openTracks = (p, kind) => p.evaluate((k) => window.__tracks.filter((t) => t.kind === k && t.readyState === 'live').length, kind);
/** Another app takes the device: the browser ends the track. */
const breakDevice = (p, kind) => p.evaluate((k) => { const t = window.__tracks.filter((x) => x.kind === k && x.readyState === 'live').at(-1); t.stop(); t.dispatchEvent(new Event('ended')); }, kind);
async function choose(p, name, close = true) {
  const menu = p.locator('[role="menu"]').first();
  for (let i = 0; i < 3 && !(await menu.isVisible()); i++) { await press(p, 'More', true); await menu.waitFor({ timeout: 2000 }).catch(() => {}); }
  await p.locator('[role="menu"] [role^="menuitem"]').filter({ hasText: name }).first().click({ timeout: 5000 }); await p.waitForTimeout(400); if (close) { await p.keyboard.press('Escape'); await p.waitForTimeout(1200); } }

/** What a closed phone was told of the last call of Ana's, and that all of it was of one call and of that phone. */
const told = async (n) => {
  for (let i = 0; i < 60 && woken.ana.length < n; i++) await new Promise((r) => setTimeout(r, 100));
  await new Promise((r) => setTimeout(r, 1200));
  const all = woken.ana.splice(0); woken.bruno.length = 0;
  return { kinds: all.map((x) => x.kind).join(', '), one: new Set(all.map((x) => x.call)).size <= 1 && all.every((x) => /^[A-Za-z0-9_-]{11}$/.test(x.call) && x.tokens.join() === PHONE) };
};
const CLOSED = process.env.NEXT_PUBLIC_WAKE_RELAY === WAKE ? {
  'a closed phone is told that nobody picked up': async ({ ana, bruno }, kind) => {
    woken.ana.length = 0; await ringing(ana, bruno, kind); await ana.waitForTimeout(800); await ana.locator('[data-kind="outgoing"]').getByRole('button', { name: /Cancel/ }).click();
    const x = await told(2); return { ok: x.kinds === 'call, over' && x.one, why: x.kinds, fresh: true };
  },
  'a closed phone is told that another one picked up': async ({ ana, bruno }, kind) => {
    woken.ana.length = 0; await connected(ana, bruno, kind); const x = await told(2); await press(ana, 'End call'); const after = await told(1);
    return { ok: x.kinds === 'call, taken' && x.one && after.kinds === '', why: `${x.kinds}; after hanging up: ${after.kinds || 'nothing'}`, fresh: true };
  },
  'a closed phone is told that it was declined on another': async ({ ana, bruno }, kind) => {
    woken.ana.length = 0; await ringing(ana, bruno, kind); await bruno.waitForTimeout(800); await bruno.locator('[data-kind="incoming"]').getByRole('button', { name: 'Decline', exact: true }).first().click();
    const x = await told(2); return { ok: x.kinds === 'call, taken' && x.one, why: x.kinds, fresh: true };
  },
  'a closed phone hears of it when they leave the page': async ({ ana, bruno }, kind) => {
    woken.ana.length = 0; await ringing(ana, bruno, kind); await ana.waitForTimeout(800); await ana.goto('about:blank');
    // What a page asks as it leaves goes out after it, where the bench does not see it: the page wrote down that it asked.
    const x = await told(1); await ana.route('**/robots.txt', (r) => r.fulfill({ body: 'x' })); await ana.goto(`${home.ana}/robots.txt`);
    const asked = await ana.evaluate(() => JSON.parse(localStorage.getItem('__asked') || '[]')); const end = JSON.parse(asked.at(-1)?.body ?? '{}');
    return { ok: x.kinds === 'call' && end.kind === 'over' && end.call === asked.map((a) => JSON.parse(a.body)).find((a) => a.kind === 'call')?.call && asked.at(-1).keepalive === true, why: asked.map((a) => JSON.parse(a.body).kind).join(', '), fresh: true };
  },
  // The tap on «Answer» was on the alert, with the app closed: the worker leaves word of it, and the app answers that call and no other.
  'Answer on the alert of a closed phone': async ({ ana, bruno }, kind) => {
    const leave = (n) => bruno.evaluate(async (x) => (await caches.open('hl-wake')).put('/__wake/answer', new Response(JSON.stringify({ n: x, at: Date.now() }))), n);
    const say = () => bruno.evaluate(() => navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { type: 'CALL_ACTION', action: 'answer', peer: '' } })));
    woken.ana.length = 0; await ringing(ana, bruno, kind); await leave('anothercall'); await say(); await bruno.waitForTimeout(1500);
    const waits = /<incoming>/.test(await last(bruno)); for (let i = 0; i < 40 && !woken.ana.length; i++) await ana.waitForTimeout(100);
    await leave(woken.ana[0]?.call); await say(); await until(bruno, /<call-screen>.*TIME/); await until(ana, /<call-screen>.*TIME/); const x = await arrives(bruno);
    return { ok: waits && x.packets > 20, why: `for another call it ${waits ? 'went on ringing' : 'was answered'}; for this one it was answered with no other tap, and is heard`, fresh: true };
  },
} : {};
const CASES = {
  ...CLOSED,
  'caller hangs up': async ({ ana, bruno }, kind) => { await connected(ana, bruno, kind); return bothEnd(await press(ana, 'End call'), ana, bruno, 1500); },
  'callee hangs up': async ({ ana, bruno }, kind) => { await connected(ana, bruno, kind); return bothEnd(await press(bruno, 'End call'), bruno, ana, 1500); },
  'callee declines': async ({ ana, bruno }, kind) => {
    await ringing(ana, bruno, kind); await bruno.waitForTimeout(800);
    const t = Date.now(); await bruno.locator('[data-kind="incoming"]').getByRole('button', { name: 'Decline', exact: true }).first().click();
    return bothEnd(t, bruno, ana, 2000);
  },
  'caller cancels': async ({ ana, bruno }, kind) => {
    await ringing(ana, bruno, kind); await ana.waitForTimeout(800);
    const t = Date.now(); await ana.locator('[data-kind="outgoing"]').getByRole('button', { name: /Cancel/ }).click();
    return bothEnd(t, ana, bruno, 2000);
  },
  'the other one closes the tab': async ({ ana, bruno }, kind) => {
    await connected(ana, bruno, kind);
    const t = Date.now(); await bruno.goto('about:blank'); await ana.waitForTimeout(4000);
    const rows = await since(ana, t); const end = at(rows, OVER, t);
    return { ok: end != null && !rows.some((x) => /Reconnecting/.test(x[1])), why: `ends in ${end} ms`, fresh: true };
  },
  'mute is seen': async ({ ana, bruno }, kind) => {
    await connected(ana, bruno, kind);
    await press(bruno, 'Mute'); await until(ana, /Muted/, 6000);
    // Not over our own picture: there it reads as if we were the muted one.
    await ana.waitForTimeout(5500);
    const over = await ana.evaluate(() => {
      const a = document.querySelector('[data-testid="call-peer-muted"]')?.getBoundingClientRect(); const v = document.querySelector('[data-testid="call-self-view"]')?.getBoundingClientRect();
      return !!a && !!v && a.left < v.right && v.left < a.right && a.top < v.bottom && v.top < a.bottom;
    });
    await ana.screenshot({ path: path.join(out, `${kind}-the-other-is-muted.png`) });
    const t = await press(bruno, 'Unmute'); while (/Muted/.test(await last(ana)) && Date.now() - t < 6000) await ana.waitForTimeout(25);
    return { ok: !/Muted/.test(await last(ana)) && !over, why: `told on and off; over our own picture: ${over}` };
  },
  'camera off is seen': async ({ ana, bruno }, kind) => {
    if (kind !== 'video') return null;
    await connected(ana, bruno, kind);
    await press(ana, 'Turn camera off'); await until(bruno, /Camera off/, 6000);
    await bruno.screenshot({ path: path.join(out, 'the-others-camera-is-off.png') });
    await press(ana, 'Turn camera on', true); const t = Date.now(); while (/Camera off|Waiting for video/.test(await last(bruno)) && Date.now() - t < 8000) await bruno.waitForTimeout(25);
    const back = await bruno.evaluate(() => { const v = [...document.querySelectorAll('[data-hl-call-stage] video')][0]; return !!v && v.videoWidth > 0; });
    return { ok: back && !/Camera off/.test(await last(bruno)), why: `picture back: ${back}` };
  },
  'devices change while they talk': async ({ ana, bruno }, kind) => {
    await connected(ana, bruno, kind);
    const steps = {};
    const check = async (step, picture = kind === 'video') => {
      const got = await arrives(bruno); const mics = await openTracks(ana, 'audio'); const cams = await openTracks(ana, 'video');
      steps[step] = got.packets > 20 && got.energy > 0 && (!picture || got.frames > 3) && mics === 1 && cams === (picture ? 1 : 0) ? 'ok' : JSON.stringify({ ...got, mics, cams });
    };
    await check('start');
    await choose(ana, /Noise suppression/); await check('noise off');
    await breakDevice(ana, 'audio'); await ana.waitForTimeout(1200); await check('microphone lost');
    if (kind === 'video') {
      // The camera's own size: what arrives also shrinks by itself on a busy machine.
      const lines = () => ana.evaluate(() => { const c = window.__tracks.filter((x) => x.kind === 'video' && x.readyState === 'live').at(-1)?.getSettings() ?? {}; return Math.min(c.width || 0, c.height || 0); });
      const saver = async () => { await choose(ana, /Call settings/, false); await ana.getByRole('switch', { name: 'Data saver' }).click({ timeout: 5000 }); await ana.waitForTimeout(400); await ana.keyboard.press('Escape'); await ana.waitForTimeout(3000); };
      await showControls(ana);
      const covered = await ana.evaluate(() => {
        const words = [...document.querySelectorAll('[data-testid="call-video-quality"], [data-testid="call-video-meta"]')].map((e) => e.getBoundingClientRect());
        const v = document.querySelector('[data-testid="call-self-view"]').getBoundingClientRect();
        return words.some((a) => a.left < v.right && v.left < a.right && a.top < v.bottom && v.top < a.bottom);
      });
      if (covered) steps.start = 'the words of the top bar are on our own picture';
      const before = await lines(); await saver(); const less = await lines(); await check('data saver');
      if (less > 400 || less >= before) steps['data saver'] = `the camera went from ${before} to ${less} lines`;
      await saver(); await check('data saver off');
      const t = Date.now(); await choose(ana, /Switch camera/); await check('camera around');
      if ((await since(ana, t)).some((x) => /Camera off/.test(x[1]))) steps['camera around'] = 'our own picture said «Camera off»';
      await breakDevice(ana, 'video'); await until(bruno, /Camera off/, 5000); await check('camera lost', false);
      await press(ana, 'Turn camera on', true); await until(ana, /^(?!.*Camera off)/, 10000); await ana.waitForTimeout(1500); await check('camera back');
    }
    return { ok: Object.values(steps).every((x) => x === 'ok'), why: Object.entries(steps).map((x) => x.join(': ')).join(', ') };
  },
  'the calling screen comes with the tap': async ({ ana, bruno }, kind) => {
    preflightMs = 4000;
    try {
      const t = Date.now(); await dial(ana, kind); await until(ana, /<outgoing>/, 8000);
      const shown = at(await since(ana, t), /<outgoing>/, t);
      await ana.locator('[data-kind="outgoing"]').getByRole('button', { name: /Cancel/ }).click(); await ana.waitForTimeout(5000);
      const quiet = !/<incoming>/.test((await since(bruno, t)).map((x) => x[1]).join()) && (await last(ana)) === '(no call)' && (await openTracks(ana, 'audio')) === 0;
      return { ok: shown < 2000 && quiet, why: `${shown} ms with a server that takes 4000; cancelled before it dialled, the other never rang and the microphone is closed: ${quiet}` };
    } finally { preflightMs = 0; }
  },
  'the path is lost': async ({ ana, bruno }, kind) => {
    await connected(ana, bruno, kind); await ana.waitForTimeout(3000);
    await listen(ana); await listen(bruno);
    await losePath();
    await ana.waitForTimeout(16000);
    const a = await heard(ana); const b = await heard(bruno);
    return { ok: [a, b].every((x) => x.gap < 9000 && x.now < 1500) && /TIME/.test(await last(ana)) && !/Reconnecting/.test(await last(ana)), why: `without voice for ${a.gap} and ${b.gap} ms` };
  },
  'the path is lost and the signalling is deaf': async ({ ana, bruno }, kind) => {
    if (kind !== 'audio') return null;
    await connected(ana, bruno, kind); await ana.waitForTimeout(3000);
    await listen(ana); await listen(bruno);
    deaf.add(sockets.ana); await losePath();
    await ana.waitForTimeout(22000);
    const a = await heard(ana); const b = await heard(bruno);
    return { ok: [a, b].every((x) => x.gap < 16000 && x.now < 1500), why: `without voice for ${a.gap} and ${b.gap} ms` };
  },
  'the voice goes first on a weak network': async ({ ana, bruno }, kind) => {
    if (kind !== 'video') return null;
    await connected(ana, bruno, kind); await ana.waitForTimeout(3000);
    const voice = () => bruno.evaluate(async () => { const o = { got: 0, lost: 0 }; for (const pc of window.__pcs) if (pc.connectionState !== 'closed') (await pc.getStats()).forEach((r) => { if (r.type === 'inbound-rtp' && r.kind === 'audio') { o.got += r.packetsReceived; o.lost += r.packetsLost; } }); return o; });
    try {
      const paused = () => ana.evaluate(() => window.__pcs.some((pc) => pc.connectionState === 'connected' && pc.getSenders().some((x) => x.track?.kind === 'video' && x.getParameters().encodings?.[0]?.active === false)));
      road.ana.use(PROFILES.P6);
      const t = Date.now(); while (!(await paused()) && Date.now() - t < 20000) await ana.waitForTimeout(100); const took = Date.now() - t;
      // The word goes by the same full road, so it comes later than the stop itself.
      await until(bruno, /Video paused: weak connection/, 25000); const said = Date.now() - t;
      await ana.waitForTimeout(6500); // the notice of a few seconds is gone
      await wakeFor(ana, bruno, 'video-paused');
      const covered = await bruno.evaluate(() => { const a = document.querySelector('[data-testid="call-weak-note"]')?.getBoundingClientRect(); const v = document.querySelector('[data-testid="call-self-view"]')?.getBoundingClientRect(); return !!a && !!v && a.left < v.right && v.left < a.right && a.top < v.bottom && v.top < a.bottom; });
      let lost = 1; let a = await voice();
      for (let k = 0; k < 4 && lost >= 0.25; k++) { await ana.waitForTimeout(6000); const b = await voice(); lost = (b.lost - a.lost) / Math.max(1, b.lost - a.lost + b.got - a.got); a = b; }
      road.ana.use(null);
      const back = Date.now(); while (/Video paused/.test(await last(bruno)) && Date.now() - back < 75000) await bruno.waitForTimeout(200);
      await bruno.waitForTimeout(2500); const frames = (await arrives(bruno)).frames;
      return { ok: took < 12000 && lost < 0.25 && !covered && frames > 3 && !/Video paused/.test(await last(bruno)), why: `60 kbps up: paused in ${took} ms, known by the other in ${said}, voice lost after that ${(lost * 100).toFixed(0)} %; on a good network again, the picture is back in ${Date.now() - back} ms${covered ? '; the weak-connection note is under our own picture' : ''}` };
    } finally { road.ana.use(null); }
  },
  'voice becomes video without a cut': async ({ ana, bruno }, kind) => {
    if (kind !== 'audio') return null;
    await connected(ana, bruno, kind); await ana.waitForTimeout(2000);
    await listen(ana); await listen(bruno);
    await press(ana, 'Turn camera on', true); await ana.waitForTimeout(7000);
    const a = await heard(ana); const b = await heard(bruno); const picture = (await arrives(bruno)).frames;
    return { ok: a.gap < 900 && b.gap < 900 && picture > 3, why: `the longest silence, ${a.gap} and ${b.gap} ms; pictures arriving: ${picture}` };
  },
  'a tap shows the controls': async ({ ana, bruno }, kind) => {
    if (kind !== 'video') return null;
    await connected(ana, bruno, kind);
    const got = [];
    for (const move of [0, 2, 5]) { for (let i = 0; i < 30 && (await controls(ana)); i++) await ana.waitForTimeout(300); await finger(ana, 190, 330, move); await ana.waitForTimeout(500); got.push(await controls(ana)); }
    return { ok: got.every(Boolean), why: `finger moving 0, 2 and 5 px: ${got.join(', ')}` };
  },
  'called back at once': async ({ ana, bruno }, kind) => {
    await connected(ana, bruno, kind); await press(ana, 'End call'); await ana.waitForTimeout(900); await tidy({ ana, bruno });
    await connected(bruno, ana, kind); await ana.waitForTimeout(2500);
    const a = await last(ana); const b = await last(bruno);
    return { ok: [a, b].every((x) => /<call-screen>.*TIME/.test(x)), why: 'the second call stays up on both sides' };
  },
};

/** These are played with messages that arrive, this many ms after they are sent. */
const MAIL = { ...Object.fromEntries(Object.keys(CLOSED).map((n) => [n, 400])), 'nobody is heard as the call is placed': 400, 'two missed calls and you call back at once': 400, 'the server went silent before the call': 400, 'the server went silent before the answer': 400, 'the answer never left': 400, 'the server does not let in': 400, 'the voice stops and the path does not': 400, 'the camera goes on as the path is lost': 400, 'the server was lost before the call': 400, 'the server was lost before the answer': 400, 'the message comes after the tap on Answer': 2500,
  'declined before the message arrives': 2500, 'they hang up and you call back': 1500, 'you hang up and call again': 1500, 'both call at the same time': 1200,
  'the call is sealed': 400, 'sealed, and the path is lost': 400, 'sealed, and voice becomes video': 400, 'sealed, and a shared screen': 400, 'sealed when the message comes late': 2500,
  'they load the page again and call once more': 400, 'another device of theirs has the id': 400 };
/** What the call says of its own protection, in its settings. */
const protection = async (p) => {
  await choose(p, /Call settings/, false); const words = await p.locator('text=/End-to-end, with post-quantum keys too|your contact.s device is confirmed|How this call is protected/').first().innerText({ timeout: 5000 }).catch(() => 'nothing');
  await p.keyboard.press('Escape'); await p.waitForTimeout(500); return words;
};
const SEALED = /End-to-end, with post-quantum/;
/** Takes the key away from the pictures (or the voice) that arrive at `p`: what someone else who has the call would get. */
const withoutKey = (p, kind) => p.evaluate((k) => { for (const pc of window.__pcs) if (pc.connectionState === 'connected') for (const r of pc.getReceivers()) if (r.track.kind === k) r.transform = null; }, kind);
Object.assign(CASES, {
  // Everyone loses the signalling server when it restarts, and comes back in their own time. A call does not wait for that.
  'the server was lost before the call': async ({ ana, bruno }, kind) => {
    gate.shut = true; for (const n of ['ana', 'bruno']) await lines[n].close({ code: 1006 }).catch(() => lines[n].close());
    await ana.waitForTimeout(700); gate.shut = false;
    const t = Date.now(); await dial(ana, kind); await until(bruno, /<incoming>/, 12000); const rang = Date.now() - t;
    await answer(bruno); await until(ana, /<call-screen>.*TIME/); await until(bruno, /<call-screen>.*TIME/);
    return { ok: rang < 6000, why: `rang after ${rang} ms, talking after ${Date.now() - t}` };
  },
  'the server was lost before the answer': async ({ ana, bruno }, kind) => {
    gate.shut = true; await lines.bruno.close({ code: 1006 }).catch(() => lines.bruno.close()); await bruno.waitForTimeout(700); gate.shut = false;
    const t = Date.now(); await dial(ana, kind); await until(bruno, /<incoming>/, 12000); await answer(bruno);
    await until(ana, /<call-screen>.*TIME/); await until(bruno, /<call-screen>.*TIME/);
    return { ok: true, why: `talking after ${Date.now() - t} ms` };
  },
  // A phone that slept: its socket says that it is open, and carries nothing. Nobody tells it (lib/calls/signalling-alive.ts).
  'the server went silent before the call': async ({ ana, bruno }, kind) => {
    deaf.add(sockets.ana); await ana.waitForTimeout(3500);
    const t = Date.now(); await dial(ana, kind); await until(bruno, /<incoming>/, 12000); const rang = Date.now() - t; await answer(bruno);
    await until(ana, /<call-screen>.*TIME/); await until(bruno, /<call-screen>.*TIME/);
    return { ok: true, why: `rang after ${rang} ms, talking after ${Date.now() - t}` };
  },
  'the server went silent before the answer': async ({ ana, bruno }, kind) => {
    deaf.add(sockets.bruno); await ana.waitForTimeout(3500);
    const t = Date.now(); await dial(ana, kind); await until(bruno, /<incoming>/, 12000); await bruno.waitForTimeout(700); const tap = Date.now(); await answer(bruno);
    await until(ana, /<call-screen>.*TIME/); await until(bruno, /<call-screen>.*TIME/);
    return { ok: true, why: `rang after ${tap - 700 - t} ms, talking ${Date.now() - tap} after the tap` };
  },
  // Answered in the very moment in which the server stopped hearing: the other phone goes on calling.
  'the answer never left': async ({ ana, bruno }, kind) => {
    await ringing(ana, bruno, kind); await bruno.waitForTimeout(500); deaf.add(sockets.bruno); const tap = Date.now(); await answer(bruno);
    await until(ana, /<call-screen>.*TIME/, 20000); await until(bruno, /<call-screen>.*TIME/, 20000);
    return { ok: true, why: `talking ${Date.now() - tap} ms after the tap` };
  },
  // Both sockets go dead as the call is placed: the dial is lost, and so is the dial back of whoever answers (SEED=105).
  'nobody is heard as the call is placed': async ({ ana, bruno }, kind) => {
    await dial(ana, kind); deaf.add(sockets.ana); await until(bruno, /<incoming>/, 12000); await bruno.waitForTimeout(400); const tap = Date.now(); await answer(bruno);
    await until(ana, /<call-screen>.*TIME/, 30000); await until(bruno, /<call-screen>.*TIME/, 30000); return { ok: true, why: `talking ${Date.now() - tap} ms after the tap` };
  },
  // The socket opens and nobody says «you are in».
  'the server does not let in': async ({ ana, bruno }, kind) => {
    mute.on = true; await lines.ana.close({ code: 1006 }).catch(() => lines.ana.close()); const t = Date.now(); await ana.waitForTimeout(300); await dial(ana, kind); await ana.waitForTimeout(700); mute.on = false;
    await until(bruno, /<incoming>/, 25000); const rang = Date.now() - t; await answer(bruno); await until(ana, /<call-screen>.*TIME/); await until(bruno, /<call-screen>.*TIME/);
    return { ok: rang < 14000, why: `rang ${rang} ms after losing it` };
  },
  // The notice of the missed call covered the button of the chat for 12 s (SEED=109).
  'two missed calls and you call back at once': async ({ ana, bruno }, kind) => {
    for (let i = 0; i < 2; i++) { await ringing(ana, bruno, kind); await bruno.waitForTimeout(600); await ana.locator('[data-kind="outgoing"]').getByRole('button', { name: /Cancel/ }).click(); await until(bruno, OVER, 4000); await bruno.waitForTimeout(900); }
    const t = Date.now(); await bruno.getByRole('button', { name: 'Voice call', exact: true }).first().click({ timeout: 2000 }); await until(ana, /<incoming>/, 12000); const rang = Date.now() - t;
    await answer(ana); await until(ana, /<call-screen>.*TIME/); await until(bruno, /<call-screen>.*TIME/); return { ok: true, why: `rings ${rang} ms after the tap` };
  },
  // Whatever happened inside the other browser: it is connected, it answers, and its voice does not come.
  'the voice stops and the path does not': async ({ ana, bruno }, kind) => {
    await connected(ana, bruno, kind); await ana.waitForTimeout(3000); await listen(ana);
    await bruno.evaluate(async () => { for (const pc of window.__pcs) if (pc.connectionState === 'connected') for (const s of pc.getSenders()) if (s.track?.kind === 'audio') await s.replaceTrack(null); });
    await ana.waitForTimeout(14000); const h = await heard(ana); const words = (await since(ana, 0)).slice(-1)[0]?.[1] ?? '';
    return { ok: h.gap > 2000 && h.now < 1500 && /<call-screen>.*TIME/.test(words), why: `without voice for ${h.gap} ms, ${h.now} now` };
  },
  // Found by a random story (call-storm.mjs, SEED=112): a connection of voice with a camera that nobody agreed on.
  'the camera goes on as the path is lost': async ({ ana, bruno }) => {
    road.ana.use(PROFILES.P6);
    try {
      await connected(ana, bruno, 'audio'); await ana.waitForTimeout(4000); await showControls(bruno);
      await bruno.locator('[data-testid="call-screen"] button[aria-label="Turn camera on"]').first().click(); await ana.waitForTimeout(1100); await losePath(); await ana.waitForTimeout(20000);
      const [a, b] = [await arrives(ana, 3000), await arrives(bruno, 3000)];
      return { ok: a.packets > 25 && b.packets > 25, why: `${a.packets} and ${b.packets} packets of voice in 3 s` };
    } finally { road.ana.use(null); }
  },
  // What belongs to one call must not touch the next: messages arrive later than the direct ring and the direct hang-up.
  'declined before the message arrives': async ({ ana, bruno }, kind) => {
    await ringing(ana, bruno, kind); await bruno.waitForTimeout(300);
    const t = Date.now(); await bruno.locator('[data-kind="incoming"]').getByRole('button', { name: 'Decline', exact: true }).first().click();
    await until(bruno, /^\(no call\)$|<call-summary>/, 4000); const quiet = Date.now(); await bruno.waitForTimeout(5000);
    const again = (await since(bruno, quiet)).filter((x) => /<incoming>/.test(x[1])).length;
    return { ok: again === 0, why: `declined in ${quiet - t} ms; rang again ${again} times` };
  },
  'they hang up and you call back': async ({ ana, bruno }, kind) => {
    await connected(ana, bruno, kind); await ana.waitForTimeout(2500); await press(bruno, 'End call'); await until(ana, OVER, 4000); await until(bruno, OVER, 4000); await tidyFast({ ana, bruno });
    await connected(ana, bruno, kind); const t = Date.now(); await ana.waitForTimeout(4500);
    const a = await last(ana); const b = await last(bruno); const over = [...await since(ana, t), ...await since(bruno, t)].filter((x) => OVER.test(x[1])).length;
    return { ok: over === 0 && [a, b].every((x) => /<call-screen>.*TIME/.test(x)), why: over ? 'the hang-up of the first call ended the second' : 'the second call stays up' };
  },
  'you hang up and call again': async ({ ana, bruno }, kind) => {
    await connected(ana, bruno, kind); await ana.waitForTimeout(2500); await press(ana, 'End call'); await until(ana, OVER, 4000); await until(bruno, OVER, 4000); await tidyFast({ ana, bruno });
    await connected(ana, bruno, kind); const t = Date.now(); await ana.waitForTimeout(4500);
    const a = await last(ana); const b = await last(bruno); const over = [...await since(ana, t), ...await since(bruno, t)].filter((x) => OVER.test(x[1])).length;
    return { ok: over === 0 && [a, b].every((x) => /<call-screen>.*TIME/.test(x)), why: over ? 'the hang-up of the first call ended the second' : 'the second call stays up' };
  },
  'the call is sealed': async ({ ana, bruno }, kind) => {
    const t = Date.now(); await ringing(ana, bruno, kind); await bruno.waitForTimeout(900); const tap = Date.now(); await answer(bruno);
    await until(ana, /<call-screen>.*TIME/); await listen(ana); await listen(bruno); const live = Date.now() - tap;
    await ana.waitForTimeout(2500); const [x, y] = [await arrives(ana), await arrives(bruno)];
    const says = [await protection(ana), await protection(bruno)];
    const good = [x, y].every((g) => g.packets > 40 && g.energy > 0 && (kind !== 'video' || g.frames > 5));
    let closed = true; let left = 'not looked at';
    if (kind === 'video') { await withoutKey(bruno, 'video'); await bruno.waitForTimeout(1500); const z = await arrives(bruno, 2000); left = `${z.frames} pictures in 2 s without the key, ${y.frames} in 1.5 s with it`; closed = z.frames * 2 < y.frames; } // now and then the decoder takes what it cannot read for a picture, and it is noise (looked at on 27 Dec 2026)
    return { ok: good && says.every((w) => SEALED.test(w)) && closed, why: `talking ${live} ms after the tap (rang at ${tap - t}); ${says.join(' / ')}; ${left}`, fresh: true };
  },
  'sealed, and the path is lost': async ({ ana, bruno }, kind) => {
    await connected(ana, bruno, kind); await ana.waitForTimeout(3000); await listen(ana); await listen(bruno); await losePath(); await ana.waitForTimeout(16000);
    const a = await heard(ana); const b = await heard(bruno); const got = [await arrives(ana), await arrives(bruno)]; const says = [await protection(ana), await protection(bruno)];
    return { ok: [a, b].every((g) => g.gap < 9000 && g.now < 1500) && got.every((g) => g.energy > 0 && (kind !== 'video' || g.frames > 3)) && says.every((w) => SEALED.test(w)), why: `without voice for ${a.gap} and ${b.gap} ms; pictures ${got.map((g) => g.frames)}; ${says.join(' / ')}` };
  },
  'sealed, and voice becomes video': async ({ ana, bruno }, kind) => {
    if (kind !== 'audio') return null;
    await connected(ana, bruno, kind); await ana.waitForTimeout(2000); await listen(ana); await listen(bruno);
    await press(ana, 'Turn camera on', true); await ana.waitForTimeout(7000);
    const a = await heard(ana); const b = await heard(bruno); const got = await arrives(bruno); const says = await protection(bruno);
    return { ok: a.gap < 900 && b.gap < 900 && got.frames > 3 && got.energy > 0 && SEALED.test(says), why: `the longest silence, ${a.gap} and ${b.gap} ms; pictures arriving: ${got.frames}; ${says}` };
  },
  // A connection of its own. Phones cannot share their screen, so this one is a computer for a while, and its screen a drawing.
  'sealed, and a shared screen': async ({ ana, bruno }, kind) => {
    await connected(ana, bruno, kind); await ana.waitForTimeout(2000); await ana.setViewportSize({ width: 1280, height: 800 });
    await ana.evaluate(() => {
      const c = document.createElement('canvas'); c.width = 640; c.height = 360; const x = c.getContext('2d'); let n = 0;
      setInterval(() => { x.fillStyle = `hsl(${(n += 7) % 360} 80% 50%)`; x.fillRect(0, 0, 640, 360); }, 50);
      navigator.mediaDevices.getDisplayMedia = async () => c.captureStream(15);
    });
    await ana.waitForTimeout(600); await choose(ana, /Share screen/); await bruno.waitForTimeout(4000);
    const pictures = () => bruno.evaluate(async () => {
      const pc = window.__pcs.filter((x) => x.connectionState === 'connected').at(-1); const n = async () => { let f = 0; (await pc.getStats()).forEach((r) => { if (r.type === 'inbound-rtp' && r.kind === 'video') f += r.framesDecoded ?? 0; }); return f; };
      const was = await n(); await new Promise((r) => setTimeout(r, 2000)); return { got: (await n()) - was, connections: window.__pcs.filter((x) => x.connectionState === 'connected').length };
    });
    const y = await pictures(); await bruno.evaluate(() => { for (const r of window.__pcs.filter((x) => x.connectionState === 'connected').at(-1).getReceivers()) r.transform = null; });
    await bruno.waitForTimeout(1500); const z = await pictures(); const says = await protection(bruno);
    return { ok: y.connections === 2 && y.got > 5 && z.got * 4 < y.got && SEALED.test(says), why: `pictures of the screen in 2 s: ${y.got}, and ${z.got} without the key; ${says}`, fresh: true };
  },
  // Answered before the message with the offer arrives: the call starts as before and is sealed when it comes.
  'sealed when the message comes late': async ({ ana, bruno }, kind) => {
    await connected(ana, bruno, kind); const first = await arrives(bruno, 500); await ana.waitForTimeout(6000);
    const got = [await arrives(ana), await arrives(bruno)]; const says = [await protection(ana), await protection(bruno)];
    return { ok: first.packets > 5 && got.every((g) => g.packets > 40 && g.energy > 0 && (kind !== 'video' || g.frames > 3)) && says.every((w) => SEALED.test(w)), why: `${says.join(' / ')}; pictures ${got.map((g) => g.frames)}` };
  },
  'both call at the same time': async ({ ana, bruno }, kind) => {
    await Promise.all([dial(ana, kind), bruno.waitForTimeout(APART).then(() => dial(bruno, kind))]);
    await until(ana, /<call-screen>.*TIME/); await until(bruno, /<call-screen>.*TIME/); await ana.waitForTimeout(4000);
    const says = [await protection(ana), await protection(bruno)]; const got = [await arrives(ana), await arrives(bruno)]; const up = [await last(ana), await last(bruno)].every((x) => /<call-screen>.*TIME/.test(x));
    const end = await bothEnd(await press(ana, 'End call'), ana, bruno, 1500);
    return { ok: up && got.every((g) => g.packets > 40 && g.energy > 0) && end.ok && says.every((w) => SEALED.test(w)), why: `one call, ${up ? 'and it stays up' : 'and it fell'}; ${says.join(' / ')}; the end: ${end.why}` };
  },
  // Whoever we were calling calls us: the app answers by itself, and a finger may press Answer at that moment. It is one answer. When
  // it was two, the microphone was opened twice and the second forgot the first: it could not be muted and stayed open after the
  // call (30 Dec 2026, call-storm, SEED=48023).
  'both call and one also taps Answer': async ({ ana, bruno }, kind) => {
    // The first one is of Bruno's own call. The next two open together, as when they are asked for at the same moment.
    await bruno.evaluate(() => {
      const m = navigator.mediaDevices; const real = m.getUserMedia; let go; const third = new Promise((ok) => { go = ok; }); window.__asked = 0;
      m.getUserMedia = async (c) => { const n = (window.__asked += 1); const got = await real(c); if (n === 3) go(); if (n > 1) await Promise.race([third, new Promise((ok) => setTimeout(ok, 7000))]); return got; };
    });
    preflightMs = 5000; // Bruno's call waits, and in the meantime Ana's rings
    try { await dial(bruno, kind); await until(bruno, /<outgoing>/, 8000); await bruno.waitForTimeout(500); } finally { preflightMs = 0; }
    await dial(ana, kind); await until(bruno, /<incoming>/, 4500); await answer(bruno);
    await until(ana, /<call-screen>.*TIME/, 30000); await until(bruno, /<call-screen>.*TIME/); await ana.waitForTimeout(1500);
    await press(bruno, 'Mute'); await bruno.waitForTimeout(500);
    const mics = await bruno.evaluate(() => window.__tracks.filter((t) => t.kind === 'audio' && t.readyState === 'live').map((t) => t.enabled));
    const end = await bothEnd(await press(ana, 'End call'), ana, bruno, 1500);
    const left = (await openTracks(bruno, 'audio')) + (await openTracks(bruno, 'video')); const asked = await bruno.evaluate(() => window.__asked);
    return { ok: end.ok && asked === 2 && left === 0 && mics.length === 1 && !mics[0], why: `asked for the microphone ${asked} times; muted: ${mics.length > 0 && mics.every((on) => !on)}; left open after the call: ${left}; the end: ${end.why}`, fresh: true };
  },
  // The second finger was already on its way when the call left the screen: what is under it must not call them again.
  'both hang up at the same time': async ({ ana, bruno }, kind) => {
    const said = [];
    let row = null; // the key that calls back, in the last call the chat shows
    for (const [wait, where] of [[40, 'its red key'], [250, 'the picture'], [60, 'what is now a call in the chat'], [300, 'what is now a call in the chat']]) {
      await connected(ana, bruno, kind); await showControls(bruno); await bruno.mouse.move(190, 420);
      const r = await bruno.locator('[data-testid="call-screen"] button[aria-label="End call"]').first().boundingBox(); const t = Date.now();
      await Promise.all([press(ana, 'End call'), (async () => { while (/<call-screen>/.test(await last(bruno)) && Date.now() - t < 3000) await bruno.waitForTimeout(5); await bruno.waitForTimeout(wait); const at = where === 'its red key' ? r : where === 'the picture' || !row ? { x: 190, y: 330, width: 0, height: 0 } : row; await finger(bruno, at.x + at.width / 2, at.y + at.height / 2, 0); })()]);
      await ana.waitForTimeout(2500); const after = [...(await since(ana, t)), ...(await since(bruno, t))].filter((x) => /<(outgoing|incoming)>/.test(x[1])).length;
      said.push(`${wait} ms after, on ${where}${row ? '' : ' (none seen)'}: ${after ? 'CALLED AGAIN' : 'nothing'}`); await tidyFast({ ana, bruno });
      row = await bruno.locator('button[aria-label="Call back"], button[aria-label="Video call back"]').last().boundingBox({ timeout: 2000 }).catch(() => null);
      if (after) return { ok: false, why: said.join('; '), fresh: true };
    }
    return { ok: true, why: said.join('; ') };
  },
  // No goodbye arrives from a page that was loaded again: the phone rings for a call that nobody is in any more.
  'they load the page again and call once more': async ({ ana, bruno }, kind) => {
    await ringing(ana, bruno, kind); await bruno.waitForTimeout(700);
    await ana.goto('about:blank'); await ana.goto(`${home.ana}/chat?to=${PEOPLE.bruno}`, { waitUntil: 'domcontentloaded' }); await settled(ana); await dial(ana, kind); await ana.waitForTimeout(2500); await answer(bruno);
    await until(ana, /<call-screen>.*TIME/); await until(bruno, /<call-screen>.*TIME/); await ana.waitForTimeout(1500); let picture = 'not looked at';
    if (kind === 'audio') { await press(ana, 'Turn camera on', true); await ana.waitForTimeout(5000); picture = (await arrives(bruno)).frames; }
    const end = await bothEnd(await press(ana, 'End call'), ana, bruno, 1500);
    return { ok: end.ok && (picture === 'not looked at' || picture > 3), why: `talking; pictures after turning the camera on: ${picture}; the end: ${end.why}`, fresh: true };
  },
  // Their other device holds the plain id at the signalling server, so this one rings by message and has to take another id to answer.
  'another device of theirs has the id': async ({ ana, bruno }, kind) => {
    const id = names.bruno; gate.shut = true; await lines.bruno.close({ code: 1006 }).catch(() => lines.bruno.close()); await bruno.waitForTimeout(400);
    server.forget(id); server.connect({ send: () => {}, close: () => {} }, { key: 'peerjs', id, token: 'the-other-device' }); gate.shut = false;
    const t = Date.now(); await dial(ana, kind); await until(bruno, /<incoming>/, 12000); await answer(bruno);
    try { await until(ana, /<call-screen>.*TIME/, 15000); await until(bruno, /<call-screen>.*TIME/); } finally { server.forget(id); }
    return { ok: true, why: `talking after ${Date.now() - t} ms`, fresh: true };
  },
  // The direct ring comes first; the microphone takes its time, and the signed offer arrives in the middle.
  'the message comes after the tap on Answer': async ({ ana, bruno }, kind) => {
    await bruno.evaluate(() => { const real = navigator.mediaDevices.getUserMedia; navigator.mediaDevices.getUserMedia = async (c) => { await new Promise((r) => setTimeout(r, 4000)); return real(c); }; });
    await ringing(ana, bruno, kind); await answer(bruno);
    await until(ana, /<call-screen>.*TIME/, 15000); await until(bruno, /<call-screen>.*TIME/, 15000);
    return { ok: true, why: 'one tap was enough', fresh: true };
  },
});

/** Ends whatever is left of a call and closes its sheets. */
async function tidy(pages) {
  for (const p of Object.values(pages)) {
    if (/<call-screen>/.test(await last(p))) await press(p, 'End call').catch(() => {});
    for (let i = 0; i < 4 && (await last(p)) !== '(no call)'; i++) { await p.keyboard.press('Escape'); await p.waitForTimeout(350); }
  }
}

/** Closes the sheets of a call that ended, without waiting. */
async function tidyFast(pages) { for (const p of Object.values(pages)) for (let i = 0; i < 4 && (await last(p)) !== '(no call)'; i++) { await p.keyboard.press('Escape'); await p.waitForTimeout(120); } }

/** MAIL_ALL=400: every other situation too with messages that arrive, and so with sealed calls. */
const MAIL_ALL = Number(process.env.MAIL_ALL || 0);
let mailNow = MAIL_ALL; let bench = await open(mailNow);
const results = []; const errors = [];
/** Each connection that is not closed, in a line: what somebody needs to know why a call is silent. */
const links = (p) => p.evaluate(async () => {
  const read = async (pc) => { const o = { in: 0, out: 0, seen: 0 }; (await pc.getStats()).forEach((r) => { if (r.type === 'inbound-rtp' && r.kind === 'audio') { o.in += r.packetsReceived; o.seen += 1; } if (r.type === 'outbound-rtp' && r.kind === 'audio') o.out += r.packetsSent; }); return o; };
  const all = window.__pcs.filter((pc) => pc.connectionState !== 'closed'); const was = await Promise.all(all.map(read)); await new Promise((ok) => setTimeout(ok, 2000)); const now = await Promise.all(all.map(read));
  return all.map((pc, i) => `${pc.connectionState}/${pc.iceConnectionState}/${pc.signalingState}, voice in 2 s: ${now[i].in - was[i].in} in and ${now[i].out - was[i].out} out; ${pc.getTransceivers().map((t) => `${t.receiver.track.kind} ${t.currentDirection} of ${t.direction}, sends ${t.sender.track ? `${t.sender.track.readyState}${t.sender.track.enabled ? '' : ' off'}` : 'nothing'}`).join('; ')}; ptime ${(/a=ptime:(\d+)/.exec(pc.remoteDescription?.sdp ?? '') ?? [])[1] ?? 'none'}`);
});
/** Written down each second, for a story that fails: the packets each connection sends and gets, and what keeps them from going. */
const record = (p) => p.evaluate(() => {
  window.__flow = []; const was = new WeakMap(); const last = new Map();
  setInterval(async () => {
    const line = [];
    for (const [i, pc] of window.__pcs.entries()) {
      if (pc.connectionState === 'closed') continue;
      const o = { voice: 0, picture: 0, heard: 0, frames: 0, road: '' }; let level = '';
      (await pc.getStats()).forEach((r) => {
        if (r.type === 'outbound-rtp') { o[r.kind === 'audio' ? 'voice' : 'picture'] += r.packetsSent; if (r.kind === 'video') o.frames += r.framesEncoded || 0; if (r.kind === 'audio') level = `${r.active ? '' : 'not active '}${r.targetBitrate ?? ''}`; }
        if (r.type === 'inbound-rtp' && r.kind === 'audio') o.heard += r.packetsReceived;
        if (r.type === 'transport') o.road = r.dtlsState; if (r.type === 'candidate-pair' && r.nominated) o.road += ` ${r.state} ${Math.round((r.availableOutgoingBitrate || 0) / 1000)}k lost on the way out ${r.packetsDiscardedOnSend ?? 0}`;
      });
      const b = was.get(pc) ?? o; was.set(pc, o);
      const enc = pc.getSenders().map((s) => `${s.track?.kind ?? 'nothing'}:${(s.getParameters().encodings ?? []).map((e) => `${e.active ? '' : 'off '}${e.maxBitrate ?? ''}`).join('+') || 'no encodings'}`).join(' ');
      // Not said again while nothing changes: a story is long.
      const now = `${pc.connectionState} ${o.voice > b.voice} ${o.picture > b.picture} ${o.heard > b.heard} ${enc}`; if (last.get(i) === now) continue; last.set(i, now);
      line.push(`#${i} ${pc.connectionState} sends ${enc}; voice ${o.voice - b.voice} (${level}) picture ${o.picture - b.picture} of ${o.frames - b.frames} heard ${o.heard - b.heard} ${o.road}`);
    }
    if (line.length) window.__flow.push([Date.now(), line.join(' | ')]);
  }, 1000);
}).catch(() => {});
/** MEASURE=P1,P6: no situations, only numbers (scripts/ui/call-measures.mjs). */
if (process.env.MEASURE) {
  if (!mailNow) { await bench.browser.close(); bench = await open(400); } // sealed, as calls are
  const hands = { ringing, answer, until, listen, heard, since, losePath }; const all = {}; const run = process.env.WHAT === 'return' ? measureReturn : measureCall;
  for (const kind of kinds) for (const p of process.env.MEASURE.split(',')) {
    const rows = (all[`${kind} ${p}`] = []); let failed = 0;
    for (let i = 0; i < TIMES; i++) {
      try { await tidy(bench.pages); rows.push(await run(hands, road, PROFILES[p], kind, bench.pages)); console.log(`${kind} ${p} ${i + 1}: ${JSON.stringify(rows.at(-1))}`); }
      catch (e) { failed += 1; console.log(`${kind} ${p} ${i + 1}: FAILED ${String(e).split('\n')[0].slice(0, 200)}`); road.ana.use(null); road.bruno.use(null); errors.push(...bench.errors); await bench.browser.close(); bench = await open(400); }
    }
    console.log(`== ${kind} ${p} [middle, worst]: ${JSON.stringify({ ...summary(rows), failed })}`); save(out, `measures-${process.env.WHAT || 'heard'}.json`, all);
  }
  await bench.browser.close(); console.log(`page errors: ${errors.join(' | ') || 'none'}`); process.exit(0);
}
if (process.env.STORM) {
  if (!mailNow) { await bench.browser.close(); bench = await open(400); }
  const dropLine = async (n) => { await lines[n]?.close({ code: 1006 }).catch(() => lines[n].close()); }; const deafen = (n) => { if (sockets[n]) deaf.add(sockets[n]); };
  const hands = { last, arrives, press, dial, connected, showControls, losePath, dropLine, deafen, road, PROFILES, clean: tidyFast }; const all = []; const first = Number(process.env.SEED || 1);
  // SEEDS=38019,38085: these stories, and each of them as many times as STORM says.
  const seeds = process.env.SEEDS ? Array(Number(process.env.STORM)).fill(process.env.SEEDS.split(',').map(Number)).flat() : Array.from({ length: Number(process.env.STORM) }, (_, i) => first + i);
  for (const seed of seeds) {
    for (const p of Object.values(bench.pages)) await record(p);
    let r; try { r = await storm(hands, seed, bench.pages); } catch (e) { r = { ok: false, seed, why: `the bench: ${String(e).split('\n')[0].slice(0, 200)}`, story: [] }; }
    if (bench.errors.length) { r.ok = false; r.why += `; page errors: ${bench.errors.join(' | ')}`; }
    if (!r.ok) for (const [n, p] of Object.entries(bench.pages)) { r[n] = (await since(p, 0).catch(() => [])).slice(-25); r[`${n}Said`] = p.__said.slice(-12); r[`${n}Links`] = await links(p).catch(() => []); r[`${n}Flow`] = await p.evaluate(() => window.__flow).catch(() => []); }
    all.push(r); keep(out, all); console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${seed}: ${r.why}${r.ok ? '' : `\n     ${r.story.join('\n     ')}`}`);
    // What each screen said, and when: the seconds are those of the story.
    const when = (t) => ((t - (r.at ?? 0)) / 1000).toFixed(1);
    if (!r.ok) for (const n of ['ana', 'bruno']) console.log(`     ${n}: ${[...(r[`${n}Links`] ?? []), ...[...(r[n] ?? []).slice(-14), ...(r[`${n}Said`] ?? []), ...(r[`${n}Flow`] ?? []).slice(-60)].sort((a, b) => a[0] - b[0]).map((x) => `${when(x[0])}s ${x[1].slice(0, 330)}`)].join('\n       ')}`);
    // Each story starts from nothing: what one leaves is its own fault, not the next one's.
    road.ana.use(null); road.bruno.use(null); deaf.clear(); gate.shut = false; await bench.browser.close(); bench = await open(400);
  }
  await bench.browser.close(); const bad = all.filter((r) => !r.ok); console.log(`${all.length - bad.length} of ${all.length}; to see again: ${bad.map((r) => r.seed).join(', ') || 'none'}`); process.exit(bad.length ? 1 : 0);
}
for (const kind of kinds) for (const [name, run] of Object.entries(CASES).flatMap((c) => Array(TIMES).fill(c))) {
  if (only.length && !only.some((o) => name.replaceAll(' ', '-').includes(o))) continue;
  let r;
  if (mailNow !== (MAIL[name] ?? MAIL_ALL)) { errors.push(...bench.errors); await bench.browser.close(); mailNow = MAIL[name] ?? MAIL_ALL; bench = await open(mailNow); }
  // PAUSE: what the last call said has arrived everywhere before the next one starts (for a version that mixes them up).
  try { await tidy(bench.pages); await new Promise((ok) => setTimeout(ok, Number(process.env.PAUSE || 0))); r = await run(bench.pages, kind); } catch (e) { r = { ok: false, why: String(e).split('\n')[0].slice(0, 300), fresh: true }; }
  if (!r) continue;
  if (!r.ok) for (const [n, p] of Object.entries(bench.pages)) {
    const file = `${kind}-${name.replaceAll(' ', '-')}-${n}`;
    await p.screenshot({ path: path.join(out, file + '.png') }).catch(() => {});
    const rows = await since(p, 0).catch(() => []); fs.writeFileSync(path.join(out, file + '.json'), JSON.stringify(rows, null, 1));
    console.log([...rows.slice(-10), ...p.__said.slice(-5)].sort((a, b) => a[0] - b[0]).map((x) => `     ${n} ${x[0] % 1e7} ${x[1].slice(0, 110)}`).join('\n'));
  }
  results.push({ kind, name, ok: r.ok, why: r.why });
  console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${kind}: ${name} — ${r.why}`);
  if (r.fresh) { errors.push(...bench.errors); await bench.browser.close(); bench = await open(mailNow); }
}
errors.push(...bench.errors);
const failed = results.filter((r) => !r.ok).length;
fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify({ delay: DELAY, results, errors }, null, 1));
console.log(`${results.length - failed} of ${results.length}; page errors: ${errors.length ? errors.join(' | ') : 'none'}`);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Calls between two people (${DELAY} ms per hop)\n\n| Call | Case | Result |\n|---|---|---|\n${results.map((r) => `| ${r.kind} | ${r.name} | ${r.ok ? 'ok' : 'FAILED'}: ${r.why.replaceAll('|', '/')} |`).join('\n')}\n`);
await bench.browser.close();
process.exit(failed || errors.length ? 1 : 0);
