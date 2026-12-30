// @vitest-environment jsdom
/**
 * A message and a call ring with Ledger Chat closed (lib/push/wake, 30 Dec 2026): two people with the real relay
 * (relay/src/push.mjs) between them, and a browser that keeps what it is sent. Only the push service and the chat are stand-ins.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createECDH, randomBytes, webcrypto } from 'node:crypto';
import { readFileSync } from 'node:fs';
// @ts-expect-error plain ESM with JSDoc types, no declaration file
import { PushRegistry } from '../../../../relay/src/push.mjs';
import { isWakeSignal, packOffer, randomId, readOffer, wakeKind, WAKE_SIGNAL } from '@/lib/push/wake/signal';
import { wakerId, wakeRelay } from '@/lib/push/wake/relay';
import { hearWake, wakeAfter } from '@/lib/push/wake/theirs';
import { give, leaveWake, refresh, turnOff, turnOn, wakeIsOn } from '@/lib/push/wake/mine';
import { CONTROL_PREFIXES } from '@/lib/communities/media-index';
import { pushDeviceText, PUSH_DEVICE_COPY } from '@/lib/push/pushStatus';

const ANA = `0x${'a'.repeat(40)}`, BEA = `0x${'b'.repeat(40)}`, CAT = `0x${'c'.repeat(40)}`, GROUP = '9'.repeat(32);
const ana = { inboxId: 'a1'.repeat(32) }, bea = { inboxId: 'b2'.repeat(32) };
const vapid = () => { const e = createECDH('prime256v1'); e.generateKeys(); return { publicKey: e.getPublicKey('base64url'), privateKey: e.getPrivateKey('base64url') }; };

/** The relay, and everything a browser of one person has. The two of them live in one jsdom: each has its own localStorage. */
let relay: { registry: InstanceType<typeof PushRegistry>; key: string; offers: boolean; down: boolean; pushes: string[]; asked: { url: string; init: RequestInit }[]; now: number };
function newRelay() {
  const k = vapid();
  relay = { key: k.publicKey, offers: true, down: false, pushes: [], asked: [], now: 1_000_000, registry: null as never };
  relay.registry = new PushRegistry({ ...k, subject: 'https://r.example', ttlDays: 60, dir: '', againMs: 1 }, async (url: string) => { relay.pushes.push(url); return { status: 201 }; }, () => relay.now);
}
class Browser {
  store = new Map<string, string>();
  sub: any = null;
  registered = false;
  permission: NotificationPermission = 'granted';
  storage = new Proxy({} as Storage, {
    get: (_, k: string) => ({ getItem: (x: string) => this.store.get(x) ?? null, setItem: (x: string, v: string) => void this.store.set(x, v), removeItem: (x: string) => void this.store.delete(x) } as any)[k],
    ownKeys: () => [...this.store.keys()], getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }),
  });
  reg: any = {
    scope: 'https://ledgerchat.org/wake/', active: {}, getNotifications: async () => [], unregister: async () => { this.registered = false; return true; },
    pushManager: {
      getSubscription: async () => this.sub,
      subscribe: async (o: { applicationServerKey: Uint8Array }) => {
        const e = createECDH('prime256v1'); e.generateKeys();
        const keys = { p256dh: e.getPublicKey('base64url'), auth: randomBytes(16).toString('base64url') }, endpoint = `https://fcm.googleapis.com/fcm/send/${randomBytes(4).toString('hex')}`;
        this.sub = { endpoint, options: { applicationServerKey: o.applicationServerKey.slice().buffer }, toJSON: () => ({ endpoint, keys }), unsubscribe: async () => { this.sub = null; return true; } };
        return this.sub;
      },
    },
  };
  use() {
    vi.stubGlobal('localStorage', this.storage);
    vi.stubGlobal('Notification', { permission: this.permission });
    vi.stubGlobal('PushManager', class {});
    Object.defineProperty(window, 'PushManager', { value: class {}, configurable: true });
    Object.defineProperty(window, 'Notification', { value: { permission: this.permission }, configurable: true });
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { getRegistration: async (s: string) => (s === '/wake/' && this.registered ? this.reg : undefined), register: async (_: string, o: { scope: string }) => { expect(o.scope).toBe('/wake/'); this.registered = true; return this.reg; } } });
  }
}
const loud = () => false;
let phone: Browser, other: Browser;

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_PEERJS_HOST', 'relay.example.org');
  vi.stubGlobal('crypto', webcrypto);
  newRelay();
  phone = new Browser(); other = new Browser();
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    if (relay.down) throw new TypeError('Failed to fetch');
    relay.asked.push({ url, init });
    expect(url.startsWith('https://relay.example.org/v0/')).toBe(true);
    const body = init.body ? JSON.parse(String(init.body)) : undefined, answer = (status: number, b?: unknown) => new Response(b === undefined ? null : JSON.stringify(b), { status });
    if (url.endsWith('/info')) return answer(200, { capabilities: { push: relay.offers }, pushPublicKey: relay.offers ? relay.key : null });
    if (url.endsWith('/device') && init.method === 'PUT') { const r = await relay.registry.put(body); return answer(r.status, r.body); }
    if (url.endsWith('/device')) { await relay.registry.forget(body.secret); return answer(204); }
    const r = await relay.registry.wake(body); return answer(r.status, r.body);
  });
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

