/**
 * The alert of a message on a phone (lib/push/local-alert.ts, 30 Dec 2026). Chrome on Android does not let a page make an
 * alert: `new Notification()` throws. The chat did it in the middle of handling a message, so on a phone there was no alert
 * and the line of that chat did not move either.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import vm from 'node:vm';
import { ALERT_BADGE, chatInHash, closeAlerts, messageTag, noticedInApp, showAlert, tappedChat, type AlertEnv } from '@/lib/push/local-alert';

const PEER = `0x${'aB'.repeat(20)}`;
const GROUP = 'ab'.repeat(16);
const read = (p: string) => readFileSync(p, 'utf8');
const illegal = () => { throw new TypeError("Failed to construct 'Notification': Illegal constructor. Use ServiceWorkerRegistration.showNotification() instead."); };

function phone(o: { subscribed?: boolean; broken?: boolean } = {}) {
  const shown: { title: string; options: any; closed: boolean }[] = [];
  const env: AlertEnv = {
    worker: async () => ({
      showNotification: async (title: string, options: object) => { if (o.broken) throw new Error('no permission'); shown.push({ title, options, closed: false }); },
      getNotifications: async ({ tag }: { tag: string }) => shown.filter((n) => n.options.tag === tag).map((n) => ({ close: () => { n.closed = true; } })),
    }),
    pushed: async () => !!o.subscribed,
    page: vi.fn(illegal),
  };
  return { env, shown };
}
const note = { title: 'Ledger Chat', body: 'New message', tag: messageTag(PEER), peer: PEER };

describe('the alert of a message', () => {
  it('on a phone the worker shows it, and the page is not asked', async () => {
    const { env, shown } = phone();
    expect(await showAlert({ ...note, again: true }, env)).toBe('worker');
    expect(env.page).not.toHaveBeenCalled();
    expect(shown[0]).toMatchObject({ title: 'Ledger Chat', options: { body: 'New message', tag: `ledger-msg:${PEER.toLowerCase()}`, renotify: true, badge: ALERT_BADGE, data: { url: '/chat', peerAddress: PEER } } });
  });
  it('never throws, whatever the phone does: handling the message goes on', async () => {
    expect(await showAlert(note, phone({ broken: true }).env)).toBe('none');
    expect(await showAlert(note, { worker: async () => undefined, page: illegal })).toBe('none');
    expect(await showAlert(note, { worker: async () => { throw new Error('x'); } })).toBe('none');
    await expect(closeAlerts(PEER, { worker: async () => { throw new Error('x'); } })).resolves.toBeUndefined();
  });
  it('on a computer without a worker, the alert of the page, as before', async () => {
    const page = vi.fn();
    expect(await showAlert({ ...note, silent: true }, { worker: async () => undefined, page })).toBe('page');
    expect(page).toHaveBeenCalledWith('Ledger Chat', { body: 'New message', tag: note.tag, silent: true, icon: '/favicon.ico' });
  });
  it('a message given twice by the network does not ring twice, and one the app already sounded does not ring', async () => {
    const { env, shown } = phone();
    await showAlert(note, env); await showAlert({ ...note, silent: true, again: true }, env);
    expect(shown.map((n) => n.options.renotify)).toEqual([undefined, undefined]);
    expect(shown[1].options.silent).toBe(true);
  });
  it('with push on in this browser, only the push', async () => {
    const on = phone({ subscribed: true }), off = phone();
    expect(await showAlert({ ...note, unlessPush: true }, on.env)).toBe('push');
    expect(await showAlert({ ...note, unlessPush: true }, off.env)).toBe('worker');
    expect([on.shown.length, off.shown.length]).toEqual([0, 1]);
  });
  it('reading a chat takes its alerts away, and no others', async () => {
    const { env, shown } = phone();
    await showAlert(note, env); await showAlert({ ...note, tag: messageTag(GROUP), peer: GROUP }, env);
    await closeAlerts(PEER.toUpperCase().replace('0X', '0x'), env);
    expect(shown.map((n) => n.closed)).toEqual([true, false]);
  });
});

describe('on a phone with the app in front, its own notice is enough', () => {
  afterEach(() => vi.unstubAllGlobals());
  const at = (visibilityState: string, coarse: boolean) => { vi.stubGlobal('document', { visibilityState }); vi.stubGlobal('window', { matchMedia: () => ({ matches: coarse }) }); return noticedInApp(); };
  it('only then', () => { expect([at('visible', true), at('hidden', true), at('visible', false)]).toEqual([true, false, false]); });
});

describe('tapping it opens that chat', () => {
  it('the page takes an address or the id of a group, and nothing else', () => {
    expect(tappedChat({ type: 'NAVIGATE_CHAT', peerAddress: PEER })).toBe(PEER);
    expect(tappedChat({ type: 'NAVIGATE_CHAT', peerAddress: GROUP })).toBe(GROUP);
    for (const bad of [null, 'x', {}, { type: 'NAVIGATE_CHAT' }, { type: 'NAVIGATE_CHAT', peerAddress: 'https://evil.example' }, { type: 'CALL_ACTION', peerAddress: PEER }]) expect(tappedChat(bad)).toBeNull();
    expect(chatInHash(`#chat=${PEER}`)).toBe(PEER);
    for (const bad of ['', '#chat=', '#u=abc', `#chat=${PEER}&x=1`, '#chat=0x12']) expect(chatInHash(bad)).toBeNull();
  });
  const worker = (urls: string[]) => {
    const on: Record<string, (e: any) => void> = {}; const posted: any[] = []; const focused: string[] = []; const opened: string[] = []; const shown: any[] = [];
    const windows = urls.map((url) => ({ url, postMessage: (m: any) => posted.push([url, m]), focus: async () => { focused.push(url); } }));
    vm.runInNewContext(read('public/sw.js'), {
      self: {
        location: { hostname: 'ledgerchat.org', origin: 'https://ledgerchat.org' }, addEventListener: (t: string, f: (e: any) => void) => { on[t] = f; }, skipWaiting() {},
        registration: { showNotification: async (title: string, o: any) => { shown.push({ title, ...o }); } },
        clients: { claim: async () => {}, matchAll: async () => windows, openWindow: async (u: string) => { opened.push(u); } },
      },
      caches: { open: async () => ({ match: async () => undefined }), keys: async () => [] }, Response, Headers, URL, Request, fetch, console, setTimeout,
    });
    const run = async (type: string, e: any) => { const waits: Promise<unknown>[] = []; on[type]({ ...e, waitUntil: (p: Promise<unknown>) => waits.push(p) }); await Promise.all(waits); };
    return { run, posted, focused, opened, shown };
  };
  const tap = (data: any) => ({ action: '', notification: { data, close() {} } });
  it('with the app open, the window of the chat is told which one', async () => {
    const w = worker(['https://ledgerchat.org/docs', 'https://ledgerchat.org/chat?source=twa-near']);
    await w.run('notificationclick', tap({ url: '/chat', peerAddress: PEER }));
    expect(w.focused).toEqual(['https://ledgerchat.org/chat?source=twa-near']);
    expect(w.posted.map(([, m]) => tappedChat(m))).toEqual([PEER]);
  });
  it('with the app closed, it opens there, and the address goes after the #', async () => {
    const w = worker([]);
    await w.run('notificationclick', tap({ url: '/chat', peerAddress: PEER }));
    expect(w.opened).toEqual([`https://ledgerchat.org/chat#chat=${PEER}`]);
    expect(chatInHash(new URL(w.opened[0]).hash)).toBe(PEER);
    await w.run('notificationclick', tap({ url: '/chat' }));
    expect(w.opened[1]).toBe('https://ledgerchat.org/chat');
  });
  it('an alert with a page of its own opens it, also with the chat open, and not twice', async () => {
    const ticket = 'https://ledgerchat.org/support?ticket=1', w = worker(['https://ledgerchat.org/chat']);
    await w.run('notificationclick', tap({ url: '/support?ticket=1' })); expect([w.opened, w.focused, w.posted]).toEqual([[ticket], [], []]);
    const seen = worker(['https://ledgerchat.org/chat', ticket]);
    await seen.run('notificationclick', tap({ url: '/support?ticket=1' })); expect([seen.opened, seen.focused]).toEqual([[], [ticket]]);
  });
  it('a push says who wrote to nobody', async () => {
    const w = worker([]);
    await w.run('push', { data: { json: () => ({ hideContent: true, url: '/chat' }) } });
    expect(w.shown[0]).toMatchObject({ badge: ALERT_BADGE, tag: 'ledger-notification', data: { url: '/chat' } });
  });
  it('an empty push is seen too, with our words, and one that is not ours does not break it', async () => {
    const w = worker([]);
    await w.run('push', { data: null });
    await w.run('push', { data: { json: () => null, text: () => 'null' } });
    expect(w.shown.map((n) => [n.title, n.body])).toEqual(Array(2).fill(['New message', 'You have a new encrypted message.']));
  });
  it('the chat listens to it (the worker had been posting it to nobody)', () => {
    const chat = read('components/terminal/LedgerChatV2.tsx');
    expect(chat).toContain('const peer = tappedChat(e.data); if (peer) openAlertedRef.current(peer);');
    expect(chat).toContain('chatInHash(window.location.hash)');
    expect(chat).toContain('void closeAlerts(readingPeer);');
  });
});

describe('no page makes an alert by itself', () => {
  it('neither the chat nor the question of a new device', () => {
    // The one that is left is the last resort of a call, after the worker (lib/calls/call-notification.ts).
    const made = (f: string) => [...read(f).matchAll(/new Notification\(/g)].length;
    expect(made('components/terminal/LedgerChatV2.tsx')).toBe(1);
    expect(read('components/terminal/LedgerChatV2.tsx')).toContain('pageNotification: (title, o) => new Notification(title, o as NotificationOptions)');
    expect(made('components/link/DeviceKeyApprover.tsx')).toBe(0);
  });
  it('the shape in the status bar is a shape: mostly nothing, and white', () => {
    expect(existsSync(`public${ALERT_BADGE}`)).toBe(true);
    const png = readFileSync(`public${ALERT_BADGE}`);
    expect([png.readUInt32BE(16), png.readUInt32BE(20), png[25]]).toEqual([96, 96, 6]); // 96 × 96, colour with transparency
    expect(read('public/sw.js')).toContain(`const BADGE = '${ALERT_BADGE}'`);
    for (const f of ['public/sw.js', 'lib/calls/call-notification.ts', 'lib/wallet/NotificationEngine.ts']) expect(read(f), f).not.toMatch(/badge: '\/(?:favicon|icons)|BADGE = '\/favicon/);
  });
  it('a phone that is asleep is woken for a message', () => {
    expect(read('app/api/push/send/route.ts')).toContain("sendToDevices(caller, shown, { urgency: 'high' })");
  });
});
