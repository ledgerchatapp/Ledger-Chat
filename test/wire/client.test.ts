/**
 * lib/wire/client.ts with the real engine and the real service. What the chat asks of SDK 5.2, asked here of our own.
 * Without the two programs it is skipped, except where they have to be there: the workflow "Message engine" (WIRE_BIN).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { verifyMessage } from 'viem';
import type { ChatClient, ChatDm, ChatGroup, ChatMessage } from '@/lib/xmtp/contract';
import { wireClient } from '@/lib/wire/client';
import { comeIn, Runner } from '@/lib/wire/runner';
import { wireAccount } from '@/lib/wire/account';
import { fromHex } from '@/lib/wire/core';
import { built, NativeCore, Server } from './native';

if (process.env.WIRE_BIN && !built) throw new Error('the programs of the engine are not in WIRE_BIN');

interface Phone { client: ChatClient; address: string; runner: Runner; signed: string[]; core: NativeCore }
const ends: (() => void)[] = [];
let server: Server;
const eth = (a: string) => ({ identifier: a, identifierKind: 'Ethereum' as const });

async function phone(key = generatePrivateKey()): Promise<Phone> {
  const wallet = privateKeyToAccount(key);
  const signed: string[] = [];
  const sign = async (text: string) => { signed.push(text); return wallet.signMessage({ message: text }); };
  const core = await NativeCore.open(wallet.address);
  const runner = new Runner({ core, connect: server.connect, token: async () => 'token', sign });
  runner.start();
  await comeIn(runner);
  const client = await wireClient({ link: runner, sign });
  ends.push(() => { client.close(); core.end(); });
  return { client, address: wallet.address, runner, signed, core };
}
/** Until it is so. Things travel. */
async function soon<T>(look: () => Promise<T>, good: (v: T) => boolean, ms = 8_000): Promise<T> {
  const end = Date.now() + ms;
  for (;;) {
    const v = await look();
    if (good(v) || Date.now() > end) return v;
    await new Promise((r) => setTimeout(r, 20));
  }
}
const texts = async (c: { messages(): Promise<ChatMessage[]> } | undefined) => (await c?.messages() ?? []).map((m) => m.content);

