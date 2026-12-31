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
import { AGAIN, WAKE_MET, endRing, hearWake, wakeAfter } from '@/lib/push/wake/theirs';
import { answerWasTapped, callServer, heardLately, noteCall } from '@/lib/push/wake/book';
import { callNumber } from '@/lib/push/wake/signal';
import { alertsSay, give, leaveWake, refresh, tellAgain, tryAlert, tryAnswer, turnOff, turnOn, untold, wakeIsOn } from '@/lib/push/wake/mine';
import { CONTROL_PREFIXES } from '@/lib/communities/media-index';
import { pushDeviceText, PUSH_DEVICE_COPY } from '@/lib/push/pushStatus';

const ANA = `0x${'a'.repeat(40)}`, BEA = `0x${'b'.repeat(40)}`, CAT = `0x${'c'.repeat(40)}`, GROUP = '9'.repeat(32);
const ana = { inboxId: 'a1'.repeat(32) }, bea = { inboxId: 'b2'.repeat(32) };
const vapid = () => { const e = createECDH('prime256v1'); e.generateKeys(); return { publicKey: e.getPublicKey('base64url'), privateKey: e.getPrivateKey('base64url') }; };

/** The relay, and everything a browser of one person has. The two of them live in one jsdom: each has its own localStorage. */
let relay: { registry: InstanceType<typeof PushRegistry>; key: string; offers: boolean; down: boolean; busy: number; slowCalls: number; pushes: string[]; asked: { url: string; init: RequestInit }[]; now: number };
function newRelay() {
  const k = vapid();
  relay = { key: k.publicKey, offers: true, down: false, busy: 0, slowCalls: 0, pushes: [], asked: [], now: 1_000_000, registry: null as never };
  relay.registry = new PushRegistry({ ...k, subject: 'https://r.example', ttlDays: 60, dir: '', againMs: 1 }, async (url: string) => { relay.pushes.push(url); return { status: 201 }; }, () => relay.now);
}
class Browser {
  store = new Map<string, string>();
  cache = new Map<string, unknown>();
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
    vi.stubGlobal('caches', { open: async (name: string) => ({ match: async (k: string) => (this.cache.has(name + k) ? new Response(JSON.stringify(this.cache.get(name + k))) : undefined), put: async (k: string, v: Response) => void this.cache.set(name + k, JSON.parse(await v.text())), delete: async (k: string) => this.cache.delete(name + k) }), delete: async (name: string) => { for (const k of [...this.cache.keys()]) if (k.startsWith(name)) this.cache.delete(k); return true; } });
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
    if (url.endsWith('/test')) { const r = await relay.registry.test(body); return answer(r.status, r.body); }
    if (relay.busy > 0) { relay.busy--; return answer(429, { error: 'Slow down' }); }
    if (relay.slowCalls && body.kind === 'call') await new Promise((ok) => setTimeout(ok, relay.slowCalls));
    const r = await relay.registry.wake(body); return answer(r.status, r.body);
  });
});
afterEach(() => { relay.registry.stop(); alertsSay(() => null); vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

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
  it('«Do not disturb»: a message does not wake it and a call does; a chat that began meanwhile has its token all the same', async () => {
    const said = await anaIsTold([{ chat: BEA, group: false }], () => 'messages' as never);
    expect(said).toHaveLength(1);
    hears(said[0].text);
    await wakeAfter(bea, dmWithAna, 'one'); await relay.registry.idle();
    expect(relay.pushes).toHaveLength(0);
    await wakeAfter(bea, dmWithAna, '__CALL_OFFER__:ledgeraaaaaaaaaa:audio:a-call-id'); await relay.registry.idle();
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

const kinds = () => relay.asked.filter((a) => a.url.endsWith('/wake')).map((a) => { const b = JSON.parse(String(a.init.body)); return [b.kind, b.call]; });
const offer = (id: string) => `__CALL_OFFER__:ledgeraaaaaaaaaa:audio:${id}`;
const settle = () => new Promise((r) => setTimeout(r, 30));

describe('a call that rings on a closed phone has an end', () => {
  const calls = async (id: string) => { hears((await anaIsTold([{ chat: BEA, group: false }]))[0].text); relay.asked.length = 0; await wakeAfter(bea, dmWithAna, offer(id)); };
  it('nobody picks up, or somebody does: her devices are told once, with the number of that call and nothing that names it', async () => {
    for (const how of ['over', 'taken'] as const) {
      newRelay(); phone = new Browser(); other = new Browser();
      const id = `call-of-${how}`; await calls(id);
      endRing(id, how); endRing(id, 'over'); await settle();
      const n = await callNumber(id);
      expect(n).toMatch(/^[A-Za-z0-9_-]{11}$/);
      expect(kinds()).toEqual([['call', n], [how, n]]);
      await relay.registry.idle();
      expect(relay.pushes).toHaveLength(2);
      expect(JSON.stringify(relay.asked.map((a) => a.init.body))).not.toContain(id);
    }
  });
  it('a call of somebody who gave no token has nothing to end; neither has one that was never made', async () => {
    other.use(); await wakeAfter(bea, dmWithAna, offer('to-nobody')); endRing('to-nobody', 'over'); endRing('', 'over'); endRing('never-made', 'taken'); await settle();
    expect(relay.asked).toHaveLength(0);
  });
  it('hung up before its ring went out: it never rings', async () => {
    hears((await anaIsTold([{ chat: BEA, group: false }]))[0].text); relay.asked.length = 0;
    endRing('too-late', 'over'); await wakeAfter(bea, dmWithAna, offer('too-late')); await settle();
    expect(kinds()).toEqual([]);
  });
  it('hung up while the ring is on its way: the end goes after it, and is heard', async () => {
    hears((await anaIsTold([{ chat: BEA, group: false }]))[0].text); relay.asked.length = 0;
    relay.slowCalls = 250;
    const going = wakeAfter(bea, dmWithAna, offer('in-flight'));
    await vi.waitFor(() => expect(kinds()).toHaveLength(1), { interval: 5 }); endRing('in-flight', 'over'); await going; await settle(); await settle(); await settle(); await relay.registry.idle();
    expect(kinds().map((k) => k[0])).toEqual(['call', 'over']);
    expect(relay.pushes).toHaveLength(2);
  });
  it('a group call that begins is told to the group, and only then', async () => {
    const said = await anaIsTold([{ chat: GROUP, group: true }]);
    hears(said[0].text, 1n, GROUP); relay.asked.length = 0;
    await wakeAfter(bea, GROUP, '__SIGNAL_GCALL_V1__{}'); expect(kinds()).toEqual([]);
    await wakeAfter(bea, GROUP, null, true); expect(kinds()).toEqual([['group', undefined]]);
  });
});

describe('nothing of ours is lost without trying', () => {
  it('a relay that restarts or is busy is asked again until it takes it; a no is not', async () => {
    hears((await anaIsTold([{ chat: BEA, group: false }]))[0].text); relay.asked.length = 0;
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    relay.busy = 2;
    let done = wakeAfter(bea, dmWithAna, 'one'); await vi.advanceTimersByTimeAsync(6_000); await done;
    expect(kinds()).toHaveLength(3);
    relay.down = true; done = wakeAfter(bea, dmWithAna, 'two'); await vi.advanceTimersByTimeAsync(2_000); relay.down = false; relay.now += 10_000;
    await vi.advanceTimersByTimeAsync(5_000); await done;
    expect(kinds()).toHaveLength(4);
    relay.busy = 99; done = wakeAfter(bea, dmWithAna, 'three'); await vi.advanceTimersByTimeAsync(300_000); await done;
    expect(kinds()).toHaveLength(4 + 1 + AGAIN.message.length);
    // The tokens are kept: that it did not answer does not mean that they are nobody's.
    expect([...other.store.values()].join()).toContain('"t":');
  });
  it('a call is asked again only while they call', async () => {
    hears((await anaIsTold([{ chat: BEA, group: false }]))[0].text); relay.asked.length = 0;
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    relay.busy = 99; const done = wakeAfter(bea, dmWithAna, offer('they-left'));
    while (!kinds().length) await new Promise((r) => setImmediate(r)); // its number is worked out
    await vi.advanceTimersByTimeAsync(800);
    expect(kinds()).toHaveLength(2);
    endRing('they-left', 'over'); await vi.advanceTimersByTimeAsync(0); relay.busy = 0; await vi.advanceTimersByTimeAsync(60_000); await done;
    expect(kinds().filter((k) => k[0] === 'call')).toHaveLength(2);
    expect(relay.pushes).toHaveLength(0);
  });
});

describe('what this page leaves for its worker', () => {
  const book = () => phone.cache.get('hl-wake/__wake/book') as any;
  it('whose each token is, with the name only if the person lets the alerts say it, and none of it goes to the relay', async () => {
    alertsSay(() => (c) => (c === GROUP ? 'Climbing' : 'Bea Ruiz'));
    vi.stubEnv('NEXT_PUBLIC_PEERJS_PATH', '/peerjs/');
    const said = await anaIsTold([{ chat: BEA, group: false }, { chat: GROUP, group: true }]);
    const [w, g] = await Promise.all(said.map((s) => wakerId(readOffer(s.text)!.t)));
    expect(book()).toEqual({ chats: { [w]: { c: BEA, n: 'Bea Ruiz', p: 'ledgerbbbbbbbbbb' }, [g]: { c: GROUP, n: 'Climbing', g: 1 } }, s: 'wss://relay.example.org/peerjs/peerjs?key=peerjs', i: 'ledgeraaaaaaaaaa' });
    expect(JSON.stringify(relay.asked.map((a) => a.init.body))).not.toMatch(/Bea|Climbing|0xb|ledgerb/);
    alertsSay(() => null); await refresh(ANA, loud);
    expect(JSON.stringify(book())).not.toMatch(/Bea|Climbing/);
    expect(Object.values(book().chats).map((x: any) => 'n' in x)).toEqual([false, false]);
  });
  it('gone with the account, and with whoever used this browser before', async () => {
    await anaIsTold([{ chat: BEA, group: false }]);
    await turnOn(CAT, loud);
    expect(JSON.stringify(book())).not.toContain(BEA);
    await leaveWake();
    expect([...phone.cache.keys()].filter((k) => k.startsWith('hl-wake'))).toEqual([]);
    // Also when nothing else is left that says whose it was.
    await anaIsTold([{ chat: BEA, group: false }]); phone.store.clear(); await turnOff(true);
    expect([...phone.cache.keys()].filter((k) => k.startsWith('hl-wake'))).toEqual([]);
  });
  it('where a call is declined: the server that sets them up, or nowhere', () => {
    expect(callServer({ host: 'r.example', port: 8443, path: 'peerjs' })).toBe('wss://r.example:8443/peerjs/peerjs?key=peerjs');
    expect(callServer({ host: 'r.example', port: 443, path: '/', key: 'k y' })).toBe('wss://r.example/peerjs?key=k%20y');
    expect(callServer({})).toBeUndefined();
  });
  it('«Answer» on the alert serves for that call, once, and not for long', async () => {
    phone.use();
    const left = async (id: string, at = Date.now()) => phone.cache.set('hl-wake/__wake/answer', { n: await callNumber(id), at });
    await left('one-call'); expect(await answerWasTapped('another')).toBe(false); expect(await answerWasTapped('')).toBe(false);
    expect(await answerWasTapped('one-call')).toBe(true); expect(await answerWasTapped('one-call')).toBe(false);
    await left('one-call', Date.now() - 91_000); expect(await answerWasTapped('one-call')).toBe(false);
  });
  it('what this device did with a call, by its number', async () => {
    phone.use(); await noteCall('one-call', 'declined'); await noteCall('', 'answered');
    expect(phone.cache.get('hl-wake/__wake/calls')).toEqual({ [await callNumber('one-call')]: { how: 'declined', at: expect.any(Number) } });
  });
  it('the test of this device: the relay is asked with its secret, and says what Google or Apple answered', async () => {
    expect(await (phone.use(), tryAlert(ANA, 0))).toBe('none');
    await anaIsTold([{ chat: BEA, group: false }]);
    expect(await tryAlert(ANA, 0)).toEqual({ wait: 0 }); await settle(); await relay.registry.idle();
    expect(relay.pushes).toEqual([phone.sub.endpoint]);
    expect(await tryAnswer(ANA)).toBe(201);
    await relay.registry.forget(JSON.parse(phone.store.get(`hl.wake.mine.v1.${ANA}`)!).secret);
    expect(await tryAlert(ANA)).toBe('unknown');
    phone.cache.set('hl-wake/__wake/diary', [{ k: 'x', at: 5, seen: true }, null, { k: 1 }]);
    expect(await heardLately()).toEqual([{ k: 'x', at: 5, seen: true }]);
  });
  it('which chats have no token yet', async () => {
    await anaIsTold([{ chat: BEA, group: false }]);
    expect(untold(ANA, [BEA, CAT, GROUP])).toEqual([CAT, GROUP]);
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

/** 31 Dec 2026: a phone that was changed, or the web put on the Home Screen, had no token of anybody and could wake nobody for a month. */
describe('somebody has a new device', () => {
  const met: { inbox: string; at: number }[] = [];
  const hear = (e: Event) => { met.push((e as CustomEvent).detail); };
  beforeEach(() => { met.length = 0; window.addEventListener(WAKE_MET, hear); });
  afterEach(() => window.removeEventListener(WAKE_MET, hear));
  const offer = (d: string, atMs: number, g?: 1) => hearWake(ana, { content: packOffer({ d, t: randomId(), ...(g ? { g } : {}) }), senderInboxId: bea.inboxId, conversationId: 'dm1', sentAtNs: BigInt(atMs) * 1_000_000n });

  it('its first word is told, once, and not in a group', () => {
    phone.use();
    const d = randomId(), now = Date.now();
    offer(d, now); offer(d, now); offer(d, now + 1_000);
    expect(met).toEqual([{ inbox: bea.inboxId, at: now }]);
    offer(randomId(), now + 2_000);
    expect(met).toHaveLength(2);
    offer(randomId(), now + 3_000, 1);
    expect(met).toHaveLength(2);
  });
  it('it is given the same token again, and then it can call', async () => {
    const before = await anaIsTold([{ chat: BEA, group: false }]);
    expect(tellAgain(ANA, BEA, Date.now() - 60_000)).toBe(false); // it was there when the token was given
    expect(untold(ANA, [BEA])).toEqual([]);
    expect(tellAgain(ANA, BEA.toUpperCase().replace('0X', '0x'), Date.now() + 1_000)).toBe(true);
    expect(untold(ANA, [BEA])).toEqual([BEA]);
    const again = await anaIsTold([{ chat: BEA, group: false }]);
    expect(again.map((x) => readOffer(x.text)!.t)).toEqual(before.map((x) => readOffer(x.text)!.t));
    hears(again[0].text); // the new phone, with nothing of before
    await wakeAfter(bea, dmWithAna, '__CALL_OFFER__audio');
    await relay.registry.idle();
    expect(relay.pushes).toHaveLength(1);
  });
  it('whoever was never given one is not given it for this', async () => {
    await anaIsTold([{ chat: BEA, group: false }]);
    expect(tellAgain(ANA, CAT, Date.now() + 1_000)).toBe(false);
    expect(tellAgain(BEA, ANA, Date.now() + 1_000)).toBe(false);
  });
  it('two people who only call each other give it too', () => {
    const chat = readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
    expect(chat).toContain("if (/^__CALL_(?:OFFER|ANSWER)__/.test(finalContent)) wakeRef.current.wrote(peerAtSend);");
    expect(readFileSync('components/push/useWake.ts', 'utf8')).toMatch(/window\.addEventListener\(WAKE_MET, on\)/);
  });
});
