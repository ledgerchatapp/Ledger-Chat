// @vitest-environment jsdom
/**
 * Writing in an encrypted community before any device lets you in (lib/communities/door.ts, 28 Dec 2026). The network is played
 * here with its rules; with the real SDK in a browser, scripts/xmtp/community-door.mjs.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { doorName, noteChannels, readDoors, unwrapDoorPost, wrapDoorPost } from '@/lib/communities/door';
import { postThroughDoor } from '@/lib/communities/door-send';
import { absorbHistory, memoryHistoryStore, parseHistoryControl, setHistoryStoreForTests } from '@/lib/communities/mls-history-backfill';
import { readChannelPosts, syncCommunitiesMlsMembership, syncGroupMembers } from '@/lib/communities/mls';
import { markWaitingHere } from '@/lib/communities/waiting-here';
import { isProtocolContent } from '@/lib/xmtp/message-kind';
import { isCommunityGroup } from '@/lib/communities/group-marker';

const A = (n: number) => '0x' + n.toString(16).padStart(40, '0');
const OWNER = A(1), ANA = A(2), LEO = A(3), OUT = A(9);
const inbox = (a: string) => `inbox-${a.toLowerCase().slice(-4)}`;
let n = 0;

/** A network where a person can be put in a group without being there, as in MLS. */
function network() {
  const groups: any[] = [];
  const absent = new Set<string>(); // no messages yet
  let clock = 1_000;
  const client = (me: string) => {
    const self = inbox(me);
    const view = (g: any): any => ({
      id: g.id, name: g.name, description: g.description, createdAtNs: BigInt(g.at) * 1_000_000n,
      members: async () => [...g.people].map(([i, p]: any) => ({ inboxId: i, accountIdentifiers: [{ identifier: p.address, identifierKind: 'Ethereum' }], installationIds: [], permissionLevel: p.level })),
      isSuperAdmin: async (i: string) => g.people.get(i)?.level === 'SuperAdmin', isAdmin: async () => false, isActive: async () => true,
      sync: async () => {}, consentState: async () => 1, messages: async () => g.msgs.map((m: any) => ({ ...m })),
      addMembersByIdentifiers: async (l: { identifier: string }[]) => { if (l.some((x) => absent.has(x.identifier.toLowerCase()))) throw new Error('no inbox'); for (const x of l) g.people.set(inbox(x.identifier), { address: x.identifier.toLowerCase(), level: 'Member' }); },
      addMembers: async () => {},
      removeMembers: async (l: string[]) => { if (g.stuck) throw new Error('refused'); for (const i of l) g.people.delete(i); },
      sendOptimistic: async (content: string) => { const id = `m${++n}`; g.msgs.push({ id, senderInboxId: self, content, sentAtNs: BigInt(++clock) * 1_000_000n, deliveryStatus: 'published', kind: 'application' }); return id; },
      publishMessages: async () => {},
    });
    const make = async (l: { identifier: string }[], o: any) => {
      if (l.some((x) => absent.has(x.identifier.toLowerCase()))) throw new Error('no inbox');
      const g = { id: (++n).toString(16).padStart(32, '0'), name: o.name, description: o.description, permissions: o.permissions, at: ++clock, msgs: [] as any[], people: new Map<string, any>([[self, { address: me, level: 'SuperAdmin' }]]) };
      for (const x of l) g.people.set(inbox(x.identifier), { address: x.identifier.toLowerCase(), level: 'Member' });
      groups.push(g);
      return view(g);
    };
    const mine = () => groups.filter((g) => g.people.has(self));
    return {
      inboxId: self,
      conversations: {
        sync: async () => {}, syncAll: async () => {},
        listGroups: async () => mine().map(view),
        getConversationById: async (id: string) => { const g = mine().find((x) => x.id === id); return g ? view(g) : undefined; },
        getMessageById: async (id: string) => groups.flatMap((g) => g.msgs).find((m) => m.id === id),
        newGroupWithIdentifiers: make, newGroupOptimistic: (o: any) => make([], o),
      },
    };
  };
  return { groups, absent, client };
}

const GID = 'ab'.repeat(16);
const community = (gid: string, ...people: string[]): any => ({ id: 'c1', communityMls: true, ownerAddress: OWNER, channels: [{ id: 'ch1', name: 'general', xmtpGroupId: gid }], members: people.map((walletAddress) => ({ walletAddress, role: walletAddress === OWNER ? 'ADMIN' : 'MEMBER' })) });
const texts = (l: { content: string }[]) => l.map((m) => m.content);

beforeEach(() => { vi.spyOn(console, 'log').mockImplementation(() => {}); vi.spyOn(console, 'warn').mockImplementation(() => {}); localStorage.clear(); setHistoryStoreForTests(memoryHistoryStore()); });

