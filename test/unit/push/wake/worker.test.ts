/** public/wake-sw.js: what is seen when a push arrives, with the app closed, in the background and on the screen. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';
import { OFFER_FRESH_MS } from '@/lib/calls/pending-offer';
// @ts-expect-error plain ESM with JSDoc types, no declaration file
import { saying } from '../../../../relay/src/push.mjs';

const CHROME = 'Mozilla/5.0 (Linux; Android 16) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0 Mobile Safari/537.36';
const SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1';
type Note = { title: string; tag: string; data: any; close(): void; [k: string]: any };
const ANA = `0x${'a'.repeat(40)}`, BEA = `0x${'b'.repeat(40)}`, GROUP = '9'.repeat(32);
const W = 'wakerofana'.padEnd(22, 'x'), G = 'wakerofgroup'.padEnd(22, 'x'), N1 = 'callnumber1', N2 = 'callnumber2';
const BOOK = { chats: { [W]: { c: ANA, n: 'Ana', p: 'ledgeraaaaaaaaaa' }, [G]: { c: GROUP, n: 'Climbing', g: 1 } }, s: 'wss://relay.example/peerjs/peerjs?key=peerjs', i: 'ledgerbbbbbbbbbb' };
/** The server that sets calls up: what a decline says to it. */
class Socket {
  static all: Socket[] = []; static answers = 'OPEN';
  sent: any[] = []; onmessage: ((e: any) => void) | null = null; onerror: (() => void) | null = null; closed = false;
  constructor(public url: string) { Socket.all.push(this); setTimeout(() => this.onmessage?.({ data: JSON.stringify({ type: Socket.answers }) }), 5); }
  send(t: string) { this.sent.push(JSON.parse(t)); } close() { this.closed = true; }
}
function worker(o: { windows?: { url: string; visibilityState: string }[]; words?: object; ua?: string; book?: object; storage?: 'broken' | 'stuck'; blind?: boolean } = {}) {
  const kept: Record<string, any> = { ...(o.words ? { '/__i18n/wake': o.words } : {}), ...(o.book ? { '/__wake/book': o.book } : {}) };
  Socket.all = []; Socket.answers = 'OPEN';
  const on: Record<string, (e: any) => void> = {};
  let shown: Note[] = [];
  const history: string[] = [], posted: any[] = [], opened: string[] = [], focused: string[] = [];
  const show = (title: string, x: any) => { shown = shown.filter((n) => n.tag !== x.tag); const n: Note = { title, ...x, close: () => { shown = shown.filter((y) => y !== n); } }; shown.push(n); history.push(title); all.push(n); };
  const all: Note[] = [];
  const windows = (o.windows ?? []).map((w) => ({ ...w, postMessage: (m: any) => posted.push(m), focus: async () => { focused.push(w.url); } }));
  vm.runInNewContext(readFileSync('public/wake-sw.js', 'utf8'), {
    self: {
      navigator: { userAgent: o.ua ?? CHROME }, location: { origin: 'https://ledgerchat.org' }, addEventListener: (t: string, f: any) => { on[t] = f; }, skipWaiting() {},
      registration: { showNotification: async (t: string, x: any) => show(t, x), getNotifications: async (f?: { tag?: string }) => (o.blind ? [] : shown).filter((n) => !f?.tag || n.tag === f.tag) },
      clients: { matchAll: async () => windows, openWindow: async (u: string) => { opened.push(u); } },
    },
    caches: { open: (): Promise<unknown> => (o.storage === 'stuck' ? new Promise(() => {}) : o.storage === 'broken' ? Promise.reject(new Error('closed')) : Promise.resolve({ match: async (k: string) => (k in kept ? new Response(JSON.stringify(kept[k])) : undefined), put: async (k: string, v: Response) => { kept[k] = JSON.parse(await v.text()); } })) },
    URL, Date, setTimeout, clearTimeout, Response, console, WebSocket: Socket, crypto: webcrypto,
  });
  const run = (type: string, e: any): Promise<unknown> => { const waits: Promise<unknown>[] = []; on[type]({ ...e, waitUntil: (p: Promise<unknown>) => waits.push(p) }); return Promise.all(waits); };
  const push = (k: string | null, w?: string, n?: string) => run('push', { data: k === null ? null : { json: () => ({ k, ...(w ? { w } : {}), ...(n ? { n } : {}) }) } });
  return { all, kept, push, run, show, history, posted, opened, focused, now: () => shown };
}
const chat = (visibilityState: string) => [{ url: 'https://ledgerchat.org/chat', visibilityState }];
beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

