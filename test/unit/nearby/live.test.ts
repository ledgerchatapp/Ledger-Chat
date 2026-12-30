/**
 * lib/nearby/live.ts with the chat: the message that goes by Bluetooth and by the internet is one message, whichever comes first;
 * the keys travel in the encrypted chat and never show; and what is deleted, or signed out of, is gone here too.
 * Ana is the app as it is, with the app's database. Bruno is another phone (phone.ts).
 */
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { onceRead } from '@/lib/chat/burn';
import { Phone } from './phone';

const h = vi.hoisted(() => ({ phone: null as unknown as import('./phone').Phone, sent: [] as Array<{ from: string; content: string }>, peers: {} as Record<string, string> }));
vi.mock('@/lib/nearby/bridge', async (real) => ({ ...(await real<object>()), startBridge: () => {}, bridge: { listen: (f: never) => h.phone.listen(f), post: (m: never) => h.phone.post(m) } }));
vi.mock('@/lib/chat/blockList', () => ({ isPeerBlocked: async () => false }));
vi.mock('@/lib/xmtp/client', () => ({
  sendMessage: async (_c: unknown, _p: string, content: string) => { h.sent.push({ from: 'inboxana', content }); return 'id'; },
  getDmId: async () => 'dm1',
  extractPeerAddress: async () => h.peers.bruno,
}));

import * as live from '@/lib/nearby/live';
import { Near, type Incoming } from '@/lib/nearby/near';
import { pqTransform } from '@/lib/xmtp/pq-bridge';
import { nearHere } from '@/lib/nearby/mark';
import { chatDB } from '@/lib/chat/indexeddb';
import { MOVED_EVENT } from '@/lib/xmtp/settle';

const ANA = `0x${'a'.repeat(40)}`, BRUNO = `0x${'b'.repeat(40)}`;
h.peers.bruno = BRUNO;
const client = { inboxId: 'inboxana', conversations: { getConversationById: async () => ({ peerInboxId: async () => 'inboxbruno' }) } };
const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const until = async (ok: () => unknown) => { for (let i = 0; i < 400; i++) { if (await ok()) return; await tick(5); } throw new Error('it never happened'); };
let bruno: Near, his: Phone, got: Incoming[], seen: Array<{ name: string; detail: Record<string, unknown> }>, n = 0;
const store = new Map<string, string>();

const meet = async () => { await bruno.settled(); await live.near()!.settled(); Phone.meet(h.phone, his); await bruno.settled(); await live.near()!.settled(); };
const xmtp = (id: string, content: string, at: number, from = 'inboxbruno') => ({ id, content, senderInboxId: from, sentAtNs: BigInt(at) * 1_000_000n, conversationId: 'dm1' });
const stored = async () => (await chatDB.getMessagesForConversation(`dm-${BRUNO}`, 50)) as Array<{ id: string; content: string }>;

beforeEach(async () => {
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); }, removeItem: (k: string) => { store.delete(k); } });
  const target = new EventTarget();
  vi.stubGlobal('window', Object.assign(target, { localStorage, indexedDB, location: { origin: 'https://ledgerchat.org' } }));
  vi.stubGlobal('CustomEvent', class extends Event { detail: unknown; constructor(t: string, o: { detail: unknown }) { super(t); this.detail = o.detail; } });
  h.phone = new Phone(++n * 100_000); his = new Phone(++n * 100_000);
  await live.leaveNear(); // a new phone each time
  h.sent = []; got = []; seen = [];
  for (const name of [live.NEAR_IN, live.NEAR_DELIVERED, MOVED_EVENT]) target.addEventListener(name, (e) => seen.push({ name, detail: (e as CustomEvent).detail }));
  await chatDB.deleteMessages((await stored()).map((m) => m.id));
  bruno = new Near(BRUNO, { bridge: his, incoming: (m) => { got.push(m); } }).start();
  live.startNear(ANA);
  await tick();
  // Each turns it on; the keys go through the chat as any message, and are read where every message is read.
  await live.enableNear(client, BRUNO, 'Bruno');
  const asBruno = async () => { for (const m of h.sent.splice(0)) await bruno.control({ content: m.content, from: 'inboxana', me: 'inboxbruno', peer: ANA, name: 'Ana', here: true, send: async (c) => { back.push(c); } }); };
  const back: string[] = [];
  await asBruno();
  await bruno.enable({ peer: ANA, name: 'Ana', inbox: 'inboxana', me: 'inboxbruno', send: async (c) => { back.push(c); } });
  for (const [i, c] of back.entries()) expect(await pqTransform(client as never, xmtp(`k${n}-${i}`, c, Date.now()))).toBeNull();
  await until(async () => live.nearWith((await live.near()!.contacts())[0]) === 'ready');
  await tick(20);
  await asBruno();
  await until(async () => (await bruno.contacts())[0]?.sessions.length);
});

