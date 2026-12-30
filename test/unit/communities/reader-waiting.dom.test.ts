// @vitest-environment jsdom
/**
 * The real community screen with a device that is not in the encrypted channel yet (22 Dec 2026): a
 * network that never answers does not hold it, and what is written meanwhile survives closing the app
 * and goes out once. Only the network (XMTP client and fetch) is played.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { CommunityReader } from '@/components/communities/CommunityReader';
import { memoryHistoryStore, setHistoryStoreForTests } from '@/lib/communities/mls-history-backfill';
import { loadQueuedPosts } from '@/lib/communities/queued-posts';

const ME = '0x' + 'a'.repeat(40), OWNER = '0x' + 'b'.repeat(40), GID = 'a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5';
const community = {
  id: 'c1', name: 'Club', communityMls: true, isPrivate: false, ownerAddress: OWNER, membersComplete: true,
  members: [{ walletAddress: OWNER, role: 'OWNER' }, { walletAddress: ME, role: 'MEMBER' }], channels: [{ id: 'ch', name: 'general', xmtpGroupId: GID }],
};
// The posts route answers 410 for an encrypted community, as the real one does.
const fetchImpl = (async (u: string) => (/\/posts(\?|$)/.test(String(u))
  ? new Response(JSON.stringify({ code: 'COMMUNITY_MLS' }), { status: 410 })
  : new Response(JSON.stringify(String(u).endsWith('/communities/c1') ? { community: { ...community, channels: [{ ...community.channels[0], xmtpGroupId: groupNow }] } } : {}), { status: 200 }))) as unknown as typeof fetch;
/** The group that the server says the channel uses. */
let groupNow = GID;

type Msg = { id: string; senderInboxId: string; content: string; sentAtNs: bigint; deliveryStatus?: string };
function network() {
  const n = { inGroup: false, answers: true, doors: true, refuses: false, sent: [] as Msg[], atDoor: [] as Msg[], made: 0, syncs: 0 };
  const forever = () => new Promise<never>(() => {});
  const reply = async () => { n.syncs++; if (!n.answers) await forever(); };
  const group = {
    get id() { return groupNow; }, consentState: async () => 1, isActive: async () => true, sync: async () => {}, members: async () => [], messages: async () => [...n.sent],
    addMembers: async () => {}, addMembersByIdentifiers: async () => {}, stream: async () => ({ async *[Symbol.asyncIterator]() { await forever(); }, return: async () => {} }),
    sendOptimistic: async (content: string) => { const id = `net-${n.sent.length}`; n.sent.push({ id, senderInboxId: 'me', content, sentAtNs: BigInt(Date.now()) * 1_000_000n }); return id; },
    publishMessages: async () => { if (n.refuses) throw new Error('connection refused'); },
  };
  // The group that this person makes to write until somebody lets them in (lib/communities/door.ts).
  let door: any = null;
  const people = (level: string | number, ...l: [string, string][]) => l.map(([inboxId, identifier], i) => ({ inboxId, accountIdentifiers: [{ identifier, identifierKind: 'Ethereum' }], installationIds: [], permissionLevel: i ? 'Member' : level }));
  const newGroupWithIdentifiers = async (_l: unknown, o: { name: string; description: string }) => {
    if (!n.doors) throw new Error('refused');
    n.made++;
    door = {
      ...group, id: 'd'.repeat(32), name: o.name, description: o.description, createdAtNs: 1n, members: async () => people('SuperAdmin', ['me', ME], ['owner', OWNER]), messages: async () => [...n.atDoor],
      sendOptimistic: async (content: string) => { const id = `door-${n.atDoor.length}`; n.atDoor.push({ id, senderInboxId: 'me', content, sentAtNs: BigInt(Date.now()) * 1_000_000n }); return id; },
    };
    return door;
  };
  const groups = () => [...(n.inGroup ? [group] : []), ...(door ? [door] : [])];
  const client = {
    inboxId: 'me', installationId: 'i', preferences: { inboxStateFromInboxIds: async (ids: string[]) => ids.map((inboxId) => ({ inboxId, accountIdentifiers: [{ identifier: ME, identifierKind: 'Ethereum' }], identifiers: [{ identifier: ME, identifierKind: 'Ethereum' }], installations: [] })) },
    conversations: { getConversationById: async (id: string) => groups().find((g) => g.id === id) ?? null, sync: reply, syncAll: reply, listGroups: async () => groups(), newGroupWithIdentifiers, newGroupOptimistic: async (o: { name: string; description: string }) => newGroupWithIdentifiers([], o) },
  };
  return { n, client };
}