describe('a push arrives', () => {
  it('app closed: a message is seen at once, in the language of the person, and says nothing of whose', async () => {
    const w = worker({ words: { newMessage: 'Nuevo mensaje', open: 'Abre Ledger Chat para leerlo.' } });
    await w.push('m');
    expect(w.now()).toHaveLength(1);
    expect(w.now()[0]).toMatchObject({ title: 'Nuevo mensaje', body: 'Abre Ledger Chat para leerlo.', tag: 'ledger-wake', renotify: true, badge: '/badge-96.png', data: { url: '/chat' } });
    await w.push('m');
    expect(w.now()).toHaveLength(1);
  });
  it('app closed: a call rings until somebody opens it, and then says that it was missed', async () => {
    const w = worker();
    const done = w.push('c');
    await vi.advanceTimersByTimeAsync(1_000);
    expect(w.now()[0]).toMatchObject({ title: 'Incoming call', requireInteraction: true, tag: 'ledger-wake-call' });
    await vi.advanceTimersByTimeAsync(60_000); await done;
    expect(w.now().map((n) => [n.title, n.silent])).toEqual([['Missed call', true]]);
    // Opened meanwhile: the app took it away, and nothing is said again.
    const w2 = worker(), done2 = w2.push('c');
    await vi.advanceTimersByTimeAsync(1_000);
    w2.now()[0].close();
    await vi.advanceTimersByTimeAsync(10_000); await done2;
    expect(w2.now()).toEqual([]);
  });
  it('app on the screen: nothing, except in Safari, which takes the subscription away for a push nobody sees', async () => {
    const w = worker({ windows: chat('visible') });
    await w.push('m');
    expect(w.history).toEqual([]);
    const s = worker({ windows: chat('visible'), ua: SAFARI });
    // There, one line without sound that is gone in a second, and a call does not ring over the one that the app is ringing.
    for (const [k, line] of [['m', 'New message'], ['c', 'Incoming call'], ['o', 'Missed call'], ['t', 'Attended on another device'], ['g', 'Group call']]) {
      s.history.length = 0;
      const done = s.push(k, W, N1); await vi.advanceTimersByTimeAsync(500);
      expect(s.now().map((n) => [n.title, n.silent]), k).toEqual([[line, true]]);
      await vi.advanceTimersByTimeAsync(20_000); await done;
      expect([s.now(), s.history], k).toEqual([[], [line]]);
    }
  });
  it('app alive behind: its own alert is enough; if it is asleep, this one comes', async () => {
    const w = worker({ windows: chat('hidden') });
    const done = w.push('m');
    await vi.advanceTimersByTimeAsync(600);
    w.show('Sara', { tag: 'ledger-msg:0xaa', data: { at: Date.now() } });
    await vi.advanceTimersByTimeAsync(3_000); await done;
    expect(w.history).toEqual(['Sara']);
    const asleep = worker({ windows: chat('hidden') });
    asleep.show('Sara', { tag: 'ledger-msg:0xaa', data: { at: Date.now() - 60_000 } }); // of a minute ago: it is not of this one
    const late = asleep.push('m'); await vi.advanceTimersByTimeAsync(3_000); await late;
    expect(asleep.history).toEqual(['Sara', 'New message']);
  });
  it('a push that is not ours is seen too', async () => {
    const w = worker();
    await w.push(null);
    await w.run('push', { data: { json: () => { throw new Error('x'); } } });
    expect(w.history).toEqual(['New message', 'New message']);
  });
});

describe('a tap', () => {
  const tap = (data: any, action = '') => ({ action, notification: { data, close() {} } });
  it('opens the chat, or brings the one there is to the front, on the conversation it names', async () => {
    const w = worker();
    await w.run('notificationclick', tap({ url: '/chat' }));
    await w.run('notificationclick', tap({ url: '/chat', peerAddress: '0xaa' }));
    expect(w.opened).toEqual(['https://ledgerchat.org/chat', 'https://ledgerchat.org/chat#chat=0xaa']);
    const o = worker({ windows: [{ url: 'https://ledgerchat.org/docs', visibilityState: 'hidden' }, ...chat('hidden')] });
    await o.run('notificationclick', tap({ url: '/chat', peerAddress: '0xaa' }));
    expect([o.focused, o.posted]).toEqual([['https://ledgerchat.org/chat'], [{ type: 'NAVIGATE_CHAT', peerAddress: '0xaa' }]]);
  });
  it('«Decline» on the alert of a call that the app drew declines it, and brings nothing to the front', async () => {
    const w = worker({ windows: chat('hidden') });
    await w.run('notificationclick', tap({ kind: 'call', peer: '0xaa' }, 'decline'));
    expect([w.focused, w.posted, w.opened]).toEqual([[], [{ type: 'CALL_ACTION', action: 'decline', peer: '0xaa' }], []]);
  });
});