describe.skipIf(!built)('our own network, through the contract of the chat', () => {
  beforeAll(() => { server = new Server(); });
  afterAll(() => { ends.forEach((f) => f()); server.end(); });

  it('signs once to come in, and says plainly what is signed', async () => {
    const key = generatePrivateKey();
    const a = await phone(key);
    expect(a.signed).toHaveLength(1);
    expect(a.signed[0]).toContain('Let this device read and send my messages.');
    expect(a.signed[0]!.toLowerCase()).toContain(a.address.toLowerCase());
    expect(a.client.inboxId).toBe(wireAccount(a.address));
    const state = await a.client.preferences.inboxState();
    expect(state.identifiers[0]!.identifier).toBe(a.address.toLowerCase());
    expect(state.installations.map((i) => i.id)).toEqual([a.client.installationId]);
    expect(await verifyMessage({ address: a.address as `0x${string}`, message: a.signed[0]!, signature: await privateKeyToAccount(key).signMessage({ message: a.signed[0]! }) })).toBe(true);
  });

  it('writes to somebody by their address, and each message comes once by the stream', async () => {
    const [ana, ben] = [await phone(), await phone()];
    const heard: ChatMessage[] = [];
    const stream = await ben.client.conversations.streamAllMessages({ consentStates: [0, 1] });
    void (async () => { for await (const m of stream) heard.push(m); })();
    const nobody = privateKeyToAccount(generatePrivateKey()).address;
    const can = await ana.client.canMessage([eth(ben.address), eth(nobody)]);
    expect([can.get(ben.address.toLowerCase()), can.get(nobody.toLowerCase())]).toEqual([true, false]);
    await expect(ana.client.conversations.newDmWithIdentifier(eth(nobody))).rejects.toThrow(/not registered/);

    const dm = await ana.client.conversations.newDmWithIdentifier(eth(ben.address));
    const id = await dm.send('hola');
    expect(id).toMatch(/^[0-9a-f]{64}$/);
    expect(dm.id).toMatch(/^[0-9a-f]{32}$/);
    expect((await ana.client.conversations.getMessageById(id))!.deliveryStatus).toBe('published');
    for (let i = 0; i < 20; i++) await dm.send(`n${i}`);

    await soon(async () => heard.length, (n) => n >= 21);
    expect(heard.map((m) => m.content)).toEqual(['hola', ...Array.from({ length: 20 }, (_, i) => `n${i}`)]);
    expect(new Set(heard.map((m) => m.id)).size).toBe(21);
    expect(heard[0]).toMatchObject({ id, conversationId: dm.id, senderInboxId: ana.client.inboxId, kind: 'application' });
    const ns = heard.map((m) => m.sentAtNs);
    expect([...ns].sort((a, b) => (a < b ? -1 : 1))).toEqual(ns);

    const his = (await ben.client.conversations.listDms())[0]!;
    expect(await his.peerInboxId()).toBe(ana.client.inboxId);
    expect((await his.members()).flatMap((m) => m.accountIdentifiers.map((i) => i.identifier)).sort()).toEqual([ana.address, ben.address].map((a) => a.toLowerCase()).sort());
    await stream.end();
    // Both open it at the same time, or again: it is the same one.
    expect((await ben.client.conversations.newDm(ana.client.inboxId!)).id).toBe(dm.id);
  });

  it('finds messages by their hour, as the chat asks for them', async () => {
    const [ana, ben] = [await phone(), await phone()];
    const dm = await ana.client.conversations.newDmWithIdentifier(eth(ben.address));
    for (let i = 0; i < 6; i++) await dm.send(`m${i}`);
    const all = await dm.messages();
    expect(all.map((m) => m.content)).toEqual(['m0', 'm1', 'm2', 'm3', 'm4', 'm5']);
    expect((await dm.messages({ limit: 2n, direction: 1 })).map((m) => m.content)).toEqual(['m5', 'm4']);
    expect((await dm.messages({ limit: 2n })).map((m) => m.content)).toEqual(['m0', 'm1']);
    expect((await dm.messages({ sentAfterNs: all[3]!.sentAtNs })).map((m) => m.content)).toEqual(['m4', 'm5']);
    expect((await dm.messages({ sentBeforeNs: all[2]!.sentAtNs, direction: 1, limit: 1n })).map((m) => m.content)).toEqual(['m1']);
    expect((await dm.lastMessage())!.content).toBe('m5');
  });

  it('without a connection says so, keeps what was written, and sends it once when there is one', async () => {
    const [ana, ben] = [await phone(), await phone()];
    const dm = await ana.client.conversations.newDmWithIdentifier(eth(ben.address));
    await dm.send('before');
    server.down = true;
    server.cut();
    await soon(async () => (await ana.runner.call('me', {})).on, (on) => !on);
    await expect(dm.send('without network')).rejects.toThrow(/no connection|not left/);
    const [waits] = await dm.messages({ limit: 1n, direction: 1 });
    expect(waits).toMatchObject({ content: 'without network', deliveryStatus: 'unpublished' });
    server.down = false;
    ana.runner.nudge();
    ben.runner.nudge();
    await soon(async () => (await ana.client.conversations.getMessageById(waits!.id))?.deliveryStatus, (s) => s === 'published');
    const his = async () => texts(await ben.client.conversations.getDmByInboxId(ana.client.inboxId!));
    expect(await soon(his, (t) => t.length === 2)).toEqual(['before', 'without network']);
  }, 20_000);

  it('a new device of the same person is in the chats with nobody else there, and shares what was blocked', async () => {
    const key = generatePrivateKey();
    const [ana, ben] = [await phone(key), await phone()];
    const dm = await ana.client.conversations.newDmWithIdentifier(eth(ben.address));
    await dm.send('from the phone');
    await dm.updateConsentState(2);
    const tablet = await phone(key);
    const same = await soon(async () => (await tablet.client.conversations.listDms())[0], (d) => !!d);
    expect(same!.id).toBe(dm.id);
    await soon(() => same!.isActive(), (v) => v);
    await same!.send('from the tablet');
    const his = async () => texts(await ben.client.conversations.getDmByInboxId(ana.client.inboxId!));
    expect(await soon(his, (t) => t.length === 2)).toEqual(['from the phone', 'from the tablet']);
    await dm.updateConsentState(1);
    await soon(() => same!.consentState(), (s) => s === 1, 25_000);
    expect(await same!.consentState()).toBe(1);

    // The tablet is taken out from the phone, with a signature.
    const other = (await ana.client.preferences.inboxState(true)).installations.find((i) => i.id !== ana.client.installationId)!;
    await ana.client.revokeInstallations([other.bytes]);
    expect(ana.signed.at(-1)).toContain('Take this device out of my account.');
    expect((await ana.client.preferences.inboxState(true)).installations).toHaveLength(1);
    expect((await soon(() => tablet.runner.call('me', {}), (m) => !m.in)).in).toBe(false);
    await ben.client.conversations.getDmByInboxId(ana.client.inboxId!).then((d) => d!.send('only for the phone'));
    expect(await texts(await tablet.client.conversations.getDmByInboxId(ben.client.inboxId!))).not.toContain('only for the phone');
  }, 60_000);

  it('a group is announced with its name, also to the other device of who made it', async () => {
    const key = generatePrivateKey();
    const [ana, ben] = [await phone(key), await phone()], other = await phone(key);
    const seen: (string | undefined)[] = [];
    for (const p of [ben, other]) {
      const news = await (p.client.conversations as any).streamGroups();
      void (async () => { for await (const g of news) seen.push((g as ChatGroup).name); })();
    }
    await ana.client.conversations.newGroupWithIdentifiers([eth(ben.address)], { name: 'Garzas' });
    await soon(async () => seen.length, (n) => n === 2);
    // Without a name, the chat cannot know that a group is the one that keeps one's own devices in step, and lists it.
    expect(seen).toEqual(['Garzas', 'Garzas']);
  }, 20_000);

  it('a device that comes later knows at once what the groups are called', async () => {
    const key = generatePrivateKey();
    const [ana, ben] = [await phone(key), await phone()];
    const { id } = await ana.client.conversations.newGroupWithIdentifiers([eth(ben.address)], { name: 'Garzas' });
    const later = await phone(key), start = Date.now();
    const name = async () => ((await later.client.conversations.getConversationById(id)) as ChatGroup | undefined)?.name;
    expect(await soon(name, (n) => n === 'Garzas', 25_000)).toBe('Garzas');
    // Nobody let it in, so ana and ben take turns to tell it. They are two: it is not a matter of twenty seconds.
    expect(Date.now() - start).toBeLessThan(4_000);
  }, 40_000);

  it('a group with only one\'s own devices and no name is never announced', async () => {
    const key = generatePrivateKey(), ana = await phone(key), other = await phone(key), seen: string[] = [];
    const news = await (other.client.conversations as any).streamGroups();
    void (async () => { for await (const g of news) seen.push((g as ChatGroup).id); })();
    await ana.client.conversations.newGroup([], {});
    await new Promise((r) => { setTimeout(r, 11_000); }); // longer than NAMELESS_MS
    expect(seen).toEqual([]);
  }, 20_000);

  it('groups: name, admins, who comes and who goes', async () => {
    const [ana, ben, eva] = [await phone(), await phone(), await phone()];
    const hers: ChatGroup[] = [];
    const news = await (eva.client.conversations as any).streamGroups();
    void (async () => { for await (const g of news) hers.push(g); })();
    const g = await ana.client.conversations.newGroupWithIdentifiers([eth(ben.address), eth(eva.address)], { name: 'Garzas', description: 'Aves' });
    await g.send('bienvenidos');
    await soon(async () => hers.length, (n) => n === 1);
    const of = async (p: Phone) => (await p.client.conversations.getConversationById(g.id)) as ChatGroup;
    await soon(async () => (await of(eva))?.name, (n) => n === 'Garzas');
    expect((await of(eva)).description).toBe('Aves');
    expect(await soon(async () => texts(await of(ben)), (t) => t.length === 1)).toEqual(['bienvenidos']);

    await g.addAdmin(ben.client.inboxId!);
    await soon(async () => (await of(ben)).isAdmin(ben.client.inboxId!), (v) => v);
    await (await of(ben)).updateName('Garzas y grullas');
    await soon(async () => { await g.sync(); return g.name; }, (n) => n === 'Garzas y grullas');
    expect(g.name).toBe('Garzas y grullas');
    await (await of(ben)).removeMembers([eva.client.inboxId!]);
    await soon(async () => (await of(eva)).isActive(), (v) => !v);
    expect(await (await of(eva)).isActive()).toBe(false);
    await g.sync();
    expect((await g.members()).map((m) => m.permissionLevel).sort()).toEqual([1, 2]);
    await expect((await of(eva)).send('still here?')).rejects.toThrow();
  });

  it('signs and checks with the key of the device', async () => {
    const [ana, ben] = [await phone(), await phone()];
    const signature = await ana.client.signWithInstallationKey('hl:g7');
    const key = Uint8Array.from(ana.client.installationId!.match(/../g)!, (x) => parseInt(x, 16));
    expect(await ben.client.verifySignedWithPublicKey('hl:g7', signature, key)).toBe(true);
    expect(await ben.client.verifySignedWithPublicKey('hl:g8', signature, key)).toBe(false);
  });

  it('a server put back from an old copy: what each one had written is there again', async () => {
    const [ana, ben] = [await phone(), await phone()];
    const dm = await ana.client.conversations.newDmWithIdentifier(eth(ben.address));
    await dm.send('one');
    await server.copy();
    await dm.send('two');
    const his = async () => texts(await ben.client.conversations.getDmByInboxId(ana.client.inboxId!));
    await soon(his, (t) => t.length === 2);
    const late = await phone();
    const lateDm = await late.client.conversations.newDmWithIdentifier(eth(ben.address));
    await lateDm.send('after the copy');
    await server.restore();
    await soon(async () => (await ana.runner.call('me', {})).on, (on) => !on);
    [ana, ben, late].forEach((p) => p.runner.nudge());
    await soon(async () => (await ana.runner.call('me', {})).idle, (v) => v);
    await dm.send('three');
    expect(await soon(his, (t) => t.length === 3)).toEqual(['one', 'two', 'three']);
    const from = async () => texts(await ben.client.conversations.getDmByInboxId(late.client.inboxId!) as ChatDm);
    expect(await soon(from, (t) => t.length === 1)).toEqual(['after the copy']);
  }, 40_000);

  it('a person who does not sign does not come in, and can try again', async () => {
    const wallet = privateKeyToAccount(generatePrivateKey());
    let yes = false;
    const core = await NativeCore.open(wallet.address);
    const sign = async (t: string) => { if (!yes) throw new Error('User rejected'); return wallet.signMessage({ message: t }); };
    const runner = new Runner({ core, connect: server.connect, token: async () => 't', sign });
    ends.push(() => { runner.close(); core.end(); });
    const first = comeIn(runner);
    runner.start();
    await expect(first).rejects.toThrow('User rejected');
    yes = true;
    await comeIn(runner);
    expect((await runner.call('me', {})).in).toBe(true);
  });

  it('a device that is taken out leaves the group that only my own devices share, with nobody writing in it', async () => {
    const key = generatePrivateKey();
    const [phone1, stranger] = [await phone(key), await phone(key)];
    const own = await phone1.client.conversations.newGroup([], { name: 'hl.device-sync.v1' });
    const inside = async () => (await own.members()).flatMap((m) => m.installationIds);
    expect(await soon(inside, (i) => i.length === 2)).toHaveLength(2);
    await phone1.client.revokeInstallations([fromHex(stranger.client.installationId!)]);
    expect(await soon(inside, (i) => i.length === 1)).toEqual([phone1.client.installationId]);
    await own.send('what I write now');
    const theirs = (await stranger.client.conversations.listGroups()).find((g) => g.id === own.id);
    expect(await texts(theirs)).not.toContain('what I write now');
    await expect((async () => { if (!theirs) throw new Error('out'); await theirs.send('__HL_DEVHIST_REQ__'); })()).rejects.toThrow();
    expect(await texts(own)).toEqual(['what I write now']);
  }, 60_000);
});
