import { vi } from 'vitest';
/**
 * One message, sent twice (31 Dec 2026). Seen in the app between two browsers: a video chosen once arrived twice, and so did three
 * messages. Two ways, both with a slow phone or network: a new try made another message while the first was still being made, and
 * the outbox did not find the message by its hour when this clock was ahead of the server's.
 */
vi.mock('@xmtp/browser-sdk', () => ({ Client: {}, Utils: class { async init() {} async getInboxIdForIdentifier() { return 'inbox'; } close() {} } }));
import { flushOutbox, leaveParked, madeAs, park, takenIds, type OutboxItem, type OutboxStore } from '@/lib/chat/outbox';

const PEER = '0x' + 'a'.repeat(40);
const S = 1_000_000_000n;
interface M { id: string; content: string; senderInboxId: string; sentAtNs: bigint; deliveryStatus: string }

/** A chat whose server gives each message its own hour, `ahead` ms before this clock, and that takes `slow` ms to make one. */
function chat({ slow = 0, ahead = 0 } = {}) {
  const how = { slow };
  const all: M[] = [];
  const dm: any = {
    id: 'c1', async sync() {}, async peerInboxId() { return 'inbox-peer'; },
    async sendOptimistic(content: string) {
      await new Promise((r) => setTimeout(r, how.slow));
      const m = { id: `m${all.length + 1}`, content, senderInboxId: 'inbox-me', sentAtNs: BigInt(Date.now() - ahead) * 1_000_000n, deliveryStatus: 'unpublished' };
      all.push(m); return m.id;
    },
    async publishMessages() { all.forEach((m) => { m.deliveryStatus = 'published'; }); },
    async messages(q: { sentAfterNs?: bigint } = {}) { return all.filter((m) => q.sentAfterNs === undefined || m.sentAtNs > q.sentAfterNs); },
  };
  const conversations = { newDmWithIdentifier: async () => dm, getDmByIdentifier: async () => dm, getMessageById: async (id: string) => all.find((m) => m.id === id), sync: async () => {}, listDms: async () => [dm] };
  return { all, how, client: { inboxId: 'inbox-me', conversations } as any };
}
const mem = (items: OutboxItem[] = []): OutboxStore & { items: OutboxItem[] } => { const s = { items, read: () => [...s.items], write: (x: OutboxItem[]) => { s.items = x; } }; return s; };

beforeEach(() => { vi.resetModules(); vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

describe('a message that takes long to be made', () => {
  it('is waited for, and not made again by the next try', async () => {
    const { sendMessage } = await import('@/lib/xmtp/client');
    const { all, client } = chat({ slow: 12_000 }), made = vi.fn();
    const sent = sendMessage(client, PEER, 'hola', undefined, made);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(await sent).toBe('m1');
    expect(all.map((m) => m.content)).toEqual(['hola']);
    expect(made.mock.calls).toEqual([['m1']]);
  });
  it('called "not sent" after a minute, and sent again by the person, is still that one', async () => {
    const { sendMessage } = await import('@/lib/xmtp/client');
    const { all, how, client } = chat({ slow: 90_000 });
    const first = sendMessage(client, PEER, 'hola').then(() => 'sent', () => 'not sent');
    await vi.advanceTimersByTimeAsync(70_000);
    expect(await first).toBe('not sent');
    const again = sendMessage(client, PEER, 'hola');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(await again).toBe('m1');
    expect(all).toHaveLength(1);
    // The same words later are another message.
    how.slow = 0;
    const later = sendMessage(client, PEER, 'hola');
    await vi.advanceTimersByTimeAsync(1_000);
    await later;
    expect(all).toHaveLength(2);
  });
  it('one that could not be made is made again', async () => {
    const { sendMessage } = await import('@/lib/xmtp/client');
    const { all, client } = chat();
    const dm = await client.conversations.newDmWithIdentifier(), real = dm.sendOptimistic;
    dm.sendOptimistic = vi.fn(async () => { dm.sendOptimistic = real; throw new Error('the engine was closing'); });
    const sent = sendMessage(client, PEER, 'hola');
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await sent).toBe('m1');
    expect(all).toHaveLength(1);
  });
  it('the same in a group', async () => {
    const { sendGroupMessage } = await import('@/lib/xmtp/groups');
    const { all, client } = chat({ slow: 20_000 }), dm = await client.conversations.newDmWithIdentifier();
    const group = { ...dm, id: 'f'.repeat(32), isActive: async () => true, consentState: async () => 1, updateConsentState: async () => {} };
    client.conversations.getConversationById = async () => group; client.conversations.syncAll = async () => {};
    const sent = sendGroupMessage(client, group.id, 'hola');
    await vi.advanceTimersByTimeAsync(120_000);
    expect(await sent).toBe('m1');
    expect(all).toHaveLength(1);
  });
});

describe('what waits in the outbox', () => {
  const pass = async (client: any, store: OutboxStore) => {
    const { outboxPass } = await import('@/lib/xmtp/client');
    const p = outboxPass(client, PEER, (send) => send(), takenIds(store.read()));
    const done = flushOutbox(store, { send: (peer, text, id) => p.send(peer, text, id ? (made) => madeAs(store, id, made) : undefined), alreadySent: (peer, text, at, _id, sentAs) => p.alreadySent(peer, text, at, sentAs), isBlocked: () => false, isStale: () => false });
    await vi.advanceTimersByTimeAsync(120_000);
    return done;
  };
  it('is found by its id with a clock nine minutes ahead of the server', async () => {
    const { sendMessage } = await import('@/lib/xmtp/client');
    const { all, client } = chat({ ahead: 9 * 60_000 }), store = mem();
    park(store, { id: 'opt1', peer: PEER, content: 'hola', at: Date.now() });
    const sent = sendMessage(client, PEER, 'hola', undefined, (id) => madeAs(store, 'opt1', id));
    await vi.advanceTimersByTimeAsync(1_000); await sent;
    leaveParked(store, 'opt1');
    expect(await pass(client, store)).toMatchObject({ found: 1, sent: 0 });
    expect(all).toHaveLength(1);
    expect(store.read()).toEqual([]);
  });
  it('and two with the same words are still two', async () => {
    const { all, client } = chat(), at = Date.now();
    all.push({ id: 'm1', content: 'ok', senderInboxId: 'inbox-me', sentAtNs: BigInt(at) * 1_000_000n + S, deliveryStatus: 'published' });
    // The first was never made. The second is m1: the first cannot pass for it.
    const store = mem([{ id: 'x1', peer: PEER, content: 'ok', at }, { id: 'x2', peer: PEER, content: 'ok', at, sentAs: 'm1' }]);
    expect(await pass(client, store)).toMatchObject({ found: 1, sent: 1 });
    expect(all).toHaveLength(2);
  });
  it('one deleted while the pass runs is not sent', async () => {
    const { all, client } = chat(), store = mem([{ id: 'x1', peer: PEER, content: 'uno', at: Date.now() }, { id: 'x2', peer: PEER, content: 'dos', at: Date.now() }]);
    const keep = store.write;
    store.write = (x) => { keep(x); store.write = keep; store.items = store.items.filter((i) => typeof i === 'string' || i.id !== 'x2'); };
    await pass(client, store);
    expect(all.map((m) => m.content)).toEqual(['uno']);
  });
});