const said = (n: Note) => [n.title, n.body];
describe('whose it is, said by this device and by nobody else', () => {
  it('a message has the name of who wrote, the tag of its chat, and opens it; a group has its own', async () => {
    const w = worker({ book: BOOK });
    await w.push('m', W); await w.push('m', G);
    expect(w.now().map((n) => [n.title, n.body, n.tag, n.data.peerAddress])).toEqual([['Ana', 'Wrote to you', `ledger-msg:${ANA}`, ANA], ['Climbing', 'New message in the group', `ledger-msg:${GROUP}`, GROUP]]);
    await w.push('m', W);
    expect(w.now()).toHaveLength(2);
    expect(w.now().every((n) => n.renotify)).toBe(true);
  });
  it('without a name (the person keeps them out), or for a chat it does not know, it says what it said', async () => {
    const w = worker({ book: { chats: { [W]: { c: ANA } } } });
    await w.push('m', W);
    expect(w.now()[0]).toMatchObject({ title: 'New message', tag: `ledger-msg:${ANA}` });
    await w.push('m', 'unknown'); await w.push('m', 'constructor');
    expect(w.now().map((n) => n.title)).toEqual(['New message', 'New message']);
    expect(w.now()[1].data.peerAddress).toBeUndefined();
  });
  it('a storage that is closed or does not answer never leaves a push without an alert', async () => {
    for (const storage of ['broken', 'stuck'] as const) for (const k of ['m', 'c', 'o', 't', 'g', 'x']) {
      const w = worker({ storage, book: BOOK });
      void w.push(k, W, N1); await vi.advanceTimersByTimeAsync(4_000);
      expect(w.now(), `${storage} ${k}`).toHaveLength(1);
    }
  });
  it('two messages of one chat with the app alive and asleep: the second is told too', async () => {
    const w = worker({ windows: chat('hidden'), book: BOOK });
    for (let i = 0; i < 2; i++) { const d = w.push('m', W); await vi.advanceTimersByTimeAsync(3_000); await d; }
    expect(w.history).toEqual(['Ana', 'Ana']);
  });
});

