/**
 * A server of one's own, whole, as `./ledgerchat install` leaves it: people come in through its public door with the code of the app and
 * the real engine, write to each other, and its owner looks after it with `./ledgerchat`. Nothing is played here but the browser.
 *
 *   SELFHOST=https://chat.example.test NODE_EXTRA_CA_CERTS=ca.crt WIRE_BIN=wire/engine/target/release npx vitest run test/selfhost --retry=0
 *
 * The server is on this machine, empty and by invitation (.github/workflows/selfhost.yml). Without SELFHOST nothing runs.
 */
import { execFile } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { generatePrivateKey, privateKeyToAccount, type PrivateKeyAccount } from 'viem/accounts';
import WebSocket from 'ws';
import { signInMessage } from '@/lib/connect/sign-in-message';
import { siweWithAccount } from '@/lib/g8/passkeyAccount';
import { wireClient } from '@/lib/wire/client';
import { comeIn, Runner, type Socket } from '@/lib/wire/runner';
import { NativeCore } from '../wire/native';

const h = vi.hoisted(() => ({ open: null as any }));
vi.mock('@/lib/wire/open', () => ({ openWire: (...a: unknown[]) => h.open(...a), makeRoom: async () => 0 }));

const AT = process.env.SELFHOST ?? '', HOST = AT && new URL(AT).host;
const BIN = process.env.WIRE_BIN ?? path.resolve('wire/engine/target/release');
const ends: (() => void)[] = [];
const owner = async (...a: string[]) => (await promisify(execFile)('selfhost/ledgerchat', a, { env: { ...process.env, LEDGERCHAT_LANG: 'en' }, maxBuffer: 1 << 26 })).stdout.trim();

/** A browser, as far as the server can tell: its cookies, and the page it asks from. */
class Browser {
  private jar = new Map<string, { value: string; path: string }>();
  readonly fetch = async (url: RequestInfo | URL, o: RequestInit = {}): Promise<Response> => {
    const u = new URL(String(url), AT), headers = new Headers(o.headers);
    headers.set('origin', AT);
    headers.set('cookie', [...this.jar].filter(([, c]) => u.pathname.startsWith(c.path)).map(([k, c]) => `${k}=${c.value}`).join('; '));
    const res = await fetch(u, { ...o, headers, redirect: 'manual' });
    for (const line of res.headers.getSetCookie()) {
      const [pair, ...rest] = line.split(';'), i = pair.indexOf('='), dead = /max-age=0|1970/i.test(line);
      if (dead) this.jar.delete(pair.slice(0, i));
      else this.jar.set(pair.slice(0, i), { value: pair.slice(i + 1), path: /path=([^;]+)/i.exec(rest.join(';'))?.[1] ?? '/' });
    }
    return res;
  };
  post = (url: string, body?: unknown) => this.fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}) });
  signIn = (account: PrivateKeyAccount, domain = HOST) => siweWithAccount(account, { fetch: this.fetch as typeof fetch, domain, origin: `https://${domain}`, buildMessage: signInMessage });
  open = async (link: string) => (await this.post('/api/server/invite', { code: new URLSearchParams(new URL(link).hash.slice(1)).get('invite') })).status;
}
interface Person { wallet: PrivateKeyAccount; address: string; browser: Browser; chat: typeof import('@/lib/xmtp/client'); client: any; heard: any[]; signed: number }
async function talks(wallet: PrivateKeyAccount, browser: Browser): Promise<Person> {
  const p = { wallet, address: wallet.address.toLowerCase(), browser, heard: [], signed: 0 } as unknown as Person;
  h.open = async (signer: any) => {
    const sign = async (t: string) => { p.signed++; return signer.signMessage(t); };
    const core = await NativeCore.open(await signer.getAddress());
    const link = new Runner({
      core, sign, connect: () => new WebSocket(`wss://${HOST}/wire`, { origin: AT }) as unknown as Socket,
      token: async () => { const r = await browser.post('/api/wire/token'); if (!r.ok) throw new Error(`token ${r.status}`); return (await r.json()).token; },
    });
    link.start(); await comeIn(link);
    const client = await wireClient({ link, sign });
    ends.push(() => { client.close(); core.end(); });
    return client;
  };
  vi.resetModules();
  p.chat = await import('@/lib/xmtp/client');
  p.client = await p.chat.getXMTPClient({ getAddress: async () => wallet.address, signMessage: async (m) => wallet.signMessage({ message: m as string }) });
  const stop = new AbortController(); ends.push(() => stop.abort());
  void (async () => { for await (const m of p.chat.streamMessages(p.client, stop.signal)) p.heard.push(m); })().catch(() => {});
  return p;
}
async function soon(look: () => boolean, ms = 60_000): Promise<number> {
  const t = Date.now();
  while (!look()) { if (Date.now() - t > ms) throw new Error('it did not come'); await new Promise((r) => setTimeout(r, 20)); }
  return Date.now() - t;
}
const heard = (p: Person, text: string) => p.heard.filter((m) => m.content === text).length;

