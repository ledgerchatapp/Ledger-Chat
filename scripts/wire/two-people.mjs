#!/usr/bin/env node
/**
 * Two people in the real chat, over our own network: the screens of the app, its worker and its token, our real message server
 * with its PostgreSQL, and a wallet that signs. Nobody types in the code: they press and write as anybody would.
 *
 *   WIRE_BIN=folder/of/wire-server WIRE_DATABASE_URL=... node scripts/wire/two-people.mjs <http://localhost:3100> <outDir>
 *
 * The app is built with NEXT_PUBLIC_WIRE=on and NEXT_PUBLIC_WIRE_URL=wss://localhost:3443/wire, and is started with
 * KEYS/private.jwk.json as WIRE_JWT_PRIVATE_JWK (scripts/wire/new-key.mjs). See the job "app" of .github/workflows/wire.yml.
 *
 * LIVE=wss://wire.ledgerchat.org/ tries what is deployed: a test copy of the app (docs/wire/COPIA_DE_PRUEBA.md) and the server on
 * Railway, over the internet. Nothing is started here, and the people are two new ones with keys made on the spot.
 *
 * DEV=1 is for working on this without a database nor WebAssembly: `next dev`, the answers of our web server played here, and
 * the same engine as a program (wire-app-host) behind the worker. It proves the screens, and not what is played.
 */
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { importJWK, SignJWT } from 'jose';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { newKey } from './new-key.mjs';

const base = process.argv[2] || 'http://localhost:3100', out = path.resolve(process.argv[3] || 'wire-two-people');
const DEV = process.env.DEV === '1', LIVE = process.env.LIVE ? new URL(process.env.LIVE) : null;
const BIN = path.resolve(process.env.WIRE_BIN || 'wire/engine/target/release');
const TLS_PORT = 3443, PORT = 3444;
fs.mkdirSync(out, { recursive: true });
const playwright = await import(process.env.PLAYWRIGHT_CORE || 'playwright').then((m) => m.default ?? m);

const steps = [];
let failed = false;
const check = (name, ok, detail = '') => { steps.push({ name, ok, detail }); if (!ok) failed = true; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail === '' ? '' : `  (${detail})`}`); };
const ends = [];

// ---- Our message server, behind TLS as in production ---------------------------------------------------------------------
const roads = new Set();
let shut = false, secret = null, proxy;
/** Nobody can reach the message server, and those who were there are cut off. */
const network = (up) => { shut = !up; if (shut) for (const s of roads) s.destroy(); };
const join = (one, other) => {
  roads.add(one);
  const end = () => { roads.delete(one); one.destroy(); other.destroy(); };
  for (const s of [one, other]) { s.on('error', end); s.on('close', end); }
  one.pipe(other).pipe(one);
};
/** The server is far away: the browser goes out through here, and here is where the way to it is cut. The rest stays open. */
async function aWayOut() {
  const out = http.createServer((_, r) => r.writeHead(405).end());
  out.on('connect', (req, socket) => {
    const [host, port] = req.url.split(':');
    if (shut && host === LIVE.hostname) { socket.destroy(); return; }
    const to = net.connect(Number(port), host, () => { socket.write('HTTP/1.1 200 OK\r\n\r\n'); if (host === LIVE.hostname) join(socket, to); else socket.pipe(to).pipe(socket); });
    for (const s of [socket, to]) s.on('error', () => { socket.destroy(); to.destroy(); });
  });
  await new Promise((ok) => { out.listen(0, '127.0.0.1', ok); });
  ends.push(() => out.close());
  proxy = { server: `http://127.0.0.1:${out.address().port}` };
}
async function ourServer() {
  const keys = process.env.KEYS;
  let open;
  if (keys) open = JSON.parse(fs.readFileSync(path.join(keys, 'public.jwks.json'), 'utf8'));
  else ({ secret, open } = await newKey());
  const wire = spawn(path.join(BIN, 'wire-server'), {
    stdio: ['ignore', 'pipe', 'inherit'],
    env: { ...process.env, WIRE_TOKEN_KEYS: JSON.stringify(open), WIRE_ORIGINS: new URL(base).origin, WIRE_LISTEN: `127.0.0.1:${PORT}`, WIRE_INSIDE: '127.0.0.1:19464' },
  });
  ends.push(() => wire.kill());
  const log = fs.createWriteStream(path.join(out, 'wire-server.log'));
  wire.stdout.pipe(log);
  await new Promise((ok, no) => { wire.stdout.on('data', (d) => { if (String(d).includes('ready')) ok(); }); wire.on('exit', (c) => no(new Error(`the message server stopped: ${c}`))); });
  const pem = fs.mkdtempSync(path.join(out, 'tls-'));
  execFileSync('openssl', ['req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1', '-nodes', '-days', '2', '-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost', '-keyout', `${pem}/k`, '-out', `${pem}/c`], { stdio: 'ignore' });
  const tls = https.createServer({ key: fs.readFileSync(`${pem}/k`), cert: fs.readFileSync(`${pem}/c`) });
  fs.rmSync(pem, { recursive: true });
  tls.on('upgrade', (req, socket, head) => {
    if (shut) { socket.destroy(); return; }
    const to = net.connect(PORT, '127.0.0.1', () => {
      to.write(`GET / HTTP/1.1\r\n${Object.entries(req.headers).map(([k, v]) => `${k}: ${v}`).join('\r\n')}\r\n\r\n`);
      to.write(head);
      join(socket, to);
    });
    to.on('error', () => socket.destroy());
  });
  await new Promise((ok) => { tls.listen(TLS_PORT, '127.0.0.1', ok); });
  ends.push(() => tls.close());
}
await (LIVE ? aWayOut() : ourServer());

