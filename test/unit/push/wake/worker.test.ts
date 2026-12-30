/** public/wake-sw.js: what is seen when a push arrives, with the app closed, in the background and on the screen. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import vm from 'node:vm';

const CHROME = 'Mozilla/5.0 (Linux; Android 16) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0 Mobile Safari/537.36';
const SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1';
type Note = { title: string; tag: string; data: any; close(): void; [k: string]: any };
function worker(o: { windows?: { url: string; visibilityState: string }[]; words?: object; ua?: string } = {}) {
  const on: Record<string, (e: any) => void> = {};
  let shown: Note[] = [];
  const history: string[] = [], posted: any[] = [], opened: string[] = [], focused: string[] = [];
  const show = (title: string, x: any) => { shown = shown.filter((n) => n.tag !== x.tag); const n: Note = { title, ...x, close: () => { shown = shown.filter((y) => y !== n); } }; shown.push(n); history.push(title); };
  const windows = (o.windows ?? []).map((w) => ({ ...w, postMessage: (m: any) => posted.push(m), focus: async () => { focused.push(w.url); } }));
  vm.runInNewContext(readFileSync('public/wake-sw.js', 'utf8'), {
    self: {
      navigator: { userAgent: o.ua ?? CHROME }, location: { origin: 'https://ledgerchat.org' }, addEventListener: (t: string, f: any) => { on[t] = f; }, skipWaiting() {},
      registration: { showNotification: async (t: string, x: any) => show(t, x), getNotifications: async (f?: { tag?: string }) => shown.filter((n) => !f?.tag || n.tag === f.tag) },
      clients: { matchAll: async () => windows, openWindow: async (u: string) => { opened.push(u); } },
    },
    caches: { open: async () => ({ match: async () => (o.words ? new Response(JSON.stringify(o.words)) : undefined) }) }, URL, Date, setTimeout, Response, console,
  });
  const run = (type: string, e: any): Promise<unknown> => { const waits: Promise<unknown>[] = []; on[type]({ ...e, waitUntil: (p: Promise<unknown>) => waits.push(p) }); return Promise.all(waits); };
  const push = (k: string | null) => run('push', { data: k === null ? null : { json: () => ({ k }) } });
  return { push, run, show, history, posted, opened, focused, now: () => shown };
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
    await vi.advanceTimersByTimeAsync(40_000); await done;
    expect(w.now().map((n) => [n.title, n.silent])).toEqual([['Missed call', true]]);
    // Opened meanwhile: the app took it away, and nothing is said again.
    const w2 = worker(), done2 = w2.push('c');
    await vi.advanceTimersByTimeAsync(1_000);
    w2.now()[0].close();
    await vi.advanceTimersByTimeAsync(40_000); await done2;
    expect(w2.now()).toEqual([]);
  });
  it('app on the screen: nothing, except in Safari, which takes the subscription away for a push nobody sees', async () => {
    const w = worker({ windows: chat('visible') });
    await w.push('m');
    expect(w.history).toEqual([]);
    const s = worker({ windows: chat('visible'), ua: SAFARI });
    const done = s.push('m'); await vi.advanceTimersByTimeAsync(3_000); await done;
    expect(s.history).toEqual(['New message']);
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

describe('it lives apart', () => {
  it('touches nothing of the site: no pages, no cache of its own, no fetch', () => {
    const sw = readFileSync('public/wake-sw.js', 'utf8');
    expect(sw).not.toMatch(/addEventListener\('fetch'|caches\.delete|clients\.claim|\.put\(/);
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