let root: Root | null = null, box: HTMLElement;
const flush = async (ms: number) => { for (let t = 0; t < ms; t += 250) await act(async () => { await vi.advanceTimersByTimeAsync(250); }); };
const open = async (client: unknown) => {
  box = document.createElement('div'); document.body.append(box);
  root = createRoot(box);
  await act(async () => { root!.render(React.createElement(CommunityReader, { communityId: 'c1', myAddress: ME, onBack: () => {}, onManage: () => {}, fetchImpl, xmtpClient: client })); });
};
const close = async () => { await act(async () => { root?.unmount(); }); root = null; box?.remove(); };
const write = async (text: string) => {
  const field = box.querySelector('textarea')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(field, text);
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await act(async () => { field.form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
};
const button = (label: string) => [...box.querySelectorAll('button')].find((b) => b.textContent?.trim() === label);
const mine = (n: { sent: Msg[] }) => n.sent.filter((m) => !m.content.startsWith('__')).map((m) => m.content);

beforeEach(() => {
  (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
  (globalThis as Record<string, unknown>).React = React; // the test transform compiles JSX to React.createElement
  vi.useFakeTimers({ shouldAdvanceTime: false });
  vi.stubGlobal('fetch', fetchImpl);
  Element.prototype.scrollIntoView ??= () => {};
  (Element.prototype as { scrollTo?: unknown }).scrollTo ??= () => {};
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  localStorage.clear();
  groupNow = GID;
  setHistoryStoreForTests(memoryHistoryStore());
});
afterEach(async () => { await close(); setHistoryStoreForTests(null); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('waiting for the encrypted channel', () => {
  it('while earlier posts are on their way, it does not say that there are none', async () => {
    const { n, client } = network(); n.inGroup = true;
    await open(client); await flush(3_000);
    expect(box.textContent).toContain('Earlier posts are on their way'); expect(box.textContent).not.toContain('No posts yet');
    await flush(62_000);
    expect(box.textContent).toContain('No posts yet'); expect(box.textContent).not.toContain('Earlier posts are on their way');
  });

  it('with a network that never answers, the check ends by itself and can be tapped again', async () => {
    const { n, client } = network();
    n.answers = false;
    await open(client);
    await flush(14_000);
    expect(box.querySelector('[data-testid="mls-access-card"]')).toBeTruthy();
    const b = button('Check access now')!;
    await act(async () => { b.click(); });
    expect(button('Checking…')).toBeTruthy();
    await flush(8_500);
    expect(button('Checking…')).toBeUndefined();
    expect(button('Check access now')!.hasAttribute('disabled')).toBe(false);
  });

  it('what is written while waiting survives closing the app, goes out once on joining, and never again', async () => {
    const { n, client } = network();
    await open(client);
    await flush(2_000);
    await write('hola a todos');
    await flush(500);
    expect(box.textContent).toContain('hola a todos');
    expect(n.sent).toEqual([]);
    await close();

    await open(client); // the app was closed and opened again, still outside
    await flush(2_000);
    expect(box.textContent).toContain('hola a todos');
    n.inGroup = true;
    await flush(6_000);
    expect(mine(n)).toEqual(['hola a todos']);
    expect(await loadQueuedPosts(ME, 'c1', GID)).toEqual([]);
    await close();

    await open(client);
    await flush(6_000);
    expect(mine(n)).toEqual(['hola a todos']);
  });

  it('with nobody there to let them in, what they write goes out in seconds, once, and stays when they are let in', async () => {
    const { n, client } = network();
    await open(client);
    await flush(2_000);
    await write('alo');
    await flush(1_000);
    expect(n.atDoor).toEqual([]); // a device that is open lets them in within a second or two
    await flush(6_000);
    expect(n.atDoor.map((m) => m.content.split('::').at(-1))).toEqual(['alo']);
    expect(box.textContent).toContain('alo');
    expect(box.querySelector('[data-testid="queued-status"]')).toBeNull();
    expect(box.querySelector('[data-testid="mls-access-text"]')!.textContent).toBe('You can write now. Members read your posts when they open Ledger Chat.');
    expect(box.querySelector('[data-testid="mls-access-steps"]')).toBeNull();
    await flush(60_000); // the wait has no end, and it does not matter
    await write('hay alguien');
    await flush(2_000);
    expect(n.atDoor).toHaveLength(2);
    expect(n.made).toBe(1);
    await close();

    await open(client); // still outside: what was written is there, and is not sent again
    await flush(8_000);
    expect(box.textContent).toContain('hay alguien');
    expect(n.atDoor).toHaveLength(2);
    n.inGroup = true;
    await flush(6_000);
    expect(box.querySelector('[data-testid="mls-access-card"]')).toBeNull();
    expect(mine(n)).toEqual([]); // nothing goes out again in the channel
    expect(box.textContent!.split('hay alguien')).toHaveLength(2);
    expect(await loadQueuedPosts(ME, 'c1', GID)).toEqual([]);
    await write('ya dentro');
    await flush(1_000);
    expect(mine(n)).toEqual(['ya dentro']);
    expect(n.atDoor).toHaveLength(2);
  });

  it('if that way fails too, the post waits here, the card says what it depends on, and it is tried again', async () => {
    const { n, client } = network();
    n.doors = false;
    await open(client);
    await flush(2_000);
    await write('alo');
    await flush(8_000);
    expect(n.atDoor).toEqual([]);
    expect(box.querySelector('[data-testid="queued-status"]')).toBeTruthy();
    expect(box.querySelector('[data-testid="mls-access-steps"]')).toBeTruthy();
    n.doors = true;
    await flush(16_000);
    expect(n.atDoor).toHaveLength(1);
    expect(box.querySelector('[data-testid="queued-status"]')).toBeNull();
    expect(box.querySelector('[data-testid="mls-access-steps"]')).toBeNull();
  });

  it('whoever writes as soon as they come in, before the channel was looked for, gets no error: it goes out too', async () => {
    const { n, client } = network();
    n.answers = false; // the network is slow: looking for the channel takes its whole limit
    await open(client);
    await write('recién llegado');
    await flush(1_000);
    expect(box.querySelector('[role="alert"]')).toBeNull();
    expect(box.textContent).toContain('Sending…');
    await flush(25_000);
    expect(box.querySelector('[role="alert"]')).toBeNull();
    expect(n.atDoor.map((m) => m.content.split('::').at(-1))).toEqual(['recién llegado']);
  });

  it('and the same when they turn out to be inside: once, in the channel', async () => {
    const { n, client } = network();
    n.inGroup = true;
    await open(client);
    await write('rápido');
    await flush(4_000);
    expect(mine(n)).toEqual(['rápido']);
    expect(n.atDoor).toEqual([]);
    expect(box.querySelector('[data-testid="queued-status"]')).toBeNull();
  });

  it('without the messaging started, what is written waits for it instead of failing', async () => {
    const { n, client } = network();
    n.inGroup = true;
    await open(null);
    await write('pronto');
    await flush(2_000);
    expect(box.querySelector('[role="alert"]')).toBeNull();
    await act(async () => { root!.render(React.createElement(CommunityReader, { communityId: 'c1', myAddress: ME, onBack: () => {}, onManage: () => {}, fetchImpl, xmtpClient: client })); });
    await flush(4_000);
    expect(mine(n)).toEqual(['pronto']);
  });

  it('the owner recreates the channel meanwhile: what waited goes to the new one', async () => {
    const { n, client } = network();
    n.doors = false;
    await open(client);
    await flush(2_000);
    await write('para el nuevo');
    await flush(1_000);
    groupNow = 'f'.repeat(32);
    n.inGroup = true; // whoever makes the new one adds every member to it
    await flush(20_000); // the community is read again every 12 s
    expect(mine(n)).toEqual(['para el nuevo']);
    expect(box.querySelector('[data-testid="queued-status"]')).toBeNull();
  });

  it('a post said to be not sent, that goes out afterwards, is one post and says no more that it failed', async () => {
    const { n, client } = network();
    n.inGroup = true; n.refuses = true;
    await open(client);
    await flush(2_000);
    await write('tarde pero llega');
    await flush(10_000);
    expect(box.querySelector('[role="alert"]')!.textContent).toContain('Not sent.');
    n.refuses = false;
    for (const m of n.sent) m.deliveryStatus = 'published'; // the engine went on by itself
    await flush(16_000);
    expect(box.querySelector('[role="alert"]')).toBeNull();
    expect(box.textContent!.split('tarde pero llega')).toHaveLength(2);
  });
});