describe('writing from outside the channel', () => {
  it('goes out with nobody else there, once for each post, through one door that only its maker runs', async () => {
    const w = network(), ana = w.client(ANA), c = community(GID, OWNER, ANA);
    await Promise.all([postThroughDoor(ana, c, 'ch1', ANA, 'alo'), postThroughDoor(ana, c, 'ch1', ANA.toUpperCase().replace('0X', '0x'), 'hay alguien')]);
    expect(w.groups).toHaveLength(1);
    expect(w.groups[0]).toMatchObject({ name: doorName('c1', 'ch1'), permissions: 1 });
    expect([...w.groups[0].people.keys()].sort()).toEqual([inbox(OWNER), inbox(ANA)]);
    expect(isCommunityGroup(w.groups[0])).toBe(true); // no version of the app shows it among the chats
    for (const m of w.groups[0].msgs) expect(isProtocolContent(m.content)).toBe(true); // nor its posts as they are
    noteChannels(c);
    expect(texts(await readDoors(w.client(OWNER), GID))).toEqual(['alo', 'hay alguien']);
    expect((await readDoors(w.client(OWNER), GID))[0]).toMatchObject({ authorAddress: ANA, senderInboxId: inbox(ANA) });
  });
  it('whoever joined later is brought in, and whoever was taken out does not read what comes after', async () => {
    const w = network(), ana = w.client(ANA);
    await postThroughDoor(ana, community(GID, OWNER, ANA, LEO), 'ch1', ANA, 'uno');
    await postThroughDoor(ana, community(GID, OWNER, ANA, A(4)), 'ch1', ANA, 'dos');
    expect(w.groups).toHaveLength(1);
    expect([...w.groups[0].people.keys()].sort()).toEqual([OWNER, ANA, A(4)].map(inbox).sort());
  });
  it('if somebody cannot be taken out, or the list is not complete, nothing is sent', async () => {
    const w = network(), ana = w.client(ANA);
    await postThroughDoor(ana, community(GID, OWNER, ANA, LEO), 'ch1', ANA, 'uno');
    w.groups[0].stuck = true;
    await expect(postThroughDoor(ana, community(GID, OWNER, ANA), 'ch1', ANA, 'dos')).rejects.toThrow();
    await expect(postThroughDoor(ana, { ...community(GID, OWNER, ANA), _count: { members: 5 } }, 'ch1', ANA, 'tres')).rejects.toThrow();
    expect(w.groups[0].msgs).toHaveLength(1);
  });
  it('nor by somebody whom the server does not list, nor to nobody', async () => {
    const w = network();
    await expect(postThroughDoor(w.client(OUT), community(GID, OWNER, ANA), 'ch1', OUT, 'x')).rejects.toThrow();
    expect(w.groups).toHaveLength(0);
    w.absent.add(OWNER);
    await expect(postThroughDoor(w.client(ANA), community(GID, OWNER, ANA), 'ch1', ANA, 'x')).rejects.toThrow('nobody');
    expect(w.groups.flatMap((g) => g.msgs)).toEqual([]);
    w.absent.clear(); // the owner opens the app for the first time
    await postThroughDoor(w.client(ANA), community(GID, OWNER, ANA), 'ch1', ANA, 'x');
    expect(w.groups).toHaveLength(1);
  });
  it('somebody without messages does not keep the others out', async () => {
    const w = network(); w.absent.add(LEO);
    await postThroughDoor(w.client(ANA), community(GID, OWNER, ANA, LEO, A(4)), 'ch1', ANA, 'x');
    expect([...w.groups.at(-1).people.keys()].sort()).toEqual([OWNER, ANA, A(4)].map(inbox).sort());
  });
  it('a community larger than a group: the owner is in, and it stays within what the network takes', async () => {
    const w = network(), many = Array.from({ length: 300 }, (_, i) => A(100 + i));
    await postThroughDoor(w.client(ANA), community(GID, ...many, ANA, OWNER), 'ch1', ANA, 'x');
    expect(w.groups[0].people.size).toBe(250);
    expect(w.groups[0].people.has(inbox(OWNER))).toBe(true);
    await postThroughDoor(w.client(ANA), community(GID, ...many, ANA, OWNER), 'ch1', ANA, 'y');
    expect(w.groups[0].people.size).toBe(250);
  });
});

