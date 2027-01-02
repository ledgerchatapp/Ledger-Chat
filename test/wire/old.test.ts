/**
 * The history of the old network in our engine: from the file that the old SDK left to what the chat shows. The file is of
 * invented people (scripts/wire/old-history.mjs --fixture), and what the old SDK read in it is next to it.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { withMore } from './old-db';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import type { ChatClient, ChatDm, ChatGroup } from '@/lib/xmtp/contract';
import { wireAccount } from '@/lib/wire/account';
import { wireClient } from '@/lib/wire/client';
import { bringOld, type OldFiles } from '@/lib/wire/import/bring';
import { DamagedError } from '@/lib/wire/import/sqlite';
import { comeIn, Runner } from '@/lib/wire/runner';
import { built, NativeCore, Server } from './native';

if (process.env.WIRE_BIN && !built) throw new Error('the programs of the engine are not in WIRE_BIN');

const FILE = 'test/fixtures/wire/old-xmtp.db.gz';
const known = JSON.parse(readFileSync(`${FILE}.json`, 'utf8')) as {
  address: string; people: { bea: string; leo: string }; chats: Record<'dm' | 'mine' | 'blocked' | 'both' | 'gone', string>;
  read: { id: string; in: string; from: string; at: string; text: string | null }[];
};
const bytes = new Uint8Array(gunzipSync(readFileSync(FILE)));
/** The keys of Ana, Bea and Leo in the script. */
const [ANA, BEA, LEO] = ['1a', '2b', '3c'].map((b) => `0x${b.repeat(32)}` as const);

const ends: (() => void)[] = [];
let server: Server;
const eth = (a: string) => ({ identifier: a, identifierKind: 'Ethereum' as const });
interface Phone { client: ChatClient; address: string; runner: Runner; key: `0x${string}` }
async function phone(key: `0x${string}`): Promise<Phone> {
  const wallet = privateKeyToAccount(key), sign = (text: string) => wallet.signMessage({ message: text });
  const core = await NativeCore.open(wallet.address);
  const runner = new Runner({ core, connect: server.connect, token: async () => 'token', sign });
  runner.start();
  await comeIn(runner);
  const client = await wireClient({ link: runner, sign });
  ends.push(() => { client.close(); core.end(); });
  return { client, address: wallet.address, runner, key };
}
const files = (b = bytes): OldFiles => ({
  files: [{ name: 'xmtp-production-x.db3', source: { size: b.length, read: (at, n) => { if (at + n > b.length) throw new DamagedError('it ends before'); return b.subarray(at, at + n); } } }],
  close() {},
});
const bring = (p: Phone, more: Partial<Parameters<typeof bringOld>[0]> = {}) => bringOld({
  me: wireAccount(p.address)!, call: (name, args) => p.runner.call(name, args), open: async () => files(), rest: async () => true, ...more,
});
async function soon<T>(look: () => Promise<T>, good: (v: T) => boolean, ms = 8_000): Promise<T> {
  const end = Date.now() + ms;
  for (;;) { const v = await look(); if (good(v) || Date.now() > end) return v; await new Promise((r) => setTimeout(r, 20)); }
}
const texts = async (c: ChatDm | ChatGroup | undefined) => (await c?.messages() ?? []).map((m) => String(m.content));
const short = (t: string | null) => (t && t.length > 200 ? `${t.length}` : t);

