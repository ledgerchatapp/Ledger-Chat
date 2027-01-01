// Ledger Chat's own network, the parts that need no engine: its files on the disk, who has them, the permission to come in,
// and following the chat from one network to the other. The whole of it, with the real engine and the real service, is in
// test/wire/agent.test.ts of the Ledger Chat repository.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Bridge } from '../src/bridge.js';
import { CredentialUnavailableError } from '../src/credentials.js';
import { AutoTransport, makeTransport } from '../src/transports.js';
import { checkEngine, openEngine } from '../src/wire/engine.js';
import { lockFolder, withFiles } from '../src/wire/files.js';
import { WireTokenSource, chatIsOnWire, serverUrl } from '../src/wire/token.js';
import { WireTransport } from '../src/wire/transport.js';
import { FakeTransport } from './helpers.js';

const tmp = () => mkdtempSync(join(tmpdir(), 'wire-'));

test('files: what a browser gives a page, on the disk, and gone from this process afterwards', async () => {
  const folder = tmp();
  const [handle] = await withFiles(folder, async () => {
    assert.ok(globalThis instanceof DedicatedWorkerGlobalScope);
    const root = await navigator.storage.getDirectory();
    const dir = await root.getDirectoryHandle('.wire', { create: true });
    await assert.rejects(root.getDirectoryHandle('other'), { name: 'NotFoundError' });
    await assert.rejects(dir.getFileHandle('x'), { name: 'NotFoundError' });
    await assert.rejects(dir.getFileHandle('../x', { create: true }), TypeError);
    const file = await dir.getFileHandle('a', { create: true });
    const h = await file.createSyncAccessHandle();
    await assert.rejects(file.createSyncAccessHandle(), { name: 'NoModificationAllowedError' });
    const names = [];
    for await (const [n, e] of dir.entries()) names.push([n, e.kind]);
    assert.deepEqual(names, [['a', 'file']]);
    return h;
  });
  assert.equal(typeof DedicatedWorkerGlobalScope, 'undefined');
  assert.equal(navigator.storage, undefined);
  // It goes on working after those names are gone.
  assert.equal(handle.write(new Uint8Array([1, 2, 3, 4]), { at: 4096 }), 4);
  handle.flush();
  assert.equal(handle.getSize(), 4100);
  const into = new Uint8Array(8);
  assert.equal(handle.read(into, { at: 4098 }), 2);
  assert.deepEqual([...into.slice(0, 2)], [3, 4]);
  handle.truncate(10);
  assert.equal(handle.getSize(), 10);
  handle.close();
  handle.close();
  if (process.platform !== 'win32') assert.equal(statSync(join(folder, '.wire/a')).mode & 0o077, 0, 'only this user reads it');
});

test('files: closing them all lets another engine of this process open them, also after one that did not open', async () => {
  const folder = tmp();
  const take = async () => (await (await navigator.storage.getDirectory()).getFileHandle('a', { create: true })).createSyncAccessHandle();
  const [, close] = await withFiles(folder, take);
  await assert.rejects(withFiles(folder, take), { name: 'NoModificationAllowedError' });
  close();
  await assert.rejects(withFiles(folder, async () => { await take(); throw new Error('no'); }), /^Error: no$/);
  (await withFiles(folder, take))[1]();
});

test('one process has the files; a dead one, or one from before the computer started again, does not keep them', () => {
  const folder = tmp(), file = join(folder, 'owner.json');
  const free = lockFolder(folder);
  assert.throws(() => lockFolder(folder), (e) => e.inUse === true);
  free();
  assert.ok(!existsSync(file));
  const start = () => 1_000_000_000_000;
  const mark = (o, old = false) => { writeFileSync(file, JSON.stringify(o)); if (old) utimesSync(file, 1, 1); };
  const take = (o) => { const f = lockFolder(folder, { pid: 7, start, ...o }); assert.equal(JSON.parse(readFileSync(file, 'utf8')).pid, 7); f(); };
  mark({ pid: 99, start: start() }, true);
  assert.throws(() => lockFolder(folder, { pid: 7, start, isAlive: () => true }), /process 99/, 'a program that is stopped for a while is still there');
  take({ isAlive: () => false });
  mark({ pid: 99, start: start() - 86_400_000 });
  assert.throws(() => lockFolder(folder, { pid: 7, start, isAlive: () => true }), /process 99/, 'it wrote a moment ago, whatever the clock says');
  mark({ pid: 99, start: start() - 86_400_000 }, true);
  take({ isAlive: () => true });
  mark({ pid: 7, start: start() });
  take({ isAlive: () => true });
  writeFileSync(file, '{"pid":');
  take({ isAlive: () => true });
});

