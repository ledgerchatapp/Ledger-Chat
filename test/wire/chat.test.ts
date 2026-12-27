/**
 * The functions that the chat calls (lib/xmtp/client.ts and groups.ts), as they are, over our own engine. Only the way in is
 * replaced: here the engine is a program, and in the page it is a worker (lib/wire/open.ts).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { wireClient } from '@/lib/wire/client';
import { comeIn, Runner } from '@/lib/wire/runner';
import { built, NativeCore, Server } from './native';

const h = vi.hoisted(() => ({ open: null as any }));
vi.mock('@/lib/wire/open', () => ({ openWire: (...a: unknown[]) => h.open(...a), makeRoom: async () => 0 }));

let server: Server;
const ends: (() => void)[] = [];
interface Person { address: string; client: any; chat: typeof import('@/lib/xmtp/client'); groups: typeof import('@/lib/xmtp/groups'); runner: Runner; signed: string[] }

/** Each person has the whole module for themselves, as in their own window. */
async function person(): Promise<Person> {
  const wallet = privateKeyToAccount(generatePrivateKey());
  const signed: string[] = [];
  let runner!: Runner;
  h.open = async (signer: any) => {
    const sign = async (t: string) => { signed.push(t); return signer.signMessage(t); };
    const core = await NativeCore.open(await signer.getAddress());
    runner = new Runner({ core, connect: server.connect, token: async () => 't', sign });
    runner.start();
    await comeIn(runner);
    const client = await wireClient({ link: runner, sign });
    ends.push(() => { client.close(); core.end(); });
    return client;
  };
  vi.resetModules();
  const chat = await import('@/lib/xmtp/client');
  const groups = await import('@/lib/xmtp/groups');
  const client = await chat.getXMTPClient({ getAddress: async () => wallet.address, signMessage: async (m) => wallet.signMessage({ message: m as string }) });
  return { address: wallet.address.toLowerCase(), client, chat, groups, runner, signed };
}
async function soon<T>(look: () => Promise<T>, good: (v: T) => boolean, ms = 10_000): Promise<T> {
  const end = Date.now() + ms;
  for (;;) {
    const v = await look();
    if (good(v) || Date.now() > end) return v;
    await new Promise((r) => setTimeout(r, 25));
  }
}
const words = (all: any[]) => all.map((m) => m.content);