describe.skipIf(!AT || !existsSync(path.join(BIN, 'wire-app-host')))('a server of one\'s own', { timeout: 300_000 }, () => {
  const [ana, ben, eve] = [1, 2, 3].map(() => privateKeyToAccount(generatePrivateKey()));
  const [atAna, atBen, atEve] = [new Browser(), new Browser(), new Browser()];
  let a: Person, b: Person;
  afterAll(() => ends.forEach((f) => { try { f(); } catch { /* it was over */ } }));
  vi.stubEnv('NEXT_PUBLIC_WIRE', 'on'); vi.stubEnv('NEXT_PUBLIC_WIRE_URL', `wss://${HOST}/wire`);

  it('nobody comes in without an invitation, and one is for one', async () => {
    expect(await atAna.signIn(ana)).toMatchObject({ ok: false, status: 403, detail: 'server_invite' });
    expect((await atAna.post('/api/wire/token')).status).toBe(401);
    const link = await owner('invite');
    expect([await atAna.open(link), await atEve.open(link)]).toEqual([200, 200]); // opening it takes nothing
    expect(await atAna.signIn(ana)).toMatchObject({ ok: true });
    expect(await atEve.signIn(eve)).toMatchObject({ ok: false, status: 403, error: expect.stringContaining('already used') });
    expect(await atEve.open(`${AT}/server#invite=made.up`)).toBe(403);
    expect(await atBen.open(await owner('invite', '--people', '2', '--days', '1'))).toBe(200);
    expect(await atBen.signIn(ben)).toMatchObject({ ok: true });
  });
  it('a signature made for ledgerchat.org opens nothing here', async () => {
    expect(await new Browser().signIn(ana, 'ledgerchat.org')).toMatchObject({ ok: false, status: 401 });
  });
  it('who has an account comes back without one', async () => {
    expect(await new Browser().signIn(ana)).toMatchObject({ ok: true });
  });

  it('two people write to each other, sealed, through its door', async () => {
    [a, b] = [await talks(ana, atAna), await talks(ben, atBen)];
    expect([a.signed, b.signed]).toEqual([1, 1]);
    await new Promise((r) => setTimeout(r, 1_000)); // until both are listening
    await a.chat.sendMessage(a.client, b.address, 'the first one here', a.address);
    await soon(() => heard(b, 'the first one here') === 1);
    await b.chat.sendMessage(b.client, a.address, 'and the answer', b.address);
    await soon(() => heard(a, 'and the answer') === 1);
    const waits: number[] = [];
    for (let i = 0; i < 20; i++) { const t = Date.now(); await a.chat.sendMessage(a.client, b.address, `number ${i}`, a.address); await soon(() => heard(b, `number ${i}`) === 1); waits.push(Date.now() - t); }
    waits.sort((x, y) => x - y);
    console.log(`twenty messages, from the function that sends to the other person: half in ${waits[9]} ms or less, the slowest ${waits[19]} ms`);
    expect(waits[18]).toBeLessThan(1_500);
  });
  it('the server keeps nothing of them that can be read', async () => {
    const dump = await promisify(execFile)('docker', ['exec', 'ledgerchat-postgres-1', 'sh', '-c', 'pg_dump -U postgres wire; pg_dump -U postgres app'], { maxBuffer: 1 << 28 });
    expect(dump.stdout).toContain('CREATE TABLE');
    expect(dump.stdout.toLowerCase()).toContain(a.address.slice(2)); // it does know who has an account
    for (const text of ['the first one here', 'and the answer', 'number 7']) for (const as of [text, Buffer.from(text).toString('hex'), Buffer.from(text).toString('base64').replace(/=+$/, '')]) expect(dump.stdout.includes(as), as).toBe(false);
  });
  it('a sealed file goes and comes back the same, only for who has signed in', async () => {
    const bytes = randomBytes(3 << 20), up = await atAna.fetch('/api/chat/attachments', { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: bytes });
    expect(up.status).toBe(200);
    const { url } = await up.json(), back = await atBen.fetch(url);
    expect([back.status, createHash('sha256').update(Buffer.from(await back.arrayBuffer())).digest('hex')]).toEqual([200, createHash('sha256').update(bytes).digest('hex')]);
    expect((await atEve.fetch('/api/chat/attachments', { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: bytes })).status).toBe(401);
    (globalThis as any).file = url;
  });
  it('the relay of the calls is its own, and only for who has signed in', async () => {
    const own = await (await atAna.fetch('/api/calls/ice')).json();
    expect(JSON.stringify(own.iceServers)).toMatch(new RegExp(`stun:${HOST}:3478.*turn:${HOST}:3478`));
    expect((await atEve.fetch('/api/calls/ice')).status).toBe(401);
    const relay = await (await fetch(`${AT}/v0/info`)).json();
    expect(relay.capabilities).toEqual({ turn: false, signalling: true, blobs: false, push: true });
  });

  it('the message server starts again, and what was written meanwhile arrives, once', async () => {
    const back = owner('restart', 'wire');
    await a.chat.sendMessage(a.client, b.address, 'while it was away', a.address).catch(() => null);
    await back; await soon(() => heard(b, 'while it was away') === 1);
    await new Promise((r) => setTimeout(r, 2_000));
    expect(heard(b, 'while it was away')).toBe(1);
  });
  it('a copy opens, and is whole', async () => {
    expect(existsSync(await owner('backup'))).toBe(true);
    expect(await owner('backup', '--check')).toMatch(/both databases can be put back, 2 accounts and \d+ sealed messages/);
  });
  it('the copy is put back: the accounts, the files and the messages are there, and the ones after it come again by themselves', async () => {
    const copy = await owner('backup'), link = await owner('invite');
    await a.chat.sendMessage(a.client, b.address, 'after the copy', a.address); await soon(() => heard(b, 'after the copy') === 1);
    await owner('restore', copy, '--yes');
    await a.chat.sendMessage(a.client, b.address, 'and life goes on', a.address).catch(() => null);
    console.log(`after putting the copy back, the next message arrived in ${await soon(() => heard(b, 'and life goes on') === 1, 200_000)} ms`);
    await b.chat.sendMessage(b.client, a.address, 'on both sides', b.address); await soon(() => heard(a, 'on both sides') === 1, 120_000);
    expect([heard(b, 'the first one here'), heard(b, 'after the copy')]).toEqual([1, 1]);
    expect((await atBen.fetch((globalThis as any).file)).status).toBe(200);
    expect(await atEve.open(link)).toBe(403); // which ones were used is not in the copy, so the ones that were out end
  });
  it('whoever is put out is out at once, and comes back when they are let in', async () => {
    await owner('members', 'remove', b.address, '--yes');
    // Asked at once, when the app has just started: 401 if his session is known to be over, 403 if only the account is known to be closed.
    for (let i = 0; i < 5; i++) expect([401, 403]).toContain((await atBen.post('/api/wire/token')).status);
    expect(await atBen.signIn(ben)).toMatchObject({ ok: false, status: 403, detail: 'server_closed' });
    expect(await owner('members')).toMatch(new RegExp(`${b.address} .* closed`));
    await owner('members', 'readmit', b.address);
    // A session made in the same second as the end of the others would count as one of them.
    await new Promise((r) => setTimeout(r, 1_100));
    expect(await atBen.signIn(ben)).toMatchObject({ ok: true });
    expect((await atBen.post('/api/wire/token')).status).toBe(200);
  });
});