// ---- The people --------------------------------------------------------------------------------------------------------------
class Wallet {
  constructor(key) { this.account = privateKeyToAccount(key); this.address = this.account.address; this.signed = []; this.granted = DEV; }
  async ask({ method, params = [] }) {
    switch (method) {
      case 'eth_chainId': return '0x1';
      case 'net_version': return '1';
      case 'eth_accounts': return this.granted ? [this.address] : [];
      case 'eth_requestAccounts': this.granted = true; return [this.address];
      case 'wallet_requestPermissions': this.granted = true; // falls through
      case 'wallet_getPermissions': return !this.granted ? [] : [{ parentCapability: 'eth_accounts', caveats: [{ type: 'restrictReturnedAccounts', value: [this.address] }] }];
      case 'wallet_revokePermissions': case 'wallet_switchEthereumChain': return null;
      case 'personal_sign': {
        const text = Buffer.from(String(params[0]).slice(2), 'hex').toString('utf8');
        this.signed.push(text);
        return this.account.signMessage({ message: text });
      }
      default: return { __error: { code: 4200, message: `Not supported in this test: ${method}` } };
    }
  }
}
const injected = () => {
  const provider = {
    isMetaMask: true,
    request: async (a) => { const r = await window.__wallet(a); if (r && r.__error) throw Object.assign(new Error(r.__error.message), { code: r.__error.code }); return r; },
    on: () => provider, removeListener: () => provider,
  };
  window.ethereum = provider;
  const info = Object.freeze({ uuid: '8e7c0a52-3c0b-4f0c-9d53-0d9b0a5e7c11', name: 'MetaMask', icon: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>', rdns: 'io.metamask' });
  const announce = () => window.dispatchEvent(new CustomEvent('eip6963:announceProvider', { detail: Object.freeze({ info, provider }) }));
  window.addEventListener('eip6963:requestProvider', announce);
  announce();
};
/** What signing in leaves in the browser, only where it is played. */
const signedIn = ({ address }) => {
  try {
    localStorage.setItem('system_session_v2', JSON.stringify({ wallet: address, exp: Date.now() + 9e9 }));
    sessionStorage.setItem('system_wallet_addr', address);
    sessionStorage.setItem('portfolio_unlocked', 'true');
    const ts = Date.now(), token = 'two-people', text = `${token}:${ts}:ledger_enclave`;
    let h = 0; for (let i = 0; i < text.length; i++) h = ((h << 5) - h + text.charCodeAt(i)) | 0;
    for (const st of [localStorage, sessionStorage]) {
      st.setItem('__enclave_clearance_v2__', 'granted'); st.setItem('ledger_enclave_clearance', token);
      st.setItem('ledger_enclave_ts', String(ts)); st.setItem('__enclave_fp__', Math.abs(h).toString(36));
      st.setItem('ledger_pin_configured', 'true');
    }
    localStorage.setItem('wagmi.recentConnectorId', '"io.metamask"');
    localStorage.setItem('wagmi.store', JSON.stringify({ state: { connections: { __type: 'Map', value: [['one', { accounts: [address], chainId: 1, connector: { id: 'io.metamask', name: 'MetaMask', type: 'injected', uid: 'one' } }]] }, chainId: 1, current: 'one' }, version: 2 }));
  } catch { /* storage of about:blank */ }
};
const past = ({ address }) => { try { localStorage.setItem(`ledger_onboarded_${address}`, 'true'); localStorage.setItem('ledger_onboarded_global', 'true'); localStorage.setItem(`hl.eth-access-notice.v1:${address}`, new Date().toISOString().slice(0, 10)); } catch { /* about:blank */ } };

/** The engine as a program for each database, behind a script that has the shape of the WebAssembly one (DEV). */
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
  const start = (name) => {
    const p = spawn(path.join(BIN, 'wire-app-host'), { stdio: ['pipe', 'pipe', 'inherit'] }), waiting = [];
    createInterface({ input: p.stdout }).on('line', (l) => waiting.shift()?.(JSON.parse(l)));
    const e = { ask: (m) => new Promise((ok) => { waiting.push(ok); p.stdin.write(`${JSON.stringify(m)}\n`); }), end: () => p.kill() };
    running.set(name, e);
    return e;
  };
  ends.push(() => running.forEach((e) => e.end()));
  return async ({ name_of_db: db, ...m }) => {
    const file = path.join(out, `${who}-${String(db ?? m.name).slice(0, 12)}.db`);
    if (m.do === 'forget') { fs.rmSync(file, { force: true }); return { ok: null }; }
    if (m.do === 'free') { running.get(db)?.end(); running.delete(db); return { ok: null }; }
    const e = m.do === 'open' ? (running.get(db)?.end(), start(db)) : running.get(db);
    if (!e) return { error: 'nothing is open' };
    const { ok, error } = await e.ask(m.do === 'open' ? { ...m, db: file } : m);
    return error ? { error } : { ok: ok ?? null };
  };
}
const sign = async (address) => {
  const { wireAccount } = await import('../../lib/wire/account.ts');
  const iat = Math.floor(Date.now() / 1000);
  return new SignJWT({ acc: wireAccount(address) }).setProtectedHeader({ alg: 'ES256', kid: secret.kid }).setIssuer('https://ledgerchat.org').setAudience('wire').setIssuedAt(iat).setExpirationTime(iat + 600).sign(await importJWK(secret, 'ES256'));
};

// Safari's engine gives private files, where our engine keeps the messages, only to a profile that is kept on disk, and on a Mac all its
// profiles share them. So with BROWSER=webkit Ana is in it, and Ben, whom she writes to, is in Chromium.
const SAFARI = process.env.BROWSER === 'webkit';
const browser = await playwright[SAFARI ? 'chromium' : process.env.BROWSER || 'chromium'].launch({ executablePath: process.env.CHROMIUM || undefined, proxy });
ends.push(() => browser.close());
/** A browser of their own for each person. */
async function home(name, options) {
  if (!SAFARI || name !== 'ana') return browser.newContext(options);
  const kept = fs.mkdtempSync(path.join(os.tmpdir(), 'two-people-'));
  const ctx = await playwright.webkit.launchPersistentContext(kept, { ...options, proxy });
  ends.push(() => ctx.close());
  return ctx;
}
const errors = [];
/** How each browser says that it stopped asking for something because the page was left. */
const LEFT = /^(net::ERR_ABORTED|NS_BINDING_ABORTED|.*cancell?ed)$/i;

async function person(name) {
  const wallet = new Wallet(generatePrivateKey());
  const address = wallet.address.toLowerCase();
  const ctx = await home(name, { viewport: { width: 1280, height: 900 }, locale: 'en-US', ignoreHTTPSErrors: !LIVE });
  await ctx.exposeFunction('__wallet', (a) => wallet.ask(a));
  await ctx.addInitScript(injected);
  await ctx.addInitScript(past, { address });
  // Nothing leaves this computer, or, when what is tried is far away, nothing goes anywhere else.
  const near = LIVE ? [new URL(base).hostname, LIVE.hostname] : ['localhost', '127.0.0.1'];
  await ctx.route((u) => u.protocol.startsWith('http') && !near.includes(u.hostname), (r) => r.abort());
  if (DEV) {
    await ctx.addInitScript(signedIn, { address });
    await ctx.addCookies([{ name: 'system_handshake', value: address, url: base }]);
    const engine = engines(name);
    await ctx.route('**/wire/none/*', (r) => r.fulfill({ contentType: 'text/javascript', body: SHIM }));
    await ctx.route('**/__engine', async (r) => r.fulfill({ json: await engine(JSON.parse(r.request().postData())) }).catch(() => {}));
    await ctx.route('**/api/**', async (r) => {
      const u = new URL(r.request().url()).pathname;
      const json = u === '/api/wire/token' ? { token: await sign(address), expiresAt: 0 }
        : u.startsWith('/api/auth/session') ? { user: { address, walletAddress: address, isZkVerified: true }, authenticated: true, address, walletAddress: address }
        : u.startsWith('/api/auth/enclave-pin') ? { hasPin: true, configured: true }
        : u.startsWith('/api/personhood/status') ? { verified: true, since: '2026-12-01T00:00:00Z', name } : {};
      return r.fulfill({ json }).catch(() => {});
    });
  }
  const page = await ctx.newPage();
  const p = { name, address, wallet, ctx, page };
  const listen = (pg) => {
    // The other hosts are closed on purpose, and what a library says of that is not ours. Of our own, nothing may fail.
    pg.on('pageerror', (e) => { if (!/^TypeError: (Failed to fetch|NetworkError when attempting to fetch resource\.?|Load failed)$/.test(String(e))) errors.push(`${name}: ${String(e?.stack ?? e).slice(0, 300)}`); });
    pg.on('requestfailed', (r) => { const why = r.failure()?.errorText; if (r.url().startsWith(base) && !LEFT.test(why ?? '')) errors.push(`${name}: ${why} ${r.url()}`); });
    pg.on('console', (m) => fs.appendFileSync(path.join(out, 'console.txt'), `${name} ${m.type()} ${m.text().slice(0, 400)}\n`));
  };
  listen(page);
  p.listen = listen;
  p.shot = async (what) => p.page.screenshot({ path: path.join(out, `${what}-${name}.png`) }).catch(() => {});
  if (!DEV) {
    await page.goto(`${base}/connect?wallet=1&redirect=/chat`, { waitUntil: 'domcontentloaded', timeout: 60_000 });
    await page.getByRole('button', { name: /^MetaMask/ }).click({ timeout: 60_000 });
    await page.waitForURL((u) => u.pathname === '/chat', { timeout: 60_000 });
  }
  return p;
}
/** Far away, the app can still be on its way to a page of its own when this one is asked for, and the browser drops one of the two. It is asked again. */
const chatWith = async (p, other) => {
  for (let i = 0; ; i++) {
    try { await p.page.goto(`${base}/chat?to=${other.address}`, { timeout: 280_000, waitUntil: 'domcontentloaded' }); return; } catch (e) {
      if (!LIVE || i >= 4 || !/interrupted by another navigation|NS_BINDING_ABORTED|ERR_ABORTED/.test(String(e))) throw e;
      await p.page.waitForTimeout(3_000);
    }
  }
};
const box = (p) => p.page.getByRole('textbox', { name: 'Message', exact: true }).first();
/** If the app gives the text back, as it does when the other person has not finished coming in, it is sent again, as anybody would. */
const write = async (p, text) => {
  await box(p).fill(text);
  for (let i = 0; i < 10; i++) {
    await box(p).press('Enter');
    await p.page.waitForTimeout(3_000);
    if ((await box(p).inputValue()) !== text) return;
  }
};
/** What a person can see in the chat that is open. The time is written in the same bubble, so the text is a part of it. */
const bubble = (p, text) => p.page.locator('[id^="msg-"]').filter({ hasText: text });
const sees = async (p, text, ms = 60_000) => {
  const all = bubble(p, text);
  if (await all.filter({ visible: true }).first().waitFor({ timeout: ms }).then(() => true, () => false)) return true;
  if (ms > 1_000) console.log(`--- not seen: ${text}\n${JSON.stringify(await all.evaluateAll((l) => l.map((e) => ({ tag: e.tagName, class: e.className, box: e.getBoundingClientRect().toJSON(), in: e.closest('[role],[aria-label],[aria-hidden]')?.outerHTML.slice(0, 160) }))).catch(String))}\n${(await p.page.evaluate(() => document.body.innerText).catch(String)).replace(/\n+/g, ' / ').slice(0, 1500)}`);
  return false;
};
/** The first time, the app greets with a window on top of everything. */
const greeted = (p) => p.page.getByRole('button', { name: 'Start using Ledger Chat' }).click({ timeout: 30_000 }).then(() => true, () => false);

try {
  const [ana, ben] = [await person('ana'), await person('ben')];
  await Promise.all([chatWith(ana, ben), chatWith(ben, ana)]);
  for (const p of [ana, ben]) await box(p).waitFor({ timeout: 240_000 });
  for (const p of [ana, ben]) await greeted(p);
  await ana.shot('1-open'); await ben.shot('1-open');
  const wired = await new Promise((ok) => { const t0 = Date.now(); const i = setInterval(() => { const n = [ana, ben].map((p) => p.wallet.signed.filter((t) => /Let this device read and send my messages/.test(t)).length); if (n.every(Boolean) || Date.now() - t0 > 60_000) { clearInterval(i); ok(n); } }, 100); });
  check('each one signs once, in words that can be read, to let the device in', wired.join() === '1,1', wired.join());

  await write(ana, 'hello from Ana, over our own network');
  check('Ana sees what she wrote', await sees(ana, 'hello from Ana, over our own network'));
  check('Ben sees it, without doing anything', await sees(ben, 'hello from Ana, over our own network'));
  await write(ben, 'and hello from Ben');
  check('and Ana sees the answer', await sees(ana, 'and hello from Ben'));
  await ana.shot('2-talk'); await ben.shot('2-talk');

  // How long a message takes, from the key that sends it until the other person has it in front.
  const waits = [], missing = [];
  for (let i = 0; i < 10; i++) {
    // The app itself holds back whoever sends more than five in ten seconds, says so, and leaves the text in the box.
    await ana.page.waitForTimeout(2_100);
    const text = `message number ${i} on its way`, t = Date.now();
    await box(ana).fill(text);
    await box(ana).press('Enter');
    if (await sees(ben, text, 20_000)) waits.push(Date.now() - t);
    // Where it stopped: in the box, on Ana's screen, or on the way.
    else missing.push(`${i}: ${(await box(ana).inputValue()) ? 'still in the box' : (await bubble(ana, text).count()) ? `Ana has it: ${(await bubble(ana, text).first().innerText()).replace(/\s+/g, ' ').slice(0, 80)}` : 'nowhere'}`);
  }
  waits.sort((a, b) => a - b);
  check('ten messages in a row arrive while they are looked at', missing.length === 0, `${missing.join('; ')} half of them in less than ${waits[Math.floor(waits.length / 2)]} ms, the slowest ${waits.at(-1)} ms`);

  // The network goes away while Ana writes, and comes back.
  network(false);
  await write(ana, 'written with no network');
  await ana.page.waitForTimeout(2_500);
  await ana.shot('3-no-network');
  check('it has not reached Ben', !(await sees(ben, 'written with no network', 300)));
  network(true);
  check('and when the network comes back it reaches him by itself', await sees(ben, 'written with no network'));
  await ben.page.waitForTimeout(3_000);
  const times = await bubble(ben, 'written with no network').count();
  check('once', times === 1, `${times} on the screen`);

  // The page closes and opens again: the same device, everything there, nothing to sign.
  const before = ana.wallet.signed.length;
  await ana.page.close();
  ana.page = await ana.ctx.newPage(); ana.listen(ana.page);
  await chatWith(ana, ben);
  const opened = Date.now();
  await box(ana).waitFor({ timeout: 240_000 });
  const all = (await sees(ana, 'hello from Ana, over our own network')) && (await sees(ana, 'and hello from Ben')) && (await sees(ana, 'written with no network'));
  check('Ana opens the app again and everything is there', all, `${Date.now() - opened} ms after the page came`);
  const read = await bubble(ana, 'hello from Ana, over our own network').getByLabel('Read by the other person').first().waitFor({ timeout: 60_000 }).then(() => true, () => false);
  check('with the mark that Ben had read it', read);
  await ana.shot('4-opened');
  check('with nothing to sign', ana.wallet.signed.length === before, `${ana.wallet.signed.length - before} more`);
  await write(ana, 'back again');
  check('and goes on', await sees(ben, 'back again'));
  // Both accounts were made a moment ago, and more than a minute has gone by since their first contact.
  const warned = await Promise.all([ana, ben].map((p) => p.page.getByText('New device on your account').count()));
  check('neither is told of a new device on an account that has only this one', warned.join() === '0,0', warned.join());
  await ana.shot('4-again');

  // A secret chat: what goes in fifteen seconds goes from the chat, from the line of the list and from what this browser keeps.
  const secret = 'the key of the door is 4417';
  await ana.page.getByRole('button', { name: 'Not now' }).click({ timeout: 2_000 }).catch(() => {}); // a sheet that may be over the chat
  await ana.page.getByRole('button', { name: 'More options' }).first().click();
  await ana.page.getByText('Secret chat', { exact: true }).first().click();
  await ana.page.keyboard.press('Escape');
  const both = (p) => p.page.getByText('Secret chat is on for both of you').first();
  check('Ben is told that the chat is secret, and it is for him too', await both(ben).waitFor({ timeout: 30_000 }).then(() => true, () => false));
  await write(ana, secret);
  check('Ben reads what Ana writes in a secret chat', await sees(ben, secret));
  await ana.page.waitForTimeout(18_000);
  /** Everywhere the text could be left, except inside the engine's own store, which is encrypted. */
  const left = (p, words = secret) => p.page.evaluate(async (text) => {
    const where = [];
    if (document.body.innerText.includes(text)) where.push('the screen');
    for (const s of [localStorage, sessionStorage]) for (const k of Object.keys(s)) if (String(s.getItem(k)).includes(text)) where.push(`storage: ${k.slice(0, 40)}`);
    for (const { name } of await indexedDB.databases()) {
      const db = await new Promise((ok) => { const r = indexedDB.open(name); r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); });
      for (const store of db ? [...db.objectStoreNames] : []) {
        const all = await new Promise((ok) => { const r = db.transaction(store).objectStore(store).getAll(); r.onsuccess = () => ok(r.result); r.onerror = () => ok([]); });
        if (all.some((x) => { try { return JSON.stringify(x).includes(text); } catch { return false; } })) where.push(`database: ${name}/${store}`);
      }
      db?.close();
    }
    return where;
  }, words);
  const kept = { ana: await left(ana), ben: await left(ben) };
  check('and after its fifteen seconds it is nowhere, for either of them', !kept.ana.length && !kept.ben.length, JSON.stringify(kept));
  await ana.shot('5-secret'); await ben.shot('5-secret');

  // Ben turned nothing on. Then he goes away, longer than the fifteen seconds: they count from when he reads.
  await write(ben, 'and what Ben writes goes too');
  check('Ana reads what Ben writes in it', await sees(ana, 'and what Ben writes goes too'));
  await ben.page.waitForTimeout(18_000);
  const his = { ana: await left(ana, 'and what Ben writes goes too'), ben: await left(ben, 'and what Ben writes goes too') };
  check('and it goes as well', !his.ana.length && !his.ben.length, JSON.stringify(his));
  await ben.page.close();
  await write(ana, 'read this whenever you come back');
  await ana.page.waitForTimeout(20_000);
  ben.page = await ben.ctx.newPage(); ben.listen(ben.page);
  await chatWith(ben, ana);
  await box(ben).waitFor({ timeout: 240_000 });
  check('whoever opens the chat later than that can read it', await sees(ben, 'read this whenever you come back'));
  await ben.shot('6-late');
  await ben.page.waitForTimeout(18_000);
  const late = { ana: await left(ana, 'read this whenever you come back'), ben: await left(ben, 'read this whenever you come back') };
  check('and then it goes', !late.ana.length && !late.ben.length, JSON.stringify(late));
  await ben.page.getByRole('button', { name: 'Turn off', exact: true }).first().click();
  check('Ben turns it off, and it is off for Ana', await both(ana).waitFor({ state: 'detached', timeout: 30_000 }).then(() => true, () => false));

  // Nothing of XMTP was asked for.
  const said = fs.existsSync(path.join(out, 'console.txt')) ? fs.readFileSync(path.join(out, 'console.txt'), 'utf8') : '';
  check('no error in the pages', errors.length === 0, errors.slice(0, 3).join(' | '));
  check('the console does not speak of the engine of XMTP', !/bindings_wasm|libxmtp|production\.xmtp/i.test(said));
} catch (e) {
  check('it got to the end', false, String(e?.stack ?? e).slice(0, 1200));
  // What each one has on the screen, for whoever only has the log.
  for (const [i, c] of browser.contexts().entries()) for (const pg of c.pages()) {
    await pg.screenshot({ path: path.join(out, `error-${i}.png`) }).catch(() => {});
    console.log(`--- ${pg.url()}\n${(await pg.evaluate(() => document.body.innerText).catch(() => '')).replace(/\n+/g, ' / ').slice(0, 1200)}`);
  }
  const said = fs.existsSync(path.join(out, 'console.txt')) ? fs.readFileSync(path.join(out, 'console.txt'), 'utf8').split('\n').filter((l) => /XMTP|wire|error/i.test(l)) : [];
  console.log(`--- console\n${said.slice(-25).join('\n')}`);
} finally {
  fs.writeFileSync(path.join(out, 'steps.json'), JSON.stringify(steps, null, 1));
  for (const end of ends.reverse()) await Promise.resolve(end()).catch(() => {});
}
// Again, and last: a log is read from the end.
for (const s of steps.filter((x) => !x.ok)) console.log(`FAIL ${s.name}  (${s.detail})`);
process.exit(failed ? 1 : 0);
