#!/usr/bin/env node
/**
 * Two people in the browser, on a server of one's own that is running (selfhost/README.md): each opens the link of an invitation, makes an
 * account with a passkey, and they write to each other. Nothing of the server is played, and neither page asks anybody else for anything.
 *
 *   node scripts/selfhost/two-people.mjs <https://chat.example.test> <invitation of ana> <invitation of ben> <outDir>
 *
 * The passkeys are of Chromium's virtual authenticator, PRF included, so this is Chromium only. The certificate may be of the server's own
 * authority. PLAYWRIGHT=/path/to/playwright-core and CHROME=/path/to/chrome when they are not where they usually are.
 *
 * ENGINE=folder/of/wire-app-host is for a computer that cannot make WebAssembly: the app is the same, and its engine is the same code as a
 * program (scripts/wire/two-people.mjs does it too). It proves everything but the file that a browser downloads.
 *
 * SPEED=1 also measures how fast the chat feels (scripts/perf/chat-speed.mjs).
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { threeAtOnce } from './three-at-once.mjs';

const [base, inviteAna, inviteBen, outDir = 'selfhost-two-people'] = process.argv.slice(2);
if (!inviteBen) { console.error('two-people.mjs <address> <invitation> <invitation> [folder]'); process.exit(1); }
const host = new URL(base).hostname, out = path.resolve(outDir), ENGINE = process.env.ENGINE;
fs.mkdirSync(out, { recursive: true });
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright').then((m) => m.default ?? m);

let failed = 0;
const lines = [];
const check = (name, ok, detail = '') => { if (!ok) failed++; const l = `${ok ? 'ok  ' : 'FAIL'} ${name}${detail === '' ? '' : `  (${detail})`}`; lines.push(l); console.log(l); };
const ends = [];

/** The engine as a program for each database, behind a script with the shape of the WebAssembly one (ENGINE). */
const SHIM = `
const ask = (m) => { const x = new XMLHttpRequest(); x.open('POST', '/__engine', false); x.send(JSON.stringify(m)); const r = JSON.parse(x.responseText); if (r.error) throw new Error(r.error); return r.ok; };
const hex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join(''), un = (s) => Uint8Array.from(s.match(/../g) ?? [], (x) => parseInt(x, 16));
export default async () => {};
export class Disk { static async open() { return new Disk(); } forget(name) { ask({ do: 'forget', name }); } free() {} }
export class Wire {
  constructor(disk, name, key, address) { this.db = name; this.do('open', { address: hex(address) }); }
  do(what, more = {}) { return ask({ do: what, name_of_db: this.db, ...more }); }
  opened(token) { this.do('opened', { token }); } closed() { this.do('closed'); }
  received(b, now) { this.do('received', { bytes: hex(b), now }); }
  outgoing(now) { return this.do('outgoing', { now }).map(un); }
  wakeAt() { return this.do('wakeAt') ?? undefined; } news() { return JSON.stringify(this.do('news')); }
  signed(s, at) { this.do('signed', { signature: hex(s), at }); }
  call(name, args, now) { return JSON.stringify(this.do('call', { name, args: JSON.parse(args), now })); }
  free() { this.do('free'); }
}`;
function engines(who) {
  const running = new Map();
  ends.push(() => running.forEach((e) => e.end()));
  return async ({ name_of_db: db, ...m }) => {
    const file = path.join(out, `${who}-${String(db ?? m.name).slice(0, 12)}.db`);
    if (m.do === 'forget') { fs.rmSync(file, { force: true }); return { ok: null }; }
    if (m.do === 'free') { running.get(db)?.end(); running.delete(db); return { ok: null }; }
    if (m.do === 'open') {
      running.get(db)?.end();
      const p = spawn(path.join(ENGINE, 'wire-app-host'), { stdio: ['pipe', 'pipe', 'inherit'] }), waiting = [];
      createInterface({ input: p.stdout }).on('line', (l) => waiting.shift()?.(JSON.parse(l)));
      running.set(db, { ask: (x) => new Promise((ok) => { waiting.push(ok); p.stdin.write(`${JSON.stringify(x)}\n`); }), end: () => p.kill() });
    }
    const e = running.get(db);
    if (!e) return { error: 'nothing is open' };
    const { ok, error } = await e.ask(m.do === 'open' ? { ...m, db: file } : m);
    return error ? { error } : { ok: ok ?? null };
  };
}