describe('a call has a beginning and an end', () => {
  const start = async (w: ReturnType<typeof worker>, n = N1) => { void w.push('c', W, n); await vi.advanceTimersByTimeAsync(500); };
  it('it rings again and again, says who, and offers to answer or decline', async () => {
    const w = worker({ book: BOOK });
    void w.push('c', W, N1); await vi.advanceTimersByTimeAsync(500);
    expect(w.now()[0]).toMatchObject({ title: 'Ana', body: 'Incoming call', requireInteraction: true, renotify: true, actions: [{ action: 'answer', title: 'Answer' }, { action: 'decline', title: 'Decline' }] });
    await vi.advanceTimersByTimeAsync(40_000);
    expect(w.history.length).toBeGreaterThanOrEqual(5);
    expect(w.now()).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(w.now().map(said)).toEqual([['Ana', 'Missed call']]);
    const rang = w.history.length;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(w.history).toHaveLength(rang);
  });
  it('they hang up: it goes quiet at once and says that it was missed, once', async () => {
    const w = worker({ book: BOOK });
    void w.push('c', W, N1); await vi.advanceTimersByTimeAsync(9_000);
    await w.push('o', W, N1);
    expect(w.now().map((n) => [...said(n), n.silent])).toEqual([['Ana', 'Missed call', true]]);
    const rang = w.history.length;
    await vi.advanceTimersByTimeAsync(80_000);
    expect(w.history).toHaveLength(rang);
  });
  it('answered on another device: quiet, and not «missed»', async () => {
    const w = worker({ book: BOOK });
    void w.push('c', W, N1); await vi.advanceTimersByTimeAsync(3_000);
    await w.push('t', W, N1);
    await vi.advanceTimersByTimeAsync(80_000);
    expect(w.now().map((n) => [...said(n), n.silent])).toEqual([['Ana', 'Attended on another device', true]]);
  });
  it('the end of one call does not touch the next one of the same person', async () => {
    const w = worker({ book: BOOK });
    void w.push('c', W, N1); await vi.advanceTimersByTimeAsync(2_000);
    void w.push('c', W, N2); await vi.advanceTimersByTimeAsync(2_000);
    // Late, of the first: what rings is the second.
    await w.push('o', W, N1); await vi.advanceTimersByTimeAsync(500);
    expect(w.now().at(-1)!.data.n).toBe(N1);
    const w2 = worker({ book: BOOK });
    await w2.push('o', W, N1);
    void w2.push('c', W, N2); await vi.advanceTimersByTimeAsync(500);
    expect(said(w2.now()[0])).toEqual(['Ana', 'Incoming call']);
  });
  it('the end came before the call: it does not ring for nobody', async () => {
    const w = worker({ book: BOOK });
    await w.push('o', W, N1);
    expect(w.now()[0].silent).toBeUndefined(); // the phone was off: nobody heard it, so it is told aloud
    await start(w);
    expect(w.now().map((n) => [...said(n), n.data.ringing])).toEqual([['Ana', 'Missed call', false]]);
  });
  it('an app that draws its own alert of the call is the only one', async () => {
    const w = worker({ windows: chat('hidden'), book: BOOK });
    void w.push('c', W, N1); await vi.advanceTimersByTimeAsync(4_000);
    expect(w.now()).toHaveLength(1);
    w.show('Ana', { tag: 'ledger-call', data: { kind: 'call', at: Date.now() } });
    await vi.advanceTimersByTimeAsync(9_000);
    expect(w.now().map((n) => n.tag)).toEqual(['ledger-call']);
  });
  it('in Safari it is taken away before it rings again: two with one tag may not sound', async () => {
    const w = worker({ ua: SAFARI, book: BOOK });
    void w.push('c', W, N1); await vi.advanceTimersByTimeAsync(20_000);
    expect(w.now()).toHaveLength(1);
    expect(w.all.length).toBeGreaterThanOrEqual(3);
  });
  it('drawn by the Android app, where the worker may not see it: it rings once and its end still comes', async () => {
    const w = worker({ blind: true, book: BOOK });
    await start(w); await vi.advanceTimersByTimeAsync(70_000);
    expect(w.history).toEqual(['Ana']);
    await w.push('o', W, N1);
    expect(said(w.now()[0])).toEqual(['Ana', 'Missed call']);
  });
  it('what this device did is not «another device»', async () => {
    for (const [how, line] of [['answered', 'Call in progress'], ['declined', 'Call declined']]) for (const k of ['o', 't']) {
      const w = worker({ book: BOOK, windows: chat('hidden') });
      w.kept['/__wake/calls'] = { [N1]: { how, at: Date.now() } };
      await w.push(k, W, N1);
      expect(w.now().map((n) => [...said(n), n.silent]), `${how} ${k}`).toEqual([['Ana', line, true]]);
    }
  });
  it('on the screen the app says it, and an alert left behind goes away', async () => {
    const w = worker({ windows: chat('visible'), book: BOOK });
    w.show('Ana', { tag: 'ledger-wake-call', data: { n: N1, w: 1, ringing: true, at: Date.now() } });
    await w.push('o', W, N1);
    expect(w.now()).toEqual([]);
  });
});

describe('answer and decline with the app closed', () => {
  const rings = async (w: ReturnType<typeof worker>) => { void w.push('c', W, N1); await vi.advanceTimersByTimeAsync(300); const n = w.now()[0]; return (action: string) => w.run('notificationclick', { action, notification: n }); };
  it('«Decline» tells whoever calls, through the server that set the call up, and opens nothing', async () => {
    const w = worker({ book: BOOK }), tap = await rings(w);
    const done = tap('decline'); await vi.advanceTimersByTimeAsync(3_000); await done;
    expect(w.opened).toEqual([]);
    const [s] = Socket.all;
    expect(s.url).toMatch(/^wss:\/\/relay\.example\/peerjs\/peerjs\?key=peerjs&id=ledgerbbbbbbbbbb&token=[0-9a-f]{16}&version=/);
    expect(s.sent).toHaveLength(1);
    expect(s.sent[0]).toMatchObject({ type: 'OFFER', dst: 'ledgeraaaaaaaaaa', payload: { type: 'data', metadata: { kind: 'decline' }, sdp: { type: 'offer' } } });
    expect(s.closed).toBe(true);
    // And its ring does not come back, nor is it «missed» when they stop.
    await vi.advanceTimersByTimeAsync(70_000); expect(w.now()).toEqual([]);
    await w.push('t', W, N1); expect(said(w.now()[0])).toEqual(['Ana', 'Call declined']);
  });
  it('somebody else is there with that name (a page still alive): it gives up, and that page is told', async () => {
    const w = worker({ book: BOOK, windows: chat('hidden') });
    void w.push('c', W, N1); await vi.advanceTimersByTimeAsync(3_000);
    Socket.answers = 'ID-TAKEN';
    const done = w.run('notificationclick', { action: 'decline', notification: w.now()[0] }); await vi.advanceTimersByTimeAsync(9_000); await done;
    expect(Socket.all[0].sent).toEqual([]);
    expect(w.posted).toEqual([{ type: 'CALL_ACTION', action: 'decline', peer: ANA }]);
  });
  it('«Answer» opens their chat and leaves word for the app; a tap elsewhere only opens it', async () => {
    const w = worker({ book: BOOK }), tap = await rings(w);
    await tap('answer');
    expect(w.opened).toEqual([`https://ledgerchat.org/chat#chat=${ANA}`]);
    expect(w.kept['/__wake/answer']).toMatchObject({ n: N1 });
    const other = worker({ book: BOOK }), touch = await rings(other);
    await touch('');
    expect(other.opened).toEqual([`https://ledgerchat.org/chat#chat=${ANA}`]);
    expect(other.kept['/__wake/answer']).toBeUndefined();
  });
});