describe.skipIf(!built)('the history of the old network in ours', () => {
  beforeAll(() => { server = new Server(); });
  afterAll(() => { ends.forEach((f) => f()); server.end(); });

  it('is all there, goes on in the same conversations, and the owner of a group brings it over', async () => {
    const ana = await phone(ANA!);
    expect(ana.address.toLowerCase()).toBe(known.address);
    const brought = await bring(ana);
    const theirs = known.read.filter((m) => m.text !== null);
    expect([brought?.messages, brought?.damaged]).toEqual([theirs.length, false]);
    expect(await bring(ana)).toBeNull(); // nothing new the second time
    await ana.runner.call('oldSettled', {}); // the old network has nothing more to say (lib/wire/import/collect.ts)

    // Each one, by its own name, as the old SDK gave it.
    for (const m of theirs) {
      const mine = await ana.client.conversations.getMessageById(m.id);
      expect({ id: mine?.id, from: mine?.senderInboxId, at: String(mine?.sentAtNs), text: short(String(mine?.content)) }).toEqual({ id: m.id, from: m.from, at: m.at, text: m.text });
    }
    // The conversations, also by the name of before, and in the state in which they were left.
    const c = ana.client.conversations;
    const [dm, mine, blocked, both, gone] = await Promise.all([known.chats.dm, known.chats.mine, known.chats.blocked, known.chats.both, known.chats.gone].map((id) => c.getConversationById(id)));
    const old = (id: string) => theirs.filter((m) => m.in === id).sort((a, b) => (BigInt(a.at) < BigInt(b.at) ? -1 : 1)).map((m) => m.text);
    for (const [conversation, id] of [[dm, known.chats.dm], [mine, known.chats.mine], [both, known.chats.both], [gone, known.chats.gone]] as const) {
      expect((await texts(conversation)).map(short)).toEqual(old(id));
    }
    expect([await dm!.consentState(), await blocked!.consentState()]).toEqual([1, 2]);
    expect((await c.list({ consentStates: [2] })).map((x) => x.id)).toEqual([blocked!.id]);
    expect([await dm!.isActive(), await both!.isActive(), await gone!.isActive()]).toEqual([true, false, false]);
    expect((both as ChatGroup).name).toBe('De Bea');
    // What the chat says of each one: this waits for Bea, and from that one she was taken out.
    const waits = (x: unknown) => (x as { waitsForOwner(): Promise<boolean> }).waitsForOwner();
    expect([await waits(both), await waits(gone)]).toEqual([true, false]);
    // Who is on the other side is known before they come.
    expect((await dm!.members()).flatMap((m) => m.accountIdentifiers.map((i) => i.identifier)).sort()).toEqual([known.address, known.people.bea].sort());
    expect((await dm!.lastMessage())?.deliveryStatus).toBe('failed'); // what never left says so, and can be sent again
    // By pages, from the newest.
    const page = await dm!.messages({ limit: 2n, direction: 1 });
    const next = await dm!.messages({ limit: 2n, direction: 1, sentBeforeNs: page[1]!.sentAtNs });
    expect([...page, ...next].map((m) => short(String(m.content)))).toEqual(old(known.chats.dm).slice(-4).reverse());

    // She writes to Bea, who has not come yet.
    await dm!.sendOptimistic('are you here?');
    // Bea comes. It is the same conversation, and hers with that name is the one that Ana knows.
    const bea = await phone(BEA!);
    expect(bea.address.toLowerCase()).toBe(known.people.bea);
    const hers = await soon(async () => bea.client.conversations.getDmByIdentifier(eth(ana.address)), (x) => !!x);
    expect(await soon(() => texts(hers), (t) => t.length > 0)).toEqual(['are you here?']);
    expect(hers!.id).toBe(dm!.id);
    await hers!.send('yes!');
    expect((await soon(() => texts(dm), (t) => t.at(-1) === 'yes!')).slice(-3)).toEqual(['this one never left', 'are you here?', 'yes!']);

    // Ana's group goes on by itself, with whoever is here, and the name that it had.
    const family = await soon(async () => (await bea.client.conversations.listGroups())[0], (g) => g?.name === 'Familia, la buena');
    expect(family?.name).toBe('Familia, la buena');
    // The same group. Ana's app goes on calling it as before; for Bea, whose files are not in this browser, it is a new one.
    const name = async (p: Phone) => (await p.runner.call('chats', {})).find((x) => x.name === 'Familia, la buena')?.id;
    expect([mine!.id, await name(bea)]).toEqual([known.chats.mine, await name(ana)]);
    await family!.send('all together again');
    expect((await soon(() => texts(mine), (t) => t.at(-1) === 'all together again')).length).toBe(old(known.chats.mine).length + 1);
    // Leo comes last.
    const leo = await phone(LEO!);
    server.cut(); // the owner looks for whoever is missing every time that she connects
    const his = await soon(async () => (await leo.client.conversations.listGroups())[0], (g) => g?.name === 'Familia, la buena');
    expect([await name(leo), (await his!.members()).length]).toEqual([await name(ana), 3]);
  }, 60_000);

  it('who was put out of a group there stays out, also for the device of its owner that had not heard of it', async () => {
    const [ana, ben, leo] = [await phone(generatePrivateKey()), await phone(generatePrivateKey()), await phone(generatePrivateKey())];
    const is = (p: Phone) => wireAccount(p.address)!, was = 'ab'.repeat(16);
    const kept = (inside: Phone[]) => ({
      mark: 'x', people: inside.map((p) => ({ account: is(p), address: p.address.toLowerCase() })),
      chats: [{ was, owner: is(ana), people: inside.map(is), name: 'Familia', description: '', image: '', born: 1, inside: true }],
    });
    // The phone had the app open when Ben was put out. The computer did not, and begins with what there is in its files.
    await ana.runner.call('keepOld', kept([ana, leo]));
    await ana.runner.call('oldSettled', {});
    const computer = await phone(ana.key);
    await computer.runner.call('keepOld', kept([ana, ben, leo]));
    const members = async () => (await (await ana.client.conversations.getConversationById(was) as ChatGroup | undefined)?.members() ?? []).map((m) => m.inboxId).sort();
    expect(await soon(members, (m) => m.includes(is(leo)))).toEqual([is(ana), is(leo)].sort());
    // Then it hears the old network, and the apps open and close. Before, he came back the first time.
    for (const step of ['files', 'network', 'later']) {
      if (step === 'network') { await computer.runner.call('keepOld', kept([ana, leo])); await computer.runner.call('oldSettled', {}); }
      server.cut();
      await new Promise((r) => { setTimeout(r, 2_000); });
      expect([step, await members()]).toEqual([step, [is(ana), is(leo)].sort()]);
    }
    expect((await computer.client.conversations.listGroups()).map((g) => g.name)).toEqual(['Familia']);
  }, 60_000);

  it('stops and goes on, and what was decided here later stays', async () => {
    const tablet = await phone(ANA!);
    // It has its own files from before.
    let parts = 0;
    const some = await bring(tablet, { rest: async () => ++parts > 1 });
    expect(some!.messages).toBeGreaterThan(0);
    const all = await bring(tablet);
    expect(all?.messages ?? some!.messages).toBe(known.read.filter((m) => m.text !== null).length);
    const blocked = await tablet.client.conversations.getConversationById(known.chats.blocked);
    await blocked!.updateConsentState(1);
    // Its file changed, so it is read again; the hour of what it says is older than what she decided.
    const changed = bytes.slice();
    changed[27]! += 1;
    await bring(tablet, { open: async () => files(changed) });
    expect(await blocked!.consentState()).toBe(1);
  }, 60_000);

  it('keeps what can be read of a damaged file, and says that it is damaged', async () => {
    const someone = await phone(ANA!);
    const half = bytes.slice(0, Math.floor(bytes.length / 2 / 4096) * 4096);
    const said: string[] = [];
    const got = await bring(someone, { open: async () => files(half), report: (code) => said.push(code) });
    expect([got?.damaged, said]).toEqual([true, ['old_damaged']]);
    // Another day, with the file well again.
    expect((await bring(someone))?.messages).toBe(known.read.filter((m) => m.text !== null).length);
  }, 60_000);

  it('what comes late goes in its place in a chat that has already gone on here', async () => {
    const [ana, bea] = [await phone(ANA!), await phone(BEA!)];
    await bring(ana);
    const dm = (await soon(async () => ana.client.conversations.getConversationById(known.chats.dm), (x) => !!x, 5_000))!;
    await dm.send('on the new network');
    const hers = (await soon(async () => bea.client.conversations.getDmByIdentifier(eth(ana.address)), (x) => !!x))!;
    await soon(() => texts(hers), (t) => t.includes('on the new network'));
    await hers.send('and I answer here');
    await soon(() => texts(dm), (t) => t.includes('and I answer here'));
    const before = await texts(dm);

    // Somebody who had not changed yet went on writing in the old one, and the last collection finds it.
    const more = withMore(bytes, known.chats.dm, ['from the old one', 'and another one.']);
    for (let i = 0; i < 2; i++) await bring(ana, { passing: true, open: async () => files(more) });
    const now = await texts(dm);
    expect(now.filter((t) => !before.includes(t))).toEqual(['from the old one', 'and another one.']);
    expect(now.length).toBe(before.length + 2);
    // Before what was written later, and the chat goes on for both.
    expect(now.indexOf('from the old one')).toBeLessThan(now.indexOf('on the new network'));
    await hers.send('still here');
    expect((await soon(() => texts(dm), (t) => t.at(-1) === 'still here')).at(-1)).toBe('still here');
    expect(await texts(hers)).not.toContain('from the old one'); // hers are in her browser, not sent by ours
  }, 60_000);

  it('what the last collection brings is kept once however many times it comes, and the history of the disk is still to be read', async () => {
    const someone = await phone(ANA!);
    const all = known.read.filter((m) => m.text !== null).length;
    for (let i = 0; i < 3; i++) expect((await bring(someone, { passing: true }))?.messages).toBe(all);
    expect((await someone.runner.call('oldMark', {})).mark).toBe('');
    // And then its own files, as on any other day.
    expect((await bring(someone))?.messages).toBe(all);
    expect(await bring(someone)).toBeNull();
    const dm = await soon(async () => someone.client.conversations.getConversationById(known.chats.dm), (x) => !!x, 5_000);
    const ids = (await dm!.messages()).map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
  }, 60_000);

  it('gives nothing to another account of the same browser', async () => {
    const other = await phone(generatePrivateKey());
    expect(await bring(other)).toBeNull();
    expect(await other.client.conversations.list({ consentStates: [0, 1, 2] })).toEqual([]);
  });
});