/** Ana's phone gives its token to these chats; what it writes in them comes back. */
async function anaIsTold(chats: { chat: string; group: boolean }[], paused = loud): Promise<{ chat: string; text: string }[]> {
  phone.use();
  const said: { chat: string; text: string }[] = [];
  expect(await turnOn(ANA, paused)).toBe(true);
  await give(ANA, chats, paused, async (chat, text) => { said.push({ chat, text }); return 'id'; }, 0);
  return said;
}
const hears = (text: string, at = 1n, conversationId = 'dm1') => { other.use(); hearWake(bea, { content: text, senderInboxId: ana.inboxId, conversationId, sentAtNs: at * 10n ** 18n }); };
const dmWithAna = { id: 'dm1', peerInboxId: async () => ana.inboxId };

describe('two people', () => {
  it('Ana closes the app; Bea writes, and Ana’s phone is woken; what goes to the relay names nobody', async () => {
    const said = await anaIsTold([{ chat: BEA, group: false }]);
    expect(said).toHaveLength(1);
    expect(isWakeSignal(said[0].text)).toBe(true);
    hears(said[0].text);
    await wakeAfter(bea, dmWithAna, 'hello');
    await relay.registry.idle();
    expect(relay.pushes).toEqual([phone.sub.endpoint]);
    const sent = JSON.stringify(relay.asked.map((a) => [a.url, a.init.body ?? '']));
    for (const never of [ANA, BEA, ana.inboxId, bea.inboxId, 'hello', 'dm1']) expect(sent.toLowerCase()).not.toContain(never);
    for (const a of relay.asked) expect(a.init.credentials).toBe('omit');
    // The token itself is not in the relay either, only its hash.
    const token = readOffer(said[0].text)!.t;
    expect(JSON.stringify([...relay.registry.wakers.keys()])).not.toContain(token);
    expect([...relay.registry.wakers.keys()]).toEqual([await wakerId(token)]);
  });
  it('a call wakes too; typing, receipts, reactions and our own signals do not', async () => {
    hears((await anaIsTold([{ chat: BEA, group: false }]))[0].text);
    for (const quiet of ['__TYPING__', '__READ__x', '__DELIVERED__x', '__REACT__x', '__SIGNAL_X__', '__CALL_END__', '__EDIT__x', '{"type":"hl.pq_prekey"}', '', ' ']) await wakeAfter(bea, dmWithAna, quiet);
    await relay.registry.idle();
    expect(relay.pushes).toHaveLength(0);
    await wakeAfter(bea, dmWithAna, '__CALL_OFFER__audio');
    expect(JSON.parse(String(relay.asked.at(-1)!.init.body)).kind).toBe('call');
    await relay.registry.idle();
    expect(relay.pushes).toHaveLength(1);
  });
  it('muted: her phone is not woken and Bea is not told; heard again when it is over', async () => {
    const said = await anaIsTold([{ chat: BEA, group: false }]);
    await refresh(ANA, (c) => c === BEA);
    hears(said[0].text);
    await wakeAfter(bea, dmWithAna, 'one');
    await relay.registry.idle();
    expect(relay.pushes).toHaveLength(0);
    expect([...other.store.values()].join()).toContain(readOffer(said[0].text)!.t);
    phone.use(); await refresh(ANA, loud);
    other.use(); await wakeAfter(bea, dmWithAna, 'two'); await relay.registry.idle();
    expect(relay.pushes).toHaveLength(1);
  });
  it('a group has its own token: whoever mutes the group is still told by its people', async () => {
    const said = await anaIsTold([{ chat: BEA, group: false }, { chat: GROUP, group: true }]);
    expect(said.map((s) => readOffer(s.text)!.g)).toEqual([undefined, 1]);
    for (const s of said) hears(s.text, 1n, s.chat === GROUP ? GROUP : 'dm1');
    phone.use(); await refresh(ANA, (c) => c === GROUP);
    other.use();
    await wakeAfter(bea, GROUP, 'to all'); await relay.registry.idle();
    expect(relay.pushes).toHaveLength(0);
    await wakeAfter(bea, dmWithAna, 'to you'); await relay.registry.idle();
    expect(relay.pushes).toHaveLength(1);
  });
  it('nobody passes for another: a token is of who sent it, and one of our own is not kept', async () => {
    other.use();
    const offer = packOffer({ d: randomId(), t: randomId() });
    hearWake(bea, { content: offer, senderInboxId: 'c3'.repeat(32), conversationId: 'dm1', sentAtNs: 10n ** 18n });
    hearWake(bea, { content: offer, senderInboxId: bea.inboxId, conversationId: 'dm1', sentAtNs: 10n ** 18n });
    await wakeAfter(bea, dmWithAna, 'hello');
    expect(relay.asked).toHaveLength(0);
  });
  it('an older message does not bring back an older token', async () => {
    const d = randomId(), older = randomId(), newer = randomId();
    hears(packOffer({ d, t: newer }), 2n); hears(packOffer({ d, t: older }), 1n);
    await wakeAfter(bea, dmWithAna, 'x');
    expect(JSON.parse(String(relay.asked[0].init.body)).tokens).toEqual([newer]);
  });
});