describe.skipIf(!built)('the chat, over our own engine', () => {
  beforeAll(() => {
    vi.stubEnv('NEXT_PUBLIC_WIRE', 'on');
    vi.stubEnv('NEXT_PUBLIC_WIRE_URL', 'wss://wire.example');
    server = new Server();
  });
  afterAll(() => { ends.forEach((f) => f()); server.end(); vi.unstubAllEnvs(); });

  it('two people write to each other, live and in the history', async () => {
    const ana = await person();
    const ben = await person();
    expect(ana.signed).toHaveLength(1);
    expect(ana.client.ownEngine).toBe(true);
    // Asked again, it is the same one: nobody signs twice.
    expect(ana.chat.peekActiveXmtpClient()).toBe(ana.client);
    expect(await ana.chat.checkInstallationActive(ana.client)).toBe(true);
    expect(await ana.chat.peerRegistration(ben.address)).toBe('yes');
    expect(await ana.chat.peerRegistration(privateKeyToAccount(generatePrivateKey()).address)).toBe('no');

    const heard: any[] = [];
    const stop = new AbortController();
    const listening = (async () => { for await (const m of ben.chat.streamMessages(ben.client, stop.signal)) heard.push(m); })();
    const fresh: any[] = [];
    void (async () => { for await (const c of ben.chat.streamDmCreations(ben.client, stop.signal)) fresh.push(c); })();
    await new Promise((r) => setTimeout(r, 100));

    const id = await ana.chat.sendMessage(ana.client, ben.address, 'hola 👋', ana.address);
    expect(id).toMatch(/^[0-9a-f]{64}$/);
    await soon(async () => heard.length, (n) => n === 1);
    expect(words(heard)).toEqual(['hola 👋']);
    expect(heard[0].id).toBe(id);
    expect((await ben.chat.resolveSenderAddress(heard[0].senderInboxId, ben.client))!.toLowerCase()).toBe(ana.address);
    await soon(async () => fresh.length, (n) => n === 1);
    expect(fresh).toHaveLength(1);

    await ben.chat.sendMessage(ben.client, ana.address, 'buenas', ben.address);
    const all = await soon(() => ana.chat.getMessages(ana.client, ben.address), (m) => m.length === 2);
    expect(words(all)).toEqual(['hola 👋', 'buenas']);
    expect(words(await ben.chat.getMessages(ben.client, ana.address))).toEqual(['hola 👋', 'buenas']);
    expect(words(await ana.chat.recentDmMessagesFull(ana.client, ben.address, 5)).sort()).toEqual(['buenas', 'hola 👋']);
    const [dm] = await ben.chat.listConversations(ben.client);
    expect((await ben.chat.extractPeerAddress(dm, ben.client.inboxId, ben.address, ben.client))!.toLowerCase()).toBe(ana.address);
    expect(await ana.chat.getDmId(ana.client, ben.address)).toBe(dm.id);

    expect(await ben.chat.setPeerConsent(ben.client, ana.address, 'denied')).toBe(true);
    expect(await ben.chat.listConversations(ben.client).then((l) => l[0].consentState())).toBe(2);
    await ana.chat.sendMessage(ana.client, ben.address, 'blocked', ana.address);
    await soon(() => ben.chat.getMessages(ben.client, ana.address), (m) => m.length === 3);
    expect(words(heard)).not.toContain('blocked');
    stop.abort();
    await listening;
  }, 60_000);

  it('written without a connection: it is not called sent, and it goes once', async () => {
    const ana = await person();
    const ben = await person();
    await ana.chat.sendMessage(ana.client, ben.address, 'before', ana.address);
    server.down = true;
    server.cut();
    await soon(async () => (await ana.runner.call('me', {})).on, (on) => !on);
    const at = Date.now();
    const outcome = await ana.chat.sendMessage(ana.client, ben.address, 'in the tunnel', ana.address).then((id) => ({ id }), (e) => ({ e }));
    const mine = (await ana.client.conversations.listDms())[0];
    expect((await mine.lastMessage()).deliveryStatus).toBe('unpublished');
    expect(ana.chat.waitsToPublish(ana.client, ben.address) || 'e' in outcome).toBe(true);
    server.down = false;
    ana.runner.nudge();
    ben.runner.nudge();
    // What the page does when the network is back, and its outbox too: both at once, as it happens.
    await Promise.all([ana.chat.flushPendingPublishes(), ana.chat.retryUndelivered().catch(() => 0)]);
    const pass = ana.chat.outboxPass(ana.client, ana.address, (f) => f());
    expect(await soon(() => pass.alreadySent(ben.address, 'in the tunnel', at).catch(() => false), (v) => v)).toBe(true);
    const his = await soon(() => ben.chat.getMessages(ben.client, ana.address), (m) => m.length >= 2);
    await new Promise((r) => setTimeout(r, 500));
    expect(words(his)).toEqual(['before', 'in the tunnel']);
    expect(words(await ben.chat.getMessages(ben.client, ana.address))).toEqual(['before', 'in the tunnel']);
    expect(words(await ana.chat.getMessages(ana.client, ben.address))).toEqual(['before', 'in the tunnel']);
  }, 90_000);

  it('a group: made, written in, somebody comes, somebody is put out, somebody leaves', async () => {
    const [ana, ben, eva, leo] = [await person(), await person(), await person(), await person()];
    const made: any = await ana.groups.createSecureGroup(ana.client, [ben.address, eva.address], 'Garzas');
    const id: string = made.groupId ?? made.id ?? made;
    expect(id).toMatch(/^[0-9a-f]{32}$/);
    await ana.groups.sendGroupMessage(ana.client, id, 'bienvenidos');
    const has = (p: Person) => async () => words(await p.groups.getGroupMessages(p.client, id).catch(() => []));
    expect(await soon(has(ben), (t) => t.length === 1)).toEqual(['bienvenidos']);
    const [info] = await eva.groups.listUserGroups(eva.client);
    expect(info).toMatchObject({ name: 'Garzas' });

    await ana.groups.addGroupMember(ana.client, id, leo.address);
    await ben.groups.sendGroupMessage(ben.client, id, 'hola, Leo');
    // Who comes reads what is said from then on, and not what was said before.
    expect(await soon(has(leo), (t) => t.length === 1)).toEqual(['hola, Leo']);
    const roster = await ana.groups.readGroupRoster(ana.client, id);
    expect(JSON.stringify(roster).toLowerCase()).toContain(leo.address);

    await ana.groups.removeGroupMember(ana.client, id, eva.address);
    await soon(() => eva.groups.isGroupActiveFor(eva.client, id), (v) => v === false);
    expect(await eva.groups.isGroupActiveFor(eva.client, id)).toBe(false);
    await ana.groups.sendGroupMessage(ana.client, id, 'sin Eva');
    await soon(has(ben), (t) => t.includes('sin Eva'));
    expect(await has(eva)()).not.toContain('sin Eva');

    await leo.groups.leaveGroup(leo.client, id);
    await soon(async () => JSON.stringify(await ana.groups.readGroupRoster(ana.client, id)).toLowerCase().includes(leo.address), (v) => !v);
    expect(JSON.stringify(await ana.groups.readGroupRoster(ana.client, id)).toLowerCase()).not.toContain(leo.address);
  }, 90_000);
});