const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--no-sandbox', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required', '--mute-audio', ...(process.env.CHROME_ARGS?.split(' ') ?? [])] });
ends.push(() => browser.close());
const outside = new Set(), errors = [];
/** The connections of the calls, to look at them from outside: which servers they were told of, and whether sound arrives. */
const watchCalls = () => {
  const Real = window.RTCPeerConnection; window.__calls = [];
  // PeerJS opens one with its public servers in it only to see what the browser can do, and closes it: without a description it asks nobody.
  window.RTCPeerConnection = class extends Real {
    constructor(c, ...r) { super(c, ...r); this.__servers = (c?.iceServers ?? []).flatMap((s) => s.urls); }
    setLocalDescription(...a) { if (!window.__calls.some((x) => x.pc === this)) window.__calls.push({ pc: this, servers: this.__servers }); return super.setLocalDescription(...a); }
  };
};
const calls = (p) => p.page.evaluate(async () => {
  const servers = window.__calls.flatMap((c) => c.servers); let heard = 0;
  for (const { pc } of window.__calls) for (const x of (await pc.getStats()).values()) if (x.type === 'inbound-rtp' && x.kind === 'audio') heard += x.packetsReceived;
  return { servers, heard };
});

async function person(name, invitation, phone) {
  const ctx = await browser.newContext({ locale: 'en-US', ignoreHTTPSErrors: true, ...(ENGINE ? { serviceWorkers: 'block' } : {}),
    ...(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 900 } }) });
  if (ENGINE) {
    const engine = engines(name);
    await ctx.route(/\/wire\/[^/]+\/[^/]+\.js$/, (r) => r.fulfill({ contentType: 'text/javascript', body: SHIM }));
    await ctx.route('**/__engine', async (r) => r.fulfill({ json: await engine(JSON.parse(r.request().postData())) }).catch(() => {}));
  }
  await ctx.addInitScript(watchCalls);
  const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page), p = { name, page, phone };
  ctx.on('request', (r) => { const u = new URL(r.url()); if (/^(https?|wss?):$/.test(u.protocol) && u.hostname !== host) outside.add(u.hostname); });
  page.on('websocket', (w) => { if (new URL(w.url()).hostname !== host) outside.add(new URL(w.url()).hostname); });
  page.on('pageerror', (e) => errors.push(`${name}: ${String(e?.stack ?? e).slice(0, 300)}`));
  page.on('console', (m) => fs.appendFileSync(path.join(out, 'console.txt'), `${name} ${m.type()} ${m.text().slice(0, 400)}\n`));
  await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', ctap2Version: 'ctap2_1', transport: 'internal', hasResidentKey: true, hasUserVerification: true, hasPrf: true, isUserVerified: true, automaticPresenceSimulation: true } });
  p.shot = (what) => page.screenshot({ path: path.join(out, `${what}-${name}.png`) }).catch(() => {});
  await page.goto(invitation, { waitUntil: 'load', timeout: 60_000 });
  await page.waitForURL('**/connect*', { timeout: 30_000 });
  const create = page.getByRole('button', { name: 'Create my account', exact: true }).first();
  await create.waitFor({ timeout: 60_000 }); await page.waitForTimeout(1_500);
  await create.click();
  await page.waitForURL((u) => u.pathname === '/chat', { timeout: 60_000 });
  p.address = await page.evaluate(() => JSON.parse(localStorage.getItem('system_session_v2') ?? '{}').wallet?.toLowerCase());
  return p;
}
const box = (p) => p.page.getByRole('textbox', { name: 'Message', exact: true }).first();
const bubble = (p, text) => p.page.locator('[id^="msg-"]').filter({ hasText: text });
const sees = (p, text, ms = 60_000) => bubble(p, text).filter({ visible: true }).first().waitFor({ timeout: ms }).then(() => true, () => false);
/** On a computer, Enter. On a phone Enter is another line, and it is sent with the button. */
const send = (p) => (p.phone ? p.page.getByRole('button', { name: 'Send message', exact: true }).first().click({ timeout: 10_000 }) : box(p).press('Enter'));
/** The app gives the text back when the other person has not finished coming in: it is sent again, as anybody would. */
async function write(p, text) {
  await box(p).fill(text);
  for (let i = 0; i < 10; i++) {
    await send(p); await p.page.waitForTimeout(2_500);
    if ((await box(p).inputValue()) !== text) return;
  }
}
const chatWith = (p, other) => p.page.goto(`${base}/chat?to=${other.address}`, { waitUntil: 'domcontentloaded', timeout: 120_000 });
/** The windows that greet somebody new, on top of everything. */
async function past(p) {
  for (const n of ['Start using Ledger Chat', 'Not now', 'Skip', 'Later']) await p.page.getByRole('button', { name: n, exact: true }).first().click({ timeout: 2_500 }).catch(() => {});
}