describe('this device', () => {
  it('a stranger gets no token, and each chat is told once', async () => {
    const said = await anaIsTold([{ chat: BEA, group: false }, { chat: BEA, group: false }]);
    expect(said.length).toBeLessThanOrEqual(2);
    phone.use();
    const again: string[] = [];
    await give(ANA, [{ chat: BEA, group: false }], loud, async (c) => { again.push(c); return 'id'; }, 0);
    expect(again).toEqual([]);
    const hook = readFileSync('components/push/useWake.ts', 'utf8');
    expect(hook).toContain('if (alive && await wroteIn(chat, account)');
  });
  it('a token that could not be written in the chat is given the next time', async () => {
    phone.use(); await turnOn(ANA, loud);
    expect(await give(ANA, [{ chat: BEA, group: false }], loud, async () => { throw new Error('no network'); }, 0)).toBe(0);
    expect(await give(ANA, [{ chat: BEA, group: false }], loud, async () => 'id', 0)).toBe(1);
  });
  it('a relay that wakes nobody: it is off, nothing is asked of the browser, and Settings does not promise it', async () => {
    phone.use(); relay.offers = false;
    expect(await turnOn(ANA, loud)).toBe(false);
    expect([wakeIsOn(), phone.registered, phone.sub]).toEqual([false, false, null]);
    expect(pushDeviceText('on', false)).toBe(PUSH_DEVICE_COPY.on.text);
    expect(PUSH_DEVICE_COPY.on.text).not.toMatch(/closed/);
    expect(pushDeviceText('on', true)).toMatch(/closed, from people you have written to/);
  });
  it('a relay that does not answer leaves it as it was', async () => {
    phone.use(); await turnOn(ANA, loud);
    relay.down = true;
    expect(await turnOn(ANA, loud)).toBe(true);
  });
  it('a relay that lost everything has it all again when the app opens, with the same tokens', async () => {
    const said = await anaIsTold([{ chat: BEA, group: false }]);
    hears(said[0].text);
    newRelay();
    phone.use(); expect(await turnOn(ANA, loud)).toBe(true);
    other.use(); await wakeAfter(bea, dmWithAna, 'still there?'); await relay.registry.idle();
    expect(relay.pushes).toEqual([phone.sub.endpoint]);
  });
  it('without permission, or turned off by the person, it does not turn on by itself', async () => {
    phone.permission = 'denied'; phone.use();
    expect(await turnOn(ANA, loud)).toBe(false);
    phone.permission = 'granted'; phone.use();
    expect(await turnOn(ANA, loud)).toBe(true);
    await turnOff(true);
    expect([wakeIsOn(), phone.registered, relay.registry.devices.size]).toEqual([false, false, 0]);
    expect(await turnOn(ANA, loud)).toBe(false);
    expect(await turnOn(ANA, loud, true)).toBe(true);
  });
  it('another account in this browser: the one before does not ring here any more; signing out leaves nothing', async () => {
    await anaIsTold([{ chat: BEA, group: false }]);
    await turnOn(CAT, loud);
    expect(relay.registry.devices.size).toBe(1);
    expect([...phone.store.keys()].filter((k) => k.includes('.mine.'))).toEqual([`hl.wake.mine.v1.${CAT}`]);
    await leaveWake();
    expect(relay.registry.devices.size).toBe(0);
    expect([...phone.store.keys()].filter((k) => k.startsWith('hl.wake.'))).toEqual([]);
  });
});