describe('a group call, and the test of Settings', () => {
  it('a group call is one alert that opens the group, and it does not ring', async () => {
    const w = worker({ book: BOOK });
    await w.push('g', G, N1); await vi.advanceTimersByTimeAsync(30_000);
    expect(w.history).toEqual(['Climbing']);
    expect(w.now()[0]).toMatchObject({ body: 'Group call. Tap to join.', data: { peerAddress: GROUP } });
  });
  it('the test is always seen, also on the screen, and is written down; the diary names nobody and does not grow', async () => {
    const w = worker({ book: BOOK, windows: chat('visible') });
    await w.push('x');
    expect(w.now()[0].title).toBe('Alerts reach this device');
    for (let i = 0; i < 60; i++) await w.push('x');
    expect(w.kept['/__wake/diary']).toHaveLength(50);
    expect(JSON.stringify(w.kept['/__wake/diary'])).not.toMatch(/Ana|0x|waker/);
  });
});

describe('the relay, the worker and the app say the same', () => {
  it('every kind the relay sends is one the worker knows, and a call lasts the same in the three', () => {
    const sw = readFileSync('public/wake-sw.js', 'utf8'), relay = readFileSync('relay/src/push.mjs', 'utf8');
    for (const kind of ['message', 'call', 'group', 'over', 'taken', 'test']) expect(sw.match(/const WHAT = \{([^}]*)\}/)![1]).toMatch(new RegExp(`\\b${JSON.parse(saying(kind)).k}:`));
    expect(Number(/RINGS_MS = ([\d_]+)/.exec(sw)![1].replace(/_/g, ''))).toBe(OFFER_FRESH_MS);
    expect(Number(/call: \{ k: 'c', lasts: (\d+)/.exec(relay)![1]) * 1000).toBe(OFFER_FRESH_MS);
  });
  it('the words the app leaves are the ones the worker reads', () => {
    const keys = (s: string) => [...s.matchAll(/(\w+): (?:t\()?'/g)].map((m) => m[1]).sort();
    const sw = readFileSync('public/wake-sw.js', 'utf8'), app = readFileSync('lib/push/wake/words.ts', 'utf8');
    expect(keys(app.slice(app.indexOf('const words'), app.indexOf('};')))).toEqual(keys(sw.slice(sw.indexOf('const WORDS'), sw.indexOf('};'))));
  });
});

describe('it lives apart', () => {
  it('touches nothing of the site: no pages, one cache of its own, no fetch', () => {
    const sw = readFileSync('public/wake-sw.js', 'utf8');
    expect(sw).not.toMatch(/addEventListener\('fetch'|caches\.delete|clients\.claim|fetch\(/);
    expect(sw.match(/\.put\(/g)).toHaveLength(1);
    expect(sw).toContain('(await caches.open(OWN)).put(key');
    expect(existsSync('app/wake')).toBe(false);
    // The site's worker keeps the words this one reads.
    expect(readFileSync('public/sw.js', 'utf8')).toContain("const I18N_CACHE = 'hl-i18n';");
  });
});

describe('the site serves it to everybody', () => {
  it('never behind a sign-in or a country: a worker behind a redirect does not install, and an old one never gets better', async () => {
    const { config, isPublicPath } = await import('@/middleware');
    expect(isPublicPath('/wake-sw.js')).toBe(true);
    const pages = new RegExp(`^${config.matcher.find((m: string) => m.startsWith('/((?!'))}$`);
    for (const f of ['/wake-sw.js', '/sw.js', '/badge-96.png']) expect(pages.test(f), f).toBe(false);
    expect(pages.test('/chat')).toBe(true);
    expect(readFileSync('lib/security/geoPolicy.ts', 'utf8')).toContain("'/wake-sw.js'");
  });
});