const people = [];
try {
  const ana = await person('ana', inviteAna, false); people.push(ana);
  const ben = await person('ben', inviteBen, true); people.push(ben);
  check('each one opens an invitation, makes a passkey and is in the chat', /^0x[0-9a-f]{40}$/.test(ana.address) && /^0x[0-9a-f]{40}$/.test(ben.address) && ana.address !== ben.address);
  await ana.shot('1-in'); await ben.shot('1-in');
  await past(ana); await past(ben);
  await Promise.all([chatWith(ana, ben), chatWith(ben, ana)]);
  for (const p of people) { await box(p).waitFor({ timeout: 120_000 }); await past(p); }
  await write(ana, 'hello from Ana, on our own server');
  check('Ben sees what Ana writes', await sees(ben, 'hello from Ana, on our own server'));
  await write(ben, 'and hello from Ben, on his phone');
  check('Ana sees what Ben answers', await sees(ana, 'and hello from Ben, on his phone'));
  await ana.shot('2-talk'); await ben.shot('2-talk');

  const waits = [];
  for (let i = 0; i < 5; i++) {
    await ana.page.waitForTimeout(2_100); // the app holds back whoever sends more than five in ten seconds
    const text = `message number ${i} on its way`, t = Date.now();
    await box(ana).fill(text); await send(ana);
    if (await sees(ben, text, 20_000)) waits.push(Date.now() - t);
  }
  waits.sort((a, b) => a - b);
  check('five in a row arrive while they are looked at', waits.length === 5, `half in less than ${waits[2]} ms, the slowest ${waits.at(-1)} ms, both on this computer`);

  // A phone that opens the app again shows the list of chats first.
  await ben.page.reload({ waitUntil: 'domcontentloaded' });
  await ben.page.getByText('message number 4 on its way').first().waitFor({ timeout: 120_000 });
  await ben.shot('3-list');
  await chatWith(ben, ana);
  await box(ben).waitFor({ timeout: 120_000 });
  check('Ben opens the app again and everything is there', (await sees(ben, 'hello from Ana, on our own server')) && (await sees(ben, 'message number 4 on its way')));
  await write(ana, 'still here?');
  check('and it goes on', await sees(ben, 'still here?'));

  // How fast it feels, only where it is asked for (.github/workflows/chat-speed.yml): it takes a few minutes.
  if (process.env.SPEED) {
    const { chatSpeed } = await import('../perf/chat-speed.mjs');
    await chatSpeed({ ana, ben, base, box, send, check, out });
    await Promise.all([chatWith(ana, ben), chatWith(ben, ana)]);
    for (const p of people) await box(p).waitFor({ timeout: 120_000 });
  }
  await ben.shot('3-again');

  // A file, sealed on Ana's computer and opened on Ben's phone.
  const file = path.join(out, 'sent.bin'), bytes = Buffer.from(Array.from({ length: 300_000 }, (_, i) => (i * 7919) % 251));
  fs.writeFileSync(file, bytes);
  await ana.page.locator('input[type="file"].hidden:not([accept]):not([multiple])').first().setInputFiles(file);
  await ana.page.waitForTimeout(3_000); await ana.shot('4-file');
  const arrived = await sees(ben, 'sent.bin', 60_000);
  check('a file that Ana sends reaches Ben', arrived); await ben.shot('4-file');

  // A call: it rings, is answered, and each one hears the other.
  await ana.page.getByRole('button', { name: 'Voice call', exact: true }).first().click();
  await ben.page.getByRole('button', { name: 'Answer', exact: true }).first().click({ timeout: 40_000 });
  let sound = [];
  for (let i = 0; i < 30 && !(sound.length && sound.every((c) => c.heard > 50)); i++) { await ana.page.waitForTimeout(1_000); sound = await Promise.all([ana, ben].map(calls)); }
  await ana.shot('5-call'); await ben.shot('5-call');
  check('Ana calls, Ben answers, and the sound goes both ways', sound.every((c) => c.heard > 50), sound.map((c) => `${c.heard} packets`).join(', '));
  const told = [...new Set(sound.flatMap((c) => c.servers))];
  check('the call only knows the relays of this server', told.length > 0 && told.every((u) => u.split(':')[1] === host), told.join(' '));
  await ana.page.getByRole('button', { name: 'End call', exact: true }).first().click({ timeout: 10_000 });

  // The server of the calls of three people or more, from three pages: Ana's, Ben's and another one of Ana.
  const again = await ana.page.context().newPage(); await again.goto(`${base}/docs/calls`, { waitUntil: 'load' });
  await threeAtOnce([ana.page, ben.page, again], check); await again.close();

  for (const [page, words] of [['/wallet', null], ['/docs/terms', 'This server']]) {
    const other = await ana.page.context().newPage();
    await other.goto(`${base}${page}`, { waitUntil: 'load' });
    check(`${page} leads to what this server has`, words ? await other.getByRole('heading', { name: words }).isVisible() : new URL(other.url()).pathname === '/chat', new URL(other.url()).pathname);
    await other.close();
  }
  check('nothing was asked of any other server', outside.size === 0, [...outside].join(', '));
  check('no error in the pages', errors.length === 0, errors.slice(0, 3).join(' | '));
  // Last, because each try is an error in the page. Something of ours, or put into it, wants to send something to another server.
  const stopped = await ana.page.evaluate(async () => {
    const seen = new Set(), there = 'outside.example';
    document.addEventListener('securitypolicyviolation', (e) => { if (e.disposition === 'enforce') seen.add(e.effectiveDirective); });
    await fetch(`https://${there}/`).catch(() => {});
    try { new WebSocket(`wss://${there}/`); } catch { /* some browsers throw */ }
    navigator.sendBeacon(`https://${there}/`, 'x'); new Image().src = `https://${there}/x.png`;
    const f = document.createElement('iframe'); f.src = `https://${there}/`; document.body.append(f);
    await new Promise((r) => setTimeout(r, 1_000)); f.remove();
    return [...seen].sort();
  });
  check('the browser lets the page talk to this server alone', ['connect-src', 'frame-src', 'img-src'].every((d) => stopped.includes(d)), stopped.join(', '));
  // They take their policy from their own files, and the one of the messages has their key.
  const running = await Promise.all(ana.page.workers().map((w) => w.evaluate(async () => {
    const seen = []; self.addEventListener('securitypolicyviolation', (e) => { if (e.disposition === 'enforce') seen.push(e.effectiveDirective); });
    await fetch('https://outside.example/').catch(() => {}); await new Promise((r) => setTimeout(r, 500));
    return { at: self.location.pathname.split('/').pop(), stopped: seen.includes('connect-src') };
  })));
  check('and so do the programs that it leaves running', running.length > 0 && running.every((w) => w.stopped), running.map((w) => `${w.at} ${w.stopped}`).join(', '));
} catch (e) {
  check('it got to the end', false, String(e?.stack ?? e).slice(0, 900));
  for (const p of people) { await p.shot('error'); console.log(`--- ${p.name} ${p.page.url()}\n${(await p.page.evaluate(() => document.body.innerText).catch(() => '')).replace(/\n+/g, ' / ').slice(0, 1000)}`); }
} finally {
  fs.writeFileSync(path.join(out, 'steps.txt'), `${lines.join('\n')}\n`);
  for (const end of ends.reverse()) await Promise.resolve(end()).catch(() => {});
}
process.exit(failed ? 1 : 0);
