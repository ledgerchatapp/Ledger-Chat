/**
 * lib/push/wake/book.ts: what this page leaves for the worker that is woken with no page alive (public/wake-sw.js).
 *
 * The relay knows a chat by the hash of a random token, and the push brings it back. Only this device can tell which chat that
 * is: the book says it, with the name if the person lets the alerts show it. It never leaves the device, and goes away with
 * the account (forgetBook).
 */
import { derivePeerId } from '@/lib/calls/peer-id';
import { peerServerOptions } from '@/lib/calls/media';
import { callNumber } from './signal';

export const WAKE_CACHE = 'hl-wake';
const BOOK = '/__wake/book', DIARY = '/__wake/diary', CALLS = '/__wake/calls', ANSWER = '/__wake/answer';

async function get<T>(key: string): Promise<T | null> {
  try { const r = await (await caches.open(WAKE_CACHE)).match(key); return r ? await r.json() as T : null; } catch { return null; }
}
async function put(key: string, v: unknown): Promise<void> {
  try { await (await caches.open(WAKE_CACHE)).put(key, new Response(JSON.stringify(v), { headers: { 'content-type': 'application/json' } })); } catch { /* storage closed: the alert says less */ }
}

/** `c`: the chat; `n`: what the alert may call it; `g`: a group; `p`: the caller at the call server, to say no without opening. */
export interface Page { c: string; n?: string; g?: 1; p?: string }
export interface Book { chats: Record<string, Page>; /** Where a call is declined, and who this person is there. */ s?: string; i?: string }

/** Where the calls are set up, as an address to open. */
export function callServer(o = peerServerOptions()): string | undefined {
  if (!o.host) return undefined;
  const path = (o.path ?? '/').replace(/^\/?/, '/').replace(/\/?$/, '/');
  return `wss://${o.host}${o.port && o.port !== 443 ? `:${o.port}` : ''}${path}peerjs?key=${encodeURIComponent(o.key ?? 'peerjs')}`;
}

let last = '';
export async function keepBook(account: string, chats: [waker: string, chat: string, group: boolean][], nameOf: ((chat: string) => string) | null): Promise<void> {
  const book: Book = { chats: {}, s: callServer(), i: derivePeerId(account) };
  for (const [waker, c, group] of chats) {
    const n = nameOf?.(c).trim().slice(0, 80);
    book.chats[waker] = { c, ...(n ? { n } : {}), ...(group ? { g: 1 as const } : { p: derivePeerId(c) }) };
  }
  const now = JSON.stringify(book);
  if (now === last) return;
  await put(BOOK, book);
  last = now;
}
export async function forgetBook(): Promise<void> { last = ''; try { await caches.delete(WAKE_CACHE); } catch { /* none */ } }

export interface Heard { k: string; at: number; seen: boolean }
/** The last alerts that reached this device, the newest last: what, when, and whether they were shown. Nothing of whose. */
export const heardLately = async (): Promise<Heard[]> => { const d = await get<Heard[]>(DIARY); return Array.isArray(d) ? d.filter((x) => x && typeof x.k === 'string' && Number.isFinite(x.at)) : []; };

/** What this device did with a call, for the worker: its own answer is not «on another device». */
export async function noteCall(callId: string, how: 'answered' | 'declined'): Promise<void> {
  if (!callId) return;
  const n = await callNumber(callId), all = await get<Record<string, { how: string; at: number }>>(CALLS) ?? {}, now = Date.now();
  await put(CALLS, { ...Object.fromEntries(Object.entries(all).filter(([, v]) => now - v.at < 600_000)), [n]: { how, at: now } });
}

/** «Answer» was tapped on the alert of this call, a moment ago. It serves once. Only the worker of this device can leave it. */
export async function answerWasTapped(callId: string): Promise<boolean> {
  const a = await get<{ n?: unknown; at?: unknown }>(ANSWER);
  if (!a || !callId || typeof a.at !== 'number') return false;
  if (Date.now() - a.at > 90_000) { try { await (await caches.open(WAKE_CACHE)).delete(ANSWER); } catch { /* none */ } return false; }
  if (a.n !== await callNumber(callId)) return false;
  try { await (await caches.open(WAKE_CACHE)).delete(ANSWER); } catch { return false; }
  return true;
}
