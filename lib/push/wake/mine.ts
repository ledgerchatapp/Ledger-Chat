/**
 * lib/push/wake/mine.ts: this device lets itself be woken when Ledger Chat is closed (docs/protocol/WAKE_SPEC.md).
 *
 * It has a push subscription of its own for this, apart from the one our server knows: a small worker with nothing else to
 * do (public/wake-sw.js, under /wake/). The relay is given that address, and for each chat the hash of a random token; the
 * token goes to that chat, inside its encryption. A chat that is muted or blocked is paused in the relay, so the phone is
 * not even woken, and nobody is told.
 */
import { forgetBook, keepBook } from './book';
import { askTest, forgetDevice, putDevice, relayKey, testAnswer, wakerId, wakeRelay } from './relay';
import { packOffer, randomId } from './signal';

export const WAKE_SCOPE = '/wake/';
const WORKER = '/wake-sw.js';
/** The person turned the alerts of this device off: nothing turns them on by itself. */
const OFF = 'hl.wake.off';
/** It is on here: read by who draws the alerts, without loading this. */
export const WAKE_ON = 'hl.wake.on';
/** On the window, when the person turns the alerts on: the chat gives its tokens then, and not the next time it opens. */
export const WAKE_BEGINS = 'hl-wake-begins';
const place = (account: string) => `hl.wake.mine.v1.${account.toLowerCase()}`;
/** A list that did not change is sent again: the relay forgets a device it has not heard from in two months. */
const AGAIN_MS = 12 * 3600_000;
/** A token is given again now and then, for whoever lost it with their phone. A week and not a month: until then they cannot ring this one. */
const TOLD_MS = 7 * 86_400_000;
const MOST = 600;

interface Chat { t: string; told: number; g?: 1; at: number }
interface Mine { secret: string; dev: string; key: string; chats: Record<string, Chat>; put: string; at: number }
/** True: nothing of this chat wakes the device. 'messages': only its calls do, which is what «Do not disturb» says. */
export type Paused = (chat: string) => boolean | 'messages';
const weight = (p: boolean | 'messages'): 0 | 1 | 2 => (p === 'messages' ? 2 : p ? 1 : 0);
/** What an alert may call a chat, or null when it shows no names. Said by the chat, which knows the settings and the contacts. */
let naming: (() => ((chat: string) => string) | null) = () => null;
export const alertsSay = (names: typeof naming): void => { naming = names; };

const storage = (): Storage | null => { try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; } };
function read(account: string): Mine | null {
  try { const m = JSON.parse(storage()?.getItem(place(account)) || 'null'); return m && typeof m.secret === 'string' && typeof m.dev === 'string' && m.chats && typeof m.chats === 'object' ? m : null; } catch { return null; }
}
function write(account: string, m: Mine): void { try { storage()?.setItem(place(account), JSON.stringify(m)); } catch { /* full: the next time */ } }
const flag = (k: string, on: boolean) => { try { if (on) storage()?.setItem(k, '1'); else storage()?.removeItem(k); } catch { /* storage closed */ } };
export const wakeIsOn = (): boolean => { try { return storage()?.getItem(WAKE_ON) === '1'; } catch { return false; } };
export const turnedOff = (): boolean => { try { return storage()?.getItem(OFF) === '1'; } catch { return false; } };

/** One thing at a time: two lists on their way at once would leave the older one. */
let line: Promise<unknown> = Promise.resolve();
const inLine = <T>(f: () => Promise<T>): Promise<T> => { const r = line.then(f, f); line = r.catch(() => undefined); return r; };

const ours = (r: ServiceWorkerRegistration | undefined | null): r is ServiceWorkerRegistration => !!r && new URL(r.scope).pathname === WAKE_SCOPE;
async function worker(make: boolean): Promise<ServiceWorkerRegistration | null> {
  const sw = navigator.serviceWorker;
  const had = await sw.getRegistration(WAKE_SCOPE);
  if (!make) return ours(had) ? had : null;
  const reg = await sw.register(WORKER, { scope: WAKE_SCOPE });
  if (reg.active) return reg;
  // It has no page of its own, so `ready` never speaks of it.
  const next = reg.installing ?? reg.waiting;
  await new Promise<void>((ok, no) => {
    const t = setTimeout(() => no(new Error('the worker did not start')), 15_000);
    const look = () => { if (reg.active || next?.state === 'activated') { clearTimeout(t); ok(); } else if (next?.state === 'redundant') { clearTimeout(t); no(new Error('the worker did not install')); } };
    next?.addEventListener('statechange', look);
    look();
  });
  return reg;
}
const bytes = (b64: string): Uint8Array => Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const same = (a: ArrayBuffer | null | undefined, b: Uint8Array): boolean => { const x = a ? new Uint8Array(a) : null; return !!x && x.length === b.length && x.every((v, i) => v === b[i]); };

