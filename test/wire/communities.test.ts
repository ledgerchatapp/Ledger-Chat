/**
 * The encrypted channels of a community (lib/communities/mls.ts, as it is) over our own engine: the server says who is a member,
 * and the devices let them in and take them out. The server of the community is an object of the test.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { comeIn, Runner } from '@/lib/wire/runner';
import { wireAccount } from '@/lib/wire/account';
import { built, NativeCore, Server } from './native';

const h = vi.hoisted(() => ({ open: null as any }));
vi.mock('@/lib/wire/open', () => ({ openWire: (...a: unknown[]) => h.open(...a), makeRoom: async () => 0 }));

let server: Server;
const ends: (() => void)[] = [];
interface Person { address: string; client: any; runner: Runner; mls: typeof import('@/lib/communities/mls'); groups: typeof import('@/lib/xmtp/groups') }
async function person(key = generatePrivateKey()): Promise<Person> {
  const wallet = privateKeyToAccount(key);
  let runner!: Runner;
  h.open = async (signer: any) => {
    const sign = (t: string) => signer.signMessage(t);
    const core = await NativeCore.open(await signer.getAddress());
    runner = new Runner({ core, connect: server.connect, token: async () => 't', sign });
    runner.start();
    await comeIn(runner);
    // From the modules of this person: what our server says of a channel is kept in one of them (lib/wire/carried.ts).
    const { wireClient } = await import('@/lib/wire/client');
    const client = await wireClient({ link: runner, sign });
    ends.push(() => { client.close(); core.end(); });
    return client;
  };
  vi.resetModules();
  const chat = await import('@/lib/xmtp/client');
  const [mls, groups] = [await import('@/lib/communities/mls'), await import('@/lib/xmtp/groups')];
  const client = await chat.getXMTPClient({ getAddress: async () => wallet.address, signMessage: async (m) => wallet.signMessage({ message: m as string }) });
  return { address: wallet.address.toLowerCase(), client, runner, mls, groups };
}
async function soon<T>(look: () => Promise<T>, good: (v: T) => boolean, ms = 10_000): Promise<T> {
  const end = Date.now() + ms;
  for (;;) { const v = await look(); if (good(v) || Date.now() > end) return v; await new Promise((r) => setTimeout(r, 25)); }
}
const community = (owner: Person, group: string, members: [Person, string][]) => ({
  id: 'c1', ownerAddress: owner.address, communityMls: true, memberCount: members.length, _count: { members: members.length },
  members: members.map(([p, role]) => ({ walletAddress: p.address, role })), channels: [{ id: 'ch1', name: 'general', xmtpGroupId: group }],
}) as any;
const posts = async (p: Person, group: string) => (await p.mls.readGroupPosts(p.client, group)).map((x) => x.text ?? (x as any).content);

describe.skipIf(!built)('a community over our own engine', () => {
  beforeAll(() => { vi.stubEnv('NEXT_PUBLIC_WIRE', 'on'); vi.stubEnv('NEXT_PUBLIC_WIRE_URL', 'wss://wire.example'); server = new Server(); });
  afterAll(() => { ends.forEach((f) => f()); server.end(); vi.unstubAllEnvs(); });

  it('lets in whoever the server says, by the hand of anybody who is there, and takes out whoever is not any more', async () => {
    const [ana, ben, cat, dan] = [await person(), await person(), await person(), await person()];
    // Ana makes it, with nobody else, and posts.
    const group = await ana.mls.createCommunityGroup(ana.client, 'Heron watchers');
    expect(group).toMatch(/^[0-9a-f]{32}$/);
    await ana.mls.postToGroup(ana.client, group, 'first');
    // Ben joins. The device of Ana lets him in.
    let c = community(ana, group, [[ana, 'ADMIN'], [ben, 'MEMBER']]);
    expect(await ana.mls.syncGroupMembers(ana.client, group, c, ana.address)).toMatchObject({ added: 1, removed: 0 });
    expect(await soon(() => ben.mls.groupMemberAddresses(ben.client, group), (m) => m.length === 2)).toHaveLength(2);
    await ana.mls.postToGroup(ana.client, group, 'welcome Ben');
    expect(await soon(() => posts(ben, group), (t) => t.includes('welcome Ben'))).toContain('welcome Ben');
    // Cat joins while no admin is there: Ben, who is only a member, lets her in.
    c = community(ana, group, [[ana, 'ADMIN'], [ben, 'MEMBER'], [cat, 'MEMBER']]);
    expect(await ben.mls.addMissingMembers(ben.client, group, c, ben.address)).toBe(1);
    await ben.mls.postToGroup(ben.client, group, 'come in, Cat');
    expect(await soon(() => posts(cat, group), (t) => t.includes('come in, Cat'))).toContain('come in, Cat');
    // Dan is named admin by the server. The device of the owner tells the group, and from then on his can take people out.
    c = community(ana, group, [[ana, 'ADMIN'], [ben, 'MEMBER'], [cat, 'MEMBER'], [dan, 'ADMIN']]);
    await ana.mls.syncGroupMembers(ana.client, group, c, ana.address);
    await soon(() => dan.mls.groupMemberAddresses(dan.client, group), (m) => m.length === 4);
    const his = await soon(async () => dan.groups.resolveGroupForClient(dan.client, group), (g) => !!g);
    await soon(async () => (his as any).isAdmin(dan.client.inboxId), (x) => x === true);
    c = community(ana, group, [[ana, 'ADMIN'], [ben, 'MEMBER'], [dan, 'ADMIN']]);
    // Ben cannot take anybody out, and Dan can.
    await ben.mls.syncGroupMembers(ben.client, group, c, ben.address).catch(() => {});
    expect((await cat.mls.groupMemberAddresses(cat.client, group)).length).toBe(4);
    expect(await dan.mls.syncGroupMembers(dan.client, group, c, dan.address)).toMatchObject({ removed: 1 });
    await dan.mls.postToGroup(dan.client, group, 'without Cat');
    expect(await soon(() => posts(ana, group), (t) => t.includes('without Cat'))).toContain('without Cat');
    expect(await soon(() => cat.groups.isGroupActiveFor(cat.client, group), (x) => x === false)).toBe(false);
    expect(await posts(cat, group)).not.toContain('without Cat');
    // What the screen of the group says of it.
    const can = await ben.groups.readGroupPermissions(ben.client, group);
    const { permissionsView } = await import('@/lib/chat/group-manage');
    expect([permissionsView(can?.permissions), can?.admin]).toEqual([{ addPeople: 'everyone', editInfo: 'admins', adminsCanAll: true }, false]);
  }, 90_000);

  it('goes on with a channel of the old network by its old name, also for whoever was never there and in another device', async () => {
    const [key, was] = [generatePrivateKey(), 'ab'.repeat(16)];
    const [ana, ben, cat] = [await person(key), await person(), await person()];
    const tablet = await person(key);
    const a = wireAccount(ana.address)!, b = wireAccount(ben.address)!;
    // What the readers of the old files give to Ana, who runs the community, and to Ben. The tablet and Cat have none.
    const old = {
      mark: '1', people: [{ account: a, address: ana.address }, { account: b, address: ben.address }],
      chats: [{ was, owner: a, people: [a, b], name: 'Heron watchers · general', description: 'hl.community.v1', image: '', born: 1, inside: true }],
      messages: [{ was, id: '01'.repeat(32), account: b, device: '', ns: '5000000', gone: true, text: 'from the old days' }],
    };
    for (const p of [ana, ben]) { await p.runner.call('keepOld', old); await p.runner.call('oldSettled', {}); }
    // The tablet is told by the telephone, sealed (lib/wire/import/bring.ts does it).
    const now = (await ana.runner.call('chats', {})).find((x) => x.was?.[0] === was)!.id.slice(0, 32);
    expect(now).not.toBe(was);
    await ana.runner.call('set', { all: { [`was/${now}`]: was }, at: 1 });
    // Our server knows the channel by its old name and nobody has touched it.
    const c = community(ana, was, [[ana, 'ADMIN'], [ben, 'MEMBER'], [cat, 'MEMBER']]);
    const ready = await soon(() => ana.mls.syncGroupMembers(ana.client, was, c, ana.address).catch(() => null), (r) => r?.reachable === true);
    expect(ready?.reachable).toBe(true);
    await soon(() => ana.mls.groupMemberAddresses(ana.client, was), (m) => m.length === 3);
    await ana.mls.postToGroup(ana.client, was, 'the first of the new days');
    // Ben reads both. For Cat it starts here, and it is the same channel.
    expect(await soon(() => posts(ben, was), (t) => t.includes('the first of the new days'))).toEqual(['from the old days', 'the first of the new days']);
    await cat.mls.addMissingMembers(cat.client, was, c, cat.address);
    // And whoever let her in gives her what was said before she came, also what was said in the old network (the capsule).
    const hers = await soon(() => posts(cat, was), (t) => t.some((x) => x.includes('from the old days')));
    expect([hers.filter((x) => !x.startsWith('__HL_')), hers.some((x) => x.startsWith('__HL_HIST_CAP__::'))]).toEqual([['the first of the new days'], true]);
    await cat.mls.postToGroup(cat.client, was, 'hello from Cat');
    for (const p of [ana, ben, tablet]) {
      expect(await soon(() => posts(p, was).catch(() => []), (t) => t.includes('hello from Cat'))).toContain('hello from Cat');
      const g: any = await p.client.conversations.getConversationById(was);
      expect([g.id, (await g.lastMessage()).conversationId]).toEqual([was, was]);
    }
    // Somebody who names a group of their own as if it were that channel does not take its place.
    const liar = await person(), l = wireAccount(liar.address)!;
    await liar.runner.call('keepOld', { ...old, chats: [{ ...old.chats[0]!, owner: l, people: [l, wireAccount(cat.address)!] }] });
    await liar.runner.call('oldSettled', {});
    await liar.runner.call('lookUp', { account: wireAccount(cat.address)! });
    await soon(async () => (await cat.runner.call('chats', {})).filter((x) => x.kind === 'group').length, (n) => n > 1);
    expect((await cat.runner.call('chats', {})).filter((x) => x.kind === 'group')).toHaveLength(2);
    expect((await posts(cat, was)).includes('the first of the new days')).toBe(true);
  }, 90_000);
});
