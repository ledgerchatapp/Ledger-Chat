#!/usr/bin/env node
/**
 * lib/wire in a real browser, as the app loads it: the engine in WebAssembly in its worker, the encrypted database in the
 * private files, the key that does not leave the browser, and several windows. The server is the real service (`wire-door`).
 *
 *   BROWSER=chromium|firefox|webkit ENGINE=folder/with/the/wasm WIRE_BIN=folder/of/wire-door node test/wire/page/run.mjs
 */
import { spawn } from 'node:child_process';
import http from 'node:http';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { WebSocketServer } from 'ws';

const here = fileURLToPath(new URL('.', import.meta.url));
const root = resolve(here, '../../..');
const ENGINE = resolve(process.env.ENGINE ?? join(root, 'wire/engine/browser/pkg'));
const BIN = resolve(process.env.WIRE_BIN ?? join(root, 'wire/engine/target/release'));
const name = process.env.BROWSER ?? 'chromium';
const playwright = await import('playwright');

// ---- The page, as a bundler makes it --------------------------------------------------------------------------------------
const out = await mkdtemp(join(tmpdir(), 'wire-page-'));
const common = {
  bundle: true, format: 'esm', target: 'es2022', outdir: out, alias: { '@': root }, logLevel: 'error',
  plugins: [{
    name: 'engine',
    setup(b) {
      // The one just built, and not the one that the app serves today.
      b.onResolve({ filter: /\/engine-version$/ }, () => ({ path: 'engine-version', namespace: 'here' }));
      b.onLoad({ filter: /.*/, namespace: 'here' }, () => ({ contents: "export const ENGINE_PATH = '/engine';" }));
    },
  }],
};
await build({ ...common, entryPoints: { page: join(here, 'page.ts') } });
await build({ ...common, entryPoints: { worker: join(root, 'lib/wire/worker.ts') } });

// ---- The site and the server ------------------------------------------------------------------------------------------------
const CSP = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; connect-src 'self' ws:";
const files = { '/': [null, 'text/html'], '/page.js': [join(out, 'page.js'), 'text/javascript'], '/worker.ts': [join(out, 'worker.js'), 'text/javascript'],
  '/engine/wire_wasm.js': [join(ENGINE, 'wire_wasm.js'), 'text/javascript'], '/engine/wire_wasm_bg.wasm': [join(ENGINE, 'wire_wasm_bg.wasm'), 'application/wasm'] };
