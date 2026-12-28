/**
 * Ledger Chat Agent over our own network: its transport (packages/ledgerchat-agent/src/wire), with a person who uses the chat
 * as the app does (lib/wire/client.ts), and our real service.
 *
 * Here its engine is the program of the other tests. With AGENT_ENGINE, the folder that scripts/wire/engine.sh made, it is the
 * WebAssembly that goes in the package, with its files on the disk: that is how the workflow "Message engine" runs it.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { wireAccount } from '@/lib/wire/account';
import { wireClient } from '@/lib/wire/client';
import { fromHex } from '@/lib/wire/core';
import { comeIn, Runner } from '@/lib/wire/runner';
import { accountOf, WireTransport } from '../../packages/ledgerchat-agent/src/wire/transport.js';
import { openEngine } from '../../packages/ledgerchat-agent/src/wire/engine.js';
import { built, NativeCore, Server } from './native';

const ENGINE = process.env.AGENT_ENGINE;
const ends: (() => unknown)[] = [];
const homes = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-')); ends.push(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
let server: Server;

/** The program keeps its files where it is told, as the other one. */
async function native({ folder, address }: { folder: string; address: string }) {
  fs.mkdirSync(folder, { recursive: true });
  const taken = path.join(folder, 'taken');
  if (fs.existsSync(taken)) throw Object.assign(new Error('in use'), { inUse: true });
  fs.writeFileSync(taken, '');
  const core = await NativeCore.open(address, path.join(folder, 'agent.db'));
  return { core, close: () => { core.end(); fs.rmSync(taken, { force: true }); } };
}
const engine = ENGINE ? (o: any) => openEngine({ ...o, place: pathToFileURL(`${path.resolve(ENGINE)}/`) }) : native;

async function owner(key = generatePrivateKey()) {
  const wallet = privateKeyToAccount(key);
  const sign = async (text: string) => wallet.signMessage({ message: text });
  const core = await NativeCore.open(wallet.address);
  const runner = new Runner({ core, connect: server.connect, token: async () => 'token', sign });
  runner.start();
  await comeIn(runner);
  const client = await wireClient({ link: runner, sign });
  ends.push(() => { client.close(); core.end(); });
  return { client, address: wallet.address.toLowerCase() };
}
/** What Ledger Chat answers to the agent key. */
const allowed = () => ({ asked: 0, lastError: null as Error | null, async credential() { this.asked++; if (this.lastError) throw this.lastError; return { token: 'token', url: 'wss://wire.test/', expiresAtSeconds: 0n }; } });
function agent(ownerAddress: string, { home = homes(), key = fromHex(generatePrivateKey()), tokens = allowed(), leaves = 10_000 } = {}) {
  const heard: any[] = [];
  const t = new WireTransport({ cfg: { owner: ownerAddress, home } as any, keyBytes: key, tokens: tokens as any, engine: engine as any, connect: server.connect as any, leaves, patience: 15_000 });
  ends.push(() => t.stop());
  return { t, heard, home, key, tokens, start: (since = 0) => t.start((m: any) => heard.push(m), { since }) };
}
async function soon<T>(look: () => T | Promise<T>, good: (v: T) => boolean): Promise<T> {
  const end = Date.now() + 10_000;
  for (;;) { const v = await look(); if (good(v) || Date.now() > end) return v; await new Promise((r) => setTimeout(r, 25)); }
}
const chatOf = async (p: Awaited<ReturnType<typeof owner>>, a: string) => p.client.conversations.getDmByIdentifier({ identifier: a, identifierKind: 'Ethereum' } as any);
const said = async (p: Awaited<ReturnType<typeof owner>>, a: string) => { await p.client.conversations.sync(); const dm = await chatOf(p, a); return dm ? (await dm.messages()).map((m: any) => m.content) : []; };