describe('the words between them', () => {
  it('one way to write it, and anything else is nothing', () => {
    const o = { d: randomId(), t: randomId() };
    expect(readOffer(packOffer(o))).toEqual(o);
    expect(readOffer(packOffer({ ...o, g: 1 }))).toEqual({ ...o, g: 1 });
    for (const bad of [null, 'hi', WAKE_SIGNAL, `${WAKE_SIGNAL}{}`, `${WAKE_SIGNAL}null`, packOffer({ ...o, t: 'https://evil.example' }), `${packOffer(o)}${' '.repeat(200)}`, `${WAKE_SIGNAL}${JSON.stringify({ ...o, g: 2 })}`]) expect(readOffer(bad)).toBeNull();
  });
  it('everything that the chat hides is quiet, and what somebody says is not', () => {
    const chat = readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
    const hidden = [...chat.slice(chat.indexOf('export const isSystemSignal'), chat.indexOf('isControlContent(content);')).matchAll(/startsWith\('(__[A-Z_]+)'\)/g)].map((m) => m[1]);
    expect(hidden.length).toBeGreaterThan(10);
    for (const p of [...hidden, ...CONTROL_PREFIXES]) expect(wakeKind(`${p}x`), p).toBeNull();
    for (const said of ['hello', '__REPLY__a__SNIPPET__b__::yes', '__BURN_60__::soon', '__PAYMENT__::{}', '__POLL__a__::b__::c|d', '{"type":"hl.attachment"}']) expect(wakeKind(said), said).toBe('message');
    expect(wakeKind('__CALL_OFFER__video')).toBe('call');
  });
  it('the relay is one for everybody, and a contact cannot name another', () => {
    expect(wakeRelay({ NEXT_PUBLIC_PEERJS_HOST: 'relay.example.org' })).toBe('https://relay.example.org');
    expect(wakeRelay({ NEXT_PUBLIC_WAKE_RELAY: 'https://w.example', NEXT_PUBLIC_PEERJS_HOST: 'relay.example.org' })).toBe('https://w.example');
    expect(wakeRelay({ NEXT_PUBLIC_WAKE_RELAY: 'off', NEXT_PUBLIC_PEERJS_HOST: 'relay.example.org' })).toBeNull();
    expect(wakeRelay({})).toBeNull();
  });
});