/** The subscription for the key the relay has now. If the relay lost its key, the one before is of no use. */
async function subscription(reg: ServiceWorkerRegistration, key: string): Promise<PushSubscription> {
  const wanted = bytes(key), had = await reg.pushManager.getSubscription();
  if (had && same(had.options?.applicationServerKey, wanted)) return had;
  await had?.unsubscribe();
  return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: wanted as BufferSource });
}

async function send(account: string, m: Mine, sub: PushSubscription, paused: Paused, leaving: boolean): Promise<boolean> {
  const relay = wakeRelay(), j = sub.toJSON();
  if (!relay || !j.endpoint || !j.keys?.p256dh || !j.keys.auth) return false;
  const wakers: [string, 0 | 1 | 2][] = [];
  const pages: [string, string, boolean][] = [];
  for (const [chat, c] of Object.entries(m.chats)) { const id = await wakerId(c.t); wakers.push([id, weight(paused(chat))]); pages.push([id, chat, !!c.g]); }
  await keepBook(account, pages, naming());
  wakers.sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const now = JSON.stringify([2, j.endpoint, wakers]);
  if (m.put === now && Date.now() - m.at < AGAIN_MS) return true;
  if (!(await putDevice(relay, { v: 2, secret: m.secret, endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, wakers }, leaving))) return false;
  write(account, { ...(read(account) ?? m), put: now, at: Date.now() });
  return true;
}

export const canWake = (): boolean => typeof navigator !== 'undefined' && 'serviceWorker' in navigator && typeof window !== 'undefined' && 'PushManager' in window && 'Notification' in window && !!wakeRelay();

/**
 * Turns it on for this account, when the person has allowed notifications and the relay wakes devices.
 * `asked`: the person has just turned the alerts on, so an earlier «off» is over.
 */
export function turnOn(account: string, paused: Paused, asked = false): Promise<boolean> {
  return inLine(async () => {
    if (asked) flag(OFF, false);
    if (!canWake() || turnedOff() || Notification.permission !== 'granted') { flag(WAKE_ON, false); return false; }
    const relay = wakeRelay()!;
    let key: string | null;
    try { key = await relayKey(relay); } catch { return wakeIsOn(); } // it did not answer: what was on goes on
    if (!key) { flag(WAKE_ON, false); return false; }
    const reg = (await worker(true))!, sub = await subscription(reg, key);
    await othersOut(account, relay);
    const before = read(account);
    const m: Mine = before ? { ...before, key } : { secret: randomId(32), dev: randomId(), key, chats: {}, put: '', at: 0 };
    if (before && before.key !== key) m.put = '';
    write(account, m);
    const on = await send(account, m, sub, paused, false);
    if (on) flag(WAKE_ON, true);
    return on;
  });
}

/** What is muted, blocked or quiet now. `leaving`: the page goes to the background, which is when it matters. */
export function refresh(account: string, paused: Paused, leaving = false): Promise<void> {
  return inLine(async () => {
    const m = read(account);
    if (!m || !wakeIsOn()) return;
    const sub = await (await worker(false))?.pushManager.getSubscription();
    if (sub) await send(account, m, sub, paused, leaving);
  }).catch(() => undefined);
}

/** Which of these chats have no token yet, or were told long ago. */
export function untold(account: string, chats: string[]): string[] {
  const m = read(account), now = Date.now();
  return m ? chats.filter((c) => now - (m.chats[c.toLowerCase()]?.told ?? 0) > TOLD_MS) : [];
}

/**
 * This person has a new device, which said so at `at`: the token of their chat is owed again, if they had one from before. Whoever
 * was never given one is not given it for this. True when it is owed.
 */