describe('one message, two ways', () => {
  it('by Bluetooth first: it shows, and the copy by the internet takes its place', async () => {
    const at = Date.now();
    await bruno.write(ANA, 'estoy en la salida 3', { at });
    await meet();
    expect(seen.map((e) => e.name)).toEqual([live.NEAR_IN]);
    const near = String(seen[0].detail.id);
    expect(seen[0].detail).toMatchObject({ content: 'estoy en la salida 3', senderAddress: BRUNO, senderInboxId: 'inboxbruno' });
    expect((await stored()).map((m) => m.content)).toEqual(['estoy en la salida 3']);
    expect(await pqTransform(client as never, xmtp('real-1', 'estoy en la salida 3', at + 9_000))).not.toBeNull();
    await until(() => seen.length === 2);
    expect(seen[1]).toEqual({ name: MOVED_EVENT, detail: { from: near, to: 'real-1', by: 'inboxbruno' } });
  });
  it('by the internet first: the one by Bluetooth does not show again', async () => {
    const at = Date.now();
    await bruno.write(ANA, 'ya voy', { at });
    await chatDB.saveMessagesIfAbsent([{ id: 'real-2', senderInboxId: 'inboxbruno', senderAddress: BRUNO, content: 'ya voy', sentAtNs: at + 500, conversationId: `dm-${BRUNO}` }]);
    await meet();
    expect(seen).toEqual([]);
    expect((await stored()).map((m) => m.id)).toEqual(['real-2']);
  });
  it('the same words twice are two messages', async () => {
    const at = Date.now();
    await bruno.write(ANA, 'ok', { at });
    await bruno.write(ANA, 'ok', { at: at + 1 });
    await meet();
    expect(seen.filter((e) => e.name === live.NEAR_IN)).toHaveLength(2);
    await pqTransform(client as never, xmtp('real-3', 'ok', at + 1000));
    await pqTransform(client as never, xmtp('real-3', 'ok', at + 1000)); // read again: it takes no second one
    await pqTransform(client as never, xmtp('real-4', 'ok', at + 1001));
    await until(() => seen.filter((e) => e.name === MOVED_EVENT).length === 2);
    expect(new Set(seen.filter((e) => e.name === MOVED_EVENT).map((e) => e.detail.from)).size).toBe(2);
  });
  it('the same words of somebody else, or from before, are another message', async () => {
    const at = Date.now();
    await bruno.write(ANA, 'hola', { at });
    await meet();
    await pqTransform(client as never, xmtp('real-5', 'hola', at + 1000, 'inboxeva'));
    await pqTransform(client as never, xmtp('real-6', 'hola', at - 60_000));
    await tick(30);
    expect(seen.map((e) => e.name)).toEqual([live.NEAR_IN]);
  });
  it('one of ours: when it arrives, the bubble that says so is the one there is now', async () => {
    expect(await live.sendNear(BRUNO, 'te espero', Date.now(), 'optimistic-7-1')).toBe('sent');
    live.sentTwice(BRUNO, 'optimistic-7-1', 'real-8');
    await until(() => live.near()!.has(BRUNO, true, 'real-8'));
    await meet();
    expect(got.map((m) => m.text)).toEqual(['te espero']);
    await meet();
    expect(seen).toContainEqual({ name: live.NEAR_DELIVERED, detail: { peer: BRUNO, id: 'real-8' } });
  });
});

describe('what is kept', () => {
  it('a disappearing message disappears', async () => {
    await bruno.write(ANA, '__BURN_60__::la clave es 4417', { at: Date.now() - 3_600_000 });
    await meet();
    // An hour on the way does not count: it waits to be read (lib/chat/burn.ts).
    expect(seen[0].detail).toMatchObject({ content: 'la clave es 4417', burnAtNs: onceRead(60) });
  });
  it('deleted in the chat, deleted here', async () => {
    await live.sendNear(BRUNO, 'borrar', Date.now(), 'optimistic-8-1');
    await chatDB.deleteMessages(['optimistic-8-1']);
    await until(async () => (await live.near()!.thread(BRUNO)).length === 0);
  });
  it('signing out stops the app and leaves nothing', async () => {
    expect(nearHere()).toBe(true);
    expect(live.nearAccount()).toBe(ANA);
    await live.leaveNear();
    expect(h.phone.log.at(-1)).toEqual({ op: 'off' });
    expect(nearHere()).toBe(false);
    expect(live.nearAccount()).toBeNull();
    expect(await live.sendNear(BRUNO, 'x', Date.now(), 'y')).toBe('off');
    expect(await new Near(ANA, { bridge: h.phone }).contacts()).toEqual([]);
  });
});

// Last: it loads the modules again, as the app does when it opens.
describe('opened again', () => {
  it('after closing the app, the copy by the internet is still recognised', async () => {
    const at = Date.now();
    await bruno.write(ANA, 'mañana', { at });
    await meet();
    live.near()!.stop();
    vi.resetModules();
    const again = await import('@/lib/nearby/live');
    again.startNear(ANA);
    await tick(50);
    again.arrivedTwice(xmtp('real-7', 'mañana', at + 1000));
    await until(() => seen.some((e) => e.name === MOVED_EVENT));
  });
});