test('a process that ends badly leaves the files free', () => {
  const folder = tmp();
  const code = `const { lockFolder } = await import(${JSON.stringify(new URL('../src/wire/files.js', import.meta.url).href)}); lockFolder(${JSON.stringify(folder)}); process.kill(process.pid, 'SIGKILL');`;
  spawnSync(process.execPath, ['--input-type=module', '-e', code]);
  assert.ok(existsSync(join(folder, 'owner.json')));
  lockFolder(folder)();
});

/** The shape of what wasm-bindgen writes, and nothing of what it does. */
const FAKE = `let ready = false;
export default async ({ module_or_path }) => { if (module_or_path.length !== 3) throw new Error('no program'); ready = true; };
export class Disk { static async open(f) { if (!ready) throw new Error('not ready'); const d = await (await navigator.storage.getDirectory()).getDirectoryHandle(f, { create: true }); const h = await (await d.getFileHandle('db', { create: true })).createSyncAccessHandle(); return new Disk(h); } constructor(h) { this.h = h; } free() {} }
export class Wire { constructor(d, name, key, address) { if (key.length !== 32 || address.length !== 20) throw new Error('wrong key'); this.d = d; } call(n, a, now) { return JSON.stringify({ n, a: JSON.parse(a), now: now > 0 }); } news() { return '[]'; } wakeAt() {} outgoing() { return []; } free() {} }`;
function place() {
  const dir = tmp();
  writeFileSync(join(dir, 'package.json'), '{"type":"module"}');
  writeFileSync(join(dir, 'wire_wasm.js'), FAKE);
  writeFileSync(join(dir, 'wire_wasm_bg.wasm'), 'abc');
  return pathToFileURL(`${dir}/`);
}

test('the engine opens over those files, closes, and opens again; one that does not open leaves nothing taken', async () => {
  const at = place(), folder = join(tmp(), 'wire');
  const o = { folder, name: 'x.db', key: new Uint8Array(32), address: `0x${'ab'.repeat(20)}`, place: at };
  const first = await openEngine(o);
  assert.deepEqual(first.core.call('me', { b: 1 }), { n: 'me', a: { b: 1 }, now: true });
  assert.equal(first.core.wakeAt(), null);
  await assert.rejects(openEngine(o), (e) => e.inUse === true);
  first.close();
  first.close();
  await assert.rejects(openEngine({ ...o, key: new Uint8Array(3) }), /wrong key/);
  (await openEngine(o)).close();
  assert.equal(await checkEngine(at), true);
  assert.equal(await checkEngine(pathToFileURL(`${tmp()}/`)), false);
  await assert.rejects(openEngine({ ...o, place: pathToFileURL(`${tmp()}/`) }), /without its message engine/);
});

const answers = (status, body) => new WireTokenSource({ appUrl: 'https://app.test', agentKey: 'lca_x', fetchImpl: async (url) => { assert.equal(url, 'https://app.test/api/agents/wire-token'); return { ok: status === 200, status, json: async () => body }; } });
const GOOD = { token: 'a.b.c', expiresAt: 4_000_000_000, url: 'wss://wire.test/' };