export function tellAgain(account: string, chat: string, at: number): boolean {
  const m = read(account), c = m?.chats[chat.toLowerCase()];
  if (!m || !c || c.told > at) return false;
  c.told = 0;
  write(account, m);
  return true;
}

/** An alert on this device in a moment, to see it arrive with the phone locked. */
export async function tryAlert(account: string, wait = 10): Promise<{ wait: number } | 'unknown' | 'later' | 'none'> {
  const relay = wakeRelay(), m = read(account);
  return relay && m && wakeIsOn() ? askTest(relay, m.secret, wait) : 'none';
}
/** What Google or Apple said to the last one of those (201: taken). */
export async function tryAnswer(account: string): Promise<number | null> {
  const relay = wakeRelay(), m = read(account);
  return relay && m ? testAnswer(relay, m.secret) : null;
}

/**
 * Gives these chats a token, those that do not have one or were told long ago. The relay knows it before they do. `tell`
 * writes the hidden message in the chat; one that fails is told the next time.
 */
export function give(account: string, chats: { chat: string; group: boolean }[], paused: Paused, tell: (chat: string, text: string) => Promise<unknown>, restMs = 1_500): Promise<number> {
  return inLine(async () => {
    const m = read(account), now = Date.now();
    if (!m || !wakeIsOn()) return 0;
    const due = chats.map((c) => ({ ...c, chat: c.chat.toLowerCase() })).filter((c) => paused(c.chat) !== true && now - (m.chats[c.chat]?.told ?? 0) > TOLD_MS);
    if (!due.length) return 0;
    for (const c of due) m.chats[c.chat] = { t: m.chats[c.chat]?.t ?? randomId(), told: 0, at: now, ...(c.group ? { g: 1 as const } : {}) };
    const over = Object.keys(m.chats).length - MOST;
    if (over > 0) for (const [chat] of Object.entries(m.chats).sort((a, b) => a[1].at - b[1].at).slice(0, over)) delete m.chats[chat];
    write(account, m);
    const sub = await (await worker(false))?.pushManager.getSubscription();
    if (!sub || !(await send(account, m, sub, paused, false))) return 0;
    let told = 0;
    for (const c of due) {
      const mine = read(account)?.chats[c.chat];
      if (!mine) continue;
      if (told) await new Promise((r) => setTimeout(r, restMs)); // the network of the chat counts messages too
      try {
        if (!(await tell(c.chat, packOffer({ d: m.dev, t: mine.t, ...(c.group ? { g: 1 as const } : {}) })))) continue;
        const k = read(account);
        if (k?.chats[c.chat]) { k.chats[c.chat].told = now; write(account, k); }
        told++;
      } catch { /* the next time */ }
    }
    return told;
  }).catch(() => 0);
}

/** This browser is of the account that is in it now: whoever used it before does not ring here any more. */
async function othersOut(account: string | null, relay: string | null): Promise<void> {
  const s = storage();
  for (const k of s ? Object.keys(s) : []) {
    if (!k.startsWith('hl.wake.mine.v1.') || (account && k === place(account))) continue;
    await forgetBook(); // the names of whoever was here before
    try { const m = JSON.parse(s!.getItem(k) || 'null'); if (relay && typeof m?.secret === 'string') await forgetDevice(relay, m.secret); } catch { /* without an answer it is forgotten in two months */ }
    s!.removeItem(k);
  }
}
/** Off in this device. The relay forgets it, and every token that was given wakes nobody. `asked`: and it stays off. */
export function turnOff(asked: boolean): Promise<void> {
  return inLine(async () => {
    flag(WAKE_ON, false);
    if (asked) flag(OFF, true);
    await othersOut(null, wakeRelay());
    await forgetBook();
    try {
      const reg = await worker(false);
      for (const n of (await reg?.getNotifications()) ?? []) n.close();
      await (await reg?.pushManager.getSubscription())?.unsubscribe();
      await reg?.unregister();
    } catch { /* no worker here */ }
  });
}
/** Signing out or erasing the device: also the tokens of other people. */
export async function leaveWake(): Promise<void> {
  await turnOff(false);
  try { for (const k of Object.keys(localStorage)) if (k.startsWith('hl.wake.')) localStorage.removeItem(k); } catch { /* storage closed */ }
}