describe('what is read at the doors', () => {
  it('only the maker, only a member, only this channel', async () => {
    const w = network(), c = community(GID, OWNER, ANA, LEO);
    await postThroughDoor(w.client(ANA), c, 'ch1', ANA, 'de ana');
    const door = await w.client(LEO).conversations.getConversationById(w.groups[0].id);
    await door!.sendOptimistic(wrapDoorPost('c1', 'ch1', 'de leo en la puerta de ana'));
    const own = await w.client(ANA).conversations.getConversationById(w.groups[0].id);
    await own!.sendOptimistic(wrapDoorPost('c2', 'ch1', 'de otra comunidad'));
    await own!.sendOptimistic('sin envolver');
    // A stranger makes one that looks the same.
    const fake = await w.client(OUT).conversations.newGroupWithIdentifiers([{ identifier: OWNER }], { name: doorName('c1', 'ch1'), description: 'hl.community.v1' });
    await fake.sendOptimistic(wrapDoorPost('c1', 'ch1', 'intruso'));
    noteChannels(c);
    expect(texts(await readDoors(w.client(OWNER), GID))).toEqual(['de ana']);
    // Two people run it: nobody knows whose it is.
    w.groups[0].people.get(inbox(LEO)).level = 'SuperAdmin';
    expect(await readDoors(w.client(OWNER), GID)).toEqual([]);
  });
  it('the number that our engine gives counts as the word of the SDK', async () => {
    const w = network(), c = community(GID, OWNER, ANA);
    await postThroughDoor(w.client(ANA), c, 'ch1', ANA, 'x');
    w.groups[0].people.get(inbox(ANA)).level = 2; w.groups[0].people.get(inbox(OWNER)).level = 0;
    noteChannels(c);
    expect(texts(await readDoors(w.client(OWNER), GID))).toEqual(['x']);
  });
  it('a post keeps what it says, separators included', () => {
    expect(unwrapDoorPost('c1', 'ch1', wrapDoorPost('c1', 'ch1', 'a::b\n{"c":1}'))).toBe('a::b\n{"c":1}');
    for (const no of ['', 'hola', wrapDoorPost('c1', 'ch1', ''), wrapDoorPost('c1', 'ch2', 'x'), null, {}]) expect(unwrapDoorPost('c1', 'ch1', no)).toBeNull();
  });
  it('an unknown channel or a device that does not answer: nothing, never an error', async () => {
    expect(await readDoors(network().client(ANA), 'ff'.repeat(16))).toEqual([]);
    noteChannels(community(GID, OWNER, ANA));
    expect(await readDoors({ conversations: { listGroups: async () => { throw new Error('x'); } } }, GID)).toEqual([]);
  });
});

describe('with the history of the channel', () => {
  const ctx = { wallet: ANA, communityId: 'c1', groupId: GID, selfInbox: inbox(ANA) };
  const m = (id: string, createdAt: number, more = {}) => ({ id, senderInboxId: 'x', content: id, createdAt, ...more });
  it('a door does not say since when this device reads: later copies from others still count', async () => {
    const cap = { ...m('cap', 50), content: `__HL_HIST_CAP__::${JSON.stringify({ v: 1, cid: 'k', i: 0, n: 1, msgs: [m('antes', 5), m('entre', 20)] })}` };
    const r = await absorbHistory(ctx, [cap, m('dentro', 60)], undefined, [m('puerta', 10)]);
    expect(r.history.map((x) => x.id)).toEqual(['antes', 'puerta', 'entre', 'dentro']);
  });
  it('and stays after whoever wrote it leaves the community', async () => {
    await absorbHistory(ctx, [], undefined, [m('puerta', 10)]);
    expect((await absorbHistory(ctx, [m('dentro', 60)])).history.map((x) => x.id)).toEqual(['puerta', 'dentro']);
  });
  it('whoever lets people in hands over what was written at the doors', async () => {
    const w = network(), owner = w.client(OWNER);
    const g = await owner.conversations.newGroupOptimistic({ name: 'Club · general', description: 'hl.community.v1' });
    const c = community(g.id, OWNER, ANA);
    await postThroughDoor(w.client(ANA), c, 'ch1', ANA, 'desde fuera');
    await syncGroupMembers(owner, g.id, c, OWNER);
    const caps = () => w.groups[0].msgs.map((x: any) => parseHistoryControl(x.content)).filter((x: any) => x?.kind === 'cap');
    await vi.waitFor(() => expect(caps()).toHaveLength(1)); // sent by itself after letting somebody in
    expect(caps()[0].chunk.msgs).toEqual([expect.objectContaining({ content: 'desde fuera', authorAddress: ANA })]);
    expect(texts(await readChannelPosts(owner, g.id, { held: true })).filter((t) => !t.startsWith('__'))).toEqual(['desde fuera']);
  });
});

it('the device that waits does not answer itself as if it were another one', async () => {
  const said: any[] = [];
  const f = (async (_u: string, init?: any) => { if (init?.method === 'POST') said.push(JSON.parse(init.body)); return { ok: true, json: async () => ({ community: community(GID, OWNER, ANA) }) }; }) as unknown as typeof fetch;
  const client = network().client(ANA);
  markWaitingHere('c1', true);
  await syncCommunitiesMlsMembership(client, ANA, f, 0, true, new Set(['c1']));
  expect(said).toEqual([]);
  markWaitingHere('c1', false);
  await syncCommunitiesMlsMembership(client, ANA, f, 0, true, new Set(['c1']));
  expect(said).toEqual([{ communityId: 'c1', report: { [GID]: 'outside' } }]);
});