test('permission: where to go comes from Ledger Chat, and only an encrypted connection is taken', async () => {
  assert.deepEqual(await answers(200, GOOD).credential(), { token: 'a.b.c', url: 'wss://wire.test/', log: null, expiresAtSeconds: 4_000_000_000n });
  // The key of the log of accounts, whole or not at all: with half of one it would go on without looking.
  const log = 'ab'.repeat(32);
  assert.equal((await answers(200, { ...GOOD, log }).credential()).log, log);
  for (const bad of ['ab', `${log}0`, 'zz'.repeat(32), 7, {}]) await assert.rejects(answers(200, { ...GOOD, log: bad }).credential(), /MALFORMED/);
  for (const url of ['ws://wire.test/', 'https://wire.test/', 'wss://u:p@wire.test/', 'wss://wire.test/?a=1', '', undefined]) await assert.rejects(answers(200, { ...GOOD, url }).credential(), /MALFORMED/);
  assert.equal(serverUrl('ws://localhost:3444/'), 'ws://localhost:3444/');
  await assert.rejects(answers(200, { ...GOOD, token: 'x' }).credential(), /MALFORMED/);
});

test('which network: "not here" is an answer; a revoked agent, a fault or no internet are not', async () => {
  assert.equal(await chatIsOnWire(answers(200, GOOD)), true);
  assert.equal(await chatIsOnWire(answers(404, { error: 'OTHER_NETWORK' })), false);
  assert.equal(await chatIsOnWire(answers(404, null)), false, 'a server from before');
  await assert.rejects(chatIsOnWire(answers(403, { error: 'AGENT_REVOKED' })), /revoked/);
  await assert.rejects(chatIsOnWire(answers(503, { error: 'NOT_CONFIGURED' })), CredentialUnavailableError);
});

test('the agent follows the chat to its new network and back, and stays where it is if the other does not answer', async () => {
  let where = 404, broken = null;
  const made = [];
  const make = async ({ cfg }) => { const t = new FakeTransport(); t.network = cfg.network; if (broken === cfg.network) t.start = async () => { throw new Error('no answer'); }; made.push(t); return t; };
  const tokens = { credential: async () => { if (where !== 200) throw new CredentialUnavailableError(where, 'OTHER_NETWORK'); } };
  const t = new AutoTransport({ cfg: { labsEnv: 'production' }, keyBytes: null, credentials: null, tokens, make });
  const heard = [];
  await t.start((m) => heard.push(m), { since: () => 5 });
  assert.equal(made[0].network, 'labs');
  assert.equal(await t.follow(), false);
  where = 200;
  broken = 'ledger';
  await assert.rejects(t.follow(), /no answer/);
  await t.send('still here', 'k');
  assert.equal(made[0].sent.length, 1);
  broken = null;
  assert.equal(await t.follow(), true);
  const now = made.at(-1);
  assert.deepEqual([now.network, now.startOpts.since(), made[0].stopped], ['ledger', 5, 1]);
  await t.send('from here', 'k2');
  assert.equal(now.sent.length, 1);
  now.fromOwner('hello');
  assert.equal(heard.length, 1);
  where = 503;
  await assert.rejects(t.follow(), CredentialUnavailableError);
  await t.send('and still', 'k3');
  where = 404;
  assert.equal(await t.follow(), true);
  assert.equal(made.at(-1).network, 'labs');
  await t.stop();
  assert.equal(made.at(-1).stopped, 1);
  await assert.rejects(t.send('x'), /Not connected/);
});

test('the network that is chosen is the one used', async () => {
  const cfg = { home: tmp(), appUrl: 'https://app.test', agentKey: 'lca_x', owner: `0x${'ab'.repeat(20)}` };
  assert.ok((await makeTransport({ cfg: { ...cfg, network: 'auto' } })) instanceof AutoTransport);
  assert.ok((await makeTransport({ cfg: { ...cfg, network: 'ledger' }, keyBytes: new Uint8Array(32).fill(1) })) instanceof WireTransport);
});

test('a message that waits for a connection is not sent again, and the program that uses the agent is told so', async () => {
  const t = new FakeTransport();
  let times = 0;
  t.send = async () => { times++; throw Object.assign(new Error('no connection'), { kept: true }); };
  const bridge = new Bridge({ transport: t, agentName: 'A', retryDelayMs: 0 });
  await bridge.start();
  await assert.rejects(bridge.notify({ text: 'hello' }), (e) => e.code === 'SEND_WAITING' && /Do not send it again/.test(e.message));
  assert.equal(times, 1);
  await bridge.stop();
});