// The history of an invented person, as the old SDK left it (scripts/wire/old-history.mjs --fixture).
const FIXTURE = join(root, 'test/fixtures/wire/old-xmtp.db.gz');
const old = JSON.parse(await readFile(`${FIXTURE}.json`, 'utf8'));
/** Puts the file where the old SDK has its own, with the name in the first bytes. Only a worker can write there in Safari. */
const OLD_FILES = `onmessage = async ({ data }) => {
  const root = await navigator.storage.getDirectory();
  const dir = await (await root.getDirectoryHandle('.opfs-libxmtp-metadata', { create: true })).getDirectoryHandle('.opaque', { create: true });
  if (data.put) {
    const h = await (await dir.getFileHandle('0', { create: true })).createSyncAccessHandle();
    h.write(new TextEncoder().encode(data.put + '\\0'), { at: 0 });
    h.write(new Uint8Array(await (await fetch('/old.db')).arrayBuffer()), { at: 4096 });
    h.flush(); h.close();
  }
  const all = [];
  for await (const h of dir.values()) all.push(Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await (await h.getFile()).arrayBuffer())), (x) => x.toString(16)).join(''));
  postMessage(all.sort().join());
};`;
let tokens = 0;
const site = http.createServer(async (req, res) => {
  const path = new URL(req.url, 'http://x').pathname;
  if (path === '/api/wire/token' && req.method === 'POST') { tokens++; res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ token: 't', expiresAt: 0 })); return; }
  if (path === '/old-files.js') { res.writeHead(200, { 'content-type': 'text/javascript', 'content-security-policy': CSP }).end(OLD_FILES); return; }
  if (path === '/old.db') { res.writeHead(200).end(gunzipSync(await readFile(FIXTURE))); return; }
  const f = files[path];
  if (!f) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': f[1], 'content-security-policy': CSP });
  res.end(f[0] ? await readFile(f[0]) : '<!doctype html><meta charset="utf-8"><title>wire</title><script type="module" src="/page.js"></script>');
});
await new Promise((r) => site.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${site.address().port}/`;

const door = spawn(join(BIN, 'wire-door'), ['log'], { stdio: ['pipe', 'pipe', 'inherit'] });
const answers = [];
createInterface({ input: door.stdout }).on('line', (l) => answers.shift()?.(JSON.parse(l)));
const sockets = new Map();
let n = 0;
const ask = (q) => new Promise((r) => { answers.push(r); door.stdin.write(`${JSON.stringify(q)}\n`); });
const say = async (q) => { for (const [c, bytes] of await ask(q)) { const s = sockets.get(c); if (bytes === null) s?.close(); else s?.send(Buffer.from(bytes, 'hex')); } };
new WebSocketServer({ server: site, path: '/wire' }).on('connection', (s) => {
  const c = ++n;
  sockets.set(c, s);
  s.on('message', (b) => void say({ do: 'bytes', c, bytes: Buffer.from(b).toString('hex') }));
  s.on('close', () => { sockets.delete(c); void ask({ do: 'close', c }); });
  void say({ do: 'open', c });
});

// ---- Two people, each in their own browser --------------------------------------------------------------------------------
const profiles = [];
async function browserOf(profile) {
  const context = await playwright[name].launchPersistentContext(profile);
  const tab = async () => {
    const page = await context.newPage();
    page.on('console', (m) => console.error(`[page] ${m.text()}`));
    page.on('pageerror', (e) => console.error(`[page] ${e}`));
    await page.goto(url);
    await page.waitForFunction(() => !!window.api);
    const call = (f, ...args) => page.evaluate(([f, args]) => window.api[f](...args), [f, args]);
    return { page, call };
  };
  return { context, tab };
}
async function newProfile() { const p = await mkdtemp(join(tmpdir(), 'wire-profile-')); profiles.push(p); return p; }
const until = async (look, good, ms = 30_000) => {
  const end = Date.now() + ms;
  for (;;) {
    const v = await look();
    if (good(v) || Date.now() > end) return v;
    await new Promise((r) => setTimeout(r, 50));
  }
};
const key = () => `0x${randomBytes(32).toString('hex')}`;
const wrong = [];
const table = {};
const expect = (what, is, wanted) => { if (JSON.stringify(is) !== JSON.stringify(wanted)) wrong.push(`${what}: ${JSON.stringify(is)?.slice(0, 300)} and not ${JSON.stringify(wanted)?.slice(0, 300)}`); };
const PHRASE = 'the heron waits by the blue gate at a quarter past nine';
let version = '';

try {
  const [home, work] = [await newProfile(), await newProfile()];
  const [keyA, keyB] = [key(), key()];
  let ana = await browserOf(home);
  version = ana.context.browser()?.version() ?? '';
  const ben = await browserOf(work);
  const one = await ana.tab();
  expect('a window that is not private keeps files', await one.call('filesOpen'), true);
  // A private one of Safari does not, and the app has to say that and not «try again». In the others it changes with the version.
  const closed = await playwright[name].launch(), hidden = await closed.newPage();
  await hidden.goto(url); await hidden.waitForFunction(() => !!window.api);
  const keeps = await hidden.evaluate(() => window.api.filesOpen());
  table['a private window keeps files'] = keeps ? 'yes' : 'no';
  if (name === 'webkit') expect('a private window of Safari keeps files', keeps, false);
  await closed.close();
  const his = await ben.tab();
  const [a, b] = [await one.call('open', keyA), await his.call('open', keyB)];
  table['first time, with its signature (ms)'] = a.ms;
  expect('signatures to come in', a.signed, 1);

  const first = [PHRASE, ...Array.from({ length: 20 }, (_, i) => `n${i}`)];
  table['each message, until the server has it (ms)'] = await one.call('send', b.address, first);
  expect('what came, live', await until(() => his.call('heard'), (t) => t.length >= 21), first);

  // A second window of the same person: the same device, and nothing to sign.
  const two = await ana.tab();
  const second = await two.call('open', keyA);
  table['a second window (ms)'] = second.ms;
  expect('signatures of the second window', second.signed, 0);
  expect('device of the second window', second.device, a.device);
  // The first one goes while the second one writes.
  const many = Array.from({ length: 20 }, (_, i) => `w${i}`);
  const writing = two.call('write', b.address, many);
  await one.page.close();
  await writing;
  const all = [...first, ...many].sort();
  expect('what came when the window with the engine closed', (await until(() => his.call('texts', a.address), (t) => t.length >= 41)).sort(), all);

  // Every connection dies, and what is written meanwhile goes once.
  sockets.forEach((s) => s.terminate());
  await two.call('write', b.address, ['after the cut']);
  all.push('after the cut');
  expect('what came after a cut', (await until(() => his.call('texts', a.address), (t) => t.length >= 42)).sort(), all.sort());

  // The whole browser closes without warning, and is opened again another day.
  await ana.context.close();
  ana = await browserOf(home);
  const later = await ana.tab();
  const back = await later.call('open', keyA);
  table['opening again (ms)'] = back.ms;
  expect('signatures to open again', back.signed, 0);
  expect('device after closing the browser', back.device, a.device);
  expect('what it kept', (await later.call('texts', b.address)).sort(), all);
  expect('the key', await later.call('key'), { kept: 1, canBeTakenOut: false });
  await later.call('close');
  await new Promise((r) => setTimeout(r, 4_000));
  const disk = await later.call('files', PHRASE);
  table['on the disk (bytes)'] = disk.bytes;
  expect('files where what was written can be read', disk.withThePhrase, 0);
  expect('files that look like an open database', disk.likeSqlite, 0);
  if (!(disk.bytes > 100_000)) wrong.push('there is nothing in the files: the search looked at nothing');

  // The browser threw the key away and not the files. Nobody can open them: the person comes in again as a new device.
  await later.call('loseTheKey');
  await later.page.close();
  const anew = await ana.tab();
  const again = await anew.call('open', keyA);
  expect('signatures without the key', again.signed, 1);
  if (again.device === a.device) wrong.push('without its key it is the same device');
  await until(() => anew.call('settled').then(() => true, () => false), (x) => x);
  await until(() => anew.call('inside', b.address), (x) => x);
  await his.call('send', a.address, ['welcome back']);
  expect('what the new device reads', await until(() => anew.call('texts', b.address), (t) => t.includes('welcome back')), ['welcome back']);
  await ana.context.close();
  await ben.context.close();

  // Somebody who comes from the old network, with their files there.
  const leo = await browserOf(await newProfile());
  const before = await leo.tab();
  const digest = await before.call('leaveOld', 'xmtp-production-old.db3');
  await before.page.close();
  const moved = await leo.tab();
  const from = Date.now();
  await moved.call('open', `0x${'1a'.repeat(32)}`);
  const theirs = old.read.filter((m) => m.text !== null).map((m) => m.id).sort();
  const brought = await until(() => moved.call('old'), (x) => x.messages >= theirs.length);
  table['with the history of before (ms)'] = Date.now() - from;
  expect('the messages of before, by their names', brought.names, theirs);
  expect('the conversations of before', brought.conversations, 5);
  await moved.call('close');
  await new Promise((r) => setTimeout(r, 4_000));
  expect('the old files afterwards', await moved.call('oldDigest'), digest);
  // They stay until the person says so. Then they go, and the messages do not.
  await moved.page.close();
  const tidy = await leo.tab();
  await tidy.call('open', `0x${'1a'.repeat(32)}`);
  if (!((await tidy.call('deleteOld')) > 100_000)) wrong.push('the old files were not deleted');
  expect('the old files after deleting them', await tidy.call('oldDigest'), '');
  expect('and the messages of before', (await tidy.call('old')).names, theirs);
  await leo.context.close();
  table['tokens asked for'] = tokens;
} catch (e) {
  wrong.push(`it stopped: ${e?.message ?? e}`);
} finally {
  door.kill();
  site.close();
  await Promise.all([out, ...profiles].map((p) => rm(p, { recursive: true, force: true }).catch(() => {})));
}

console.log(`### The app's own code in ${name} ${version}\n\n| | |\n|---|---:|`);
for (const [k, v] of Object.entries(table)) console.log(`| ${k} | ${v} |`);
if (wrong.length) { console.log(`\n**Failed:**\n${wrong.map((w) => `- ${w}`).join('\n')}`); process.exit(1); }
console.log('\nMessages once each and in order, with windows and connections that close in the middle; nothing readable in our files; and the history of the old network, whole, with its files as they were.');
process.exit(0);