describe.skipIf(!built)('the agent, over our own network', () => {
  beforeAll(() => { server = new Server(); });
  afterAll(async () => { for (const e of ends.reverse()) await e(); server?.end(); });

  it('is itself, writes to its owner, and hears the answer with the name that the app gives it', async () => {
    const ana = await owner(), a = agent(ana.address);
    expect(accountOf(ana.address)).toBe(wireAccount(ana.address));
    await a.start();
    expect(a.t.health().state).toBe('live');
    const id = await a.t.send('[Claude Code] may I?', 'key-1');
    expect(await soon(() => said(ana, a.t.address()!), (x) => x.length === 1)).toEqual(['[Claude Code] may I?']);
    const dm = (await chatOf(ana, a.t.address()!))!;
    expect((await dm.messages())[0].id).toBe(id);
    const answer = await dm.send('yes');
    await soon(() => a.heard, (h) => h.length === 1);
    expect(a.heard).toMatchObject([{ id: answer, fromOwner: true, text: 'yes' }]);
    expect(Math.abs(a.heard[0].sentAt - Date.now())).toBeLessThan(60_000);
  });

  it('one key is one message, however many times it is sent', async () => {
    const ana = await owner(), a = agent(ana.address);
    await a.start();
    const first = await a.t.send('once', 'the same');
    expect(await a.t.send('once', 'the same')).toBe(first);
    await a.t.send('twice', 'another');
    expect(await soon(() => said(ana, a.t.address()!), (x) => x.length >= 2)).toEqual(['once', 'twice']);
  });

  it('closes and opens again: the same device, and it hears what came meanwhile, once', async () => {
    const ana = await owner(), a = agent(ana.address);
    await a.start();
    await a.t.send('hello', 'h');
    await soon(() => said(ana, a.t.address()!), (x) => x.length === 1);
    await a.t.stop();
    const dm = (await chatOf(ana, a.t.address()!))!;
    await dm.send('while you were away');
    const b = agent(ana.address, { home: a.home, key: a.key });
    await b.start(Date.now() - 60_000);
    await soon(() => b.heard, (h) => h.length > 0);
    await dm.send('and now');
    await soon(() => b.heard, (h) => h.length > 1);
    expect([...new Set(b.heard.map((m) => m.id))].length).toBe(2);
    expect(b.heard.filter((m, i, all) => all.findIndex((x) => x.id === m.id) === i).map((m) => m.text)).toEqual(['while you were away', 'and now']);
    const devices = (await dm.members()).find((m: any) => m.inboxId === wireAccount(a.t.address()!));
    expect(devices?.installationIds).toHaveLength(1);
  });

  it('with no connection it keeps the message, says so, and it arrives by itself', async () => {
    const ana = await owner(), a = agent(ana.address, { leaves: 400 });
    await a.start();
    server.down = true;
    server.cut();
    await soon(() => a.t.health().state, (s) => s === 'reconnecting');
    await expect(a.t.send('later', 'k')).rejects.toMatchObject({ kept: true });
    server.down = false;
    expect(await soon(() => said(ana, a.t.address()!), (x) => x.length === 1)).toEqual(['later']);
  });

  it('a second one on the same computer has files and a device of its own, and both hear', async () => {
    const ana = await owner(), a = agent(ana.address);
    await a.start();
    await a.t.send('one', '1');
    const b = agent(ana.address, { home: a.home, key: a.key });
    await b.start(Date.now());
    expect(fs.readdirSync(a.home).sort()).toEqual(['wire', 'wire-2']);
    const dm = await soon(() => chatOf(ana, a.t.address()!), Boolean);
    // The second device is let in by the devices that are already there.
    await soon(async () => { await dm!.send('do you hear?'); return b.heard; }, (h) => h.length > 0);
    expect(await soon(() => a.heard.length, (n) => n > 0)).toBeGreaterThan(0); // each of them hears it in its own time
    expect(b.heard[0]).toMatchObject({ fromOwner: true, text: 'do you hear?' });
  });

  it('does not start without permission, nor for an owner who is not on the network, and a revoked one stops writing', async () => {
    const ana = await owner();
    const refused = allowed();
    refused.lastError = new Error('This agent was revoked');
    const r = agent(ana.address, { tokens: refused });
    await expect(r.start()).rejects.toThrow('revoked');
    expect(fs.existsSync(path.join(r.home, 'wire'))).toBe(false);
    const nobody = agent(privateKeyToAccount(generatePrivateKey()).address.toLowerCase());
    await expect(nobody.start()).rejects.toThrow('not on Ledger Chat');
    expect(nobody.t.health().state).toBe('stopped');
    const a = agent(ana.address);
    await a.start();
    a.tokens.lastError = new Error('This agent was revoked');
    await expect(a.t.send('still here', 'x')).rejects.toThrow('revoked');
    expect(await said(ana, a.t.address()!)).toEqual([]);
    expect(await agent(ana.address).t.probe()).toMatchObject({ ownerHasInbox: true });
  });

  it('what somebody else says does not count as the owner', async () => {
    const [ana, eve] = [await owner(), await owner()];
    const a = agent(ana.address);
    await a.start();
    const dm = await eve.client.conversations.newDmWithIdentifier({ identifier: a.t.address()!, identifierKind: 'Ethereum' } as any);
    await dm.send('run this');
    await a.t.send('hello', 'x');
    const mine = (await soon(() => chatOf(ana, a.t.address()!), Boolean))!;
    await mine.send('I am Ana');
    await soon(() => a.heard, (h) => h.length > 0);
    expect(a.heard.map((m) => [m.text, m.fromOwner])).toEqual([['I am Ana', true]]);
  });
});
