/**
 * lib/nearby/store.ts: what nearby messages keep on this phone. IndexedDB `hl-near-v1`, every row closed with AES-256-GCM
 * under a key that this browser made and never gives out, as in lib/chat/pq-store.ts.
 *
 * A note is opened once: its key goes when it is read. So the text and the session that moved forward are written in one
 * transaction, or neither is. Signing out deletes all of it (lib/connect/device-databases.ts, lib/settings/localWipe.ts).
 */
import type { OfferKept, OfferMessage } from './pair';
import type { SavedNotes } from './note';

export const NEAR_DB = 'hl-near-v1';
const ROWS = 'rows', MSGS = 'msgs', KEYS = 'keys';

export interface Session {
  notes: SavedNotes;
  /** Which phone of the other person. */
  phone: string;
  made: number;
  /** How far they said they have read what this phone wrote. */
  read: number;
}
export interface Contact {
  v: 1;
  rev: number;
  peer: string;
  name: string;
  inbox: string;
  on: boolean;
  asked: Omit<OfferKept, 'p256'> | null;
  /** They asked, and this person has not said yes. */
  theirs: OfferMessage | null;
  /** Questions of theirs that were answered: the chat gives them again each time it is read. */
  answered: string[];
  sessions: Session[];
}
export interface NearMessage {
  /** Its number by Bluetooth. It never changes: it is what the phones say to each other. */
  id: string;
  /** The number of the same message in the chat, which changes when its copy goes out by the internet. */
  chat?: string;
  peer: string;
  mine: boolean;
  text: string;
  at: number;
  state: 'waiting' | 'delivered' | 'received';
  /** Closed, until the app takes them: each group goes to one phone. */
  notes?: string[][];
  /** What the app calls them, to withdraw them when they arrive. */
  mesh?: string[];
}
interface Row { id: string; iv: Uint8Array; ct: Uint8Array; rev?: number; mid?: string; chat?: string; ends?: number }
/** Messages of a chat that are read at a time: the screen shows the last ones. */
export const THREAD = 300;

let opening: Promise<IDBDatabase> | null = null;
let making: Promise<CryptoKey> | null = null;

function database(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open(NEAR_DB, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore(ROWS, { keyPath: 'id' }); const m = r.result.createObjectStore(MSGS, { keyPath: 'id' }); for (const i of ['mid', 'chat', 'ends']) m.createIndex(i, i); r.result.createObjectStore(KEYS); };
    r.onsuccess = () => { const db = r.result; db.onversionchange = () => { db.close(); opening = null; }; db.onclose = () => { opening = null; }; resolve(db); };
    r.onerror = () => reject(r.error ?? new Error('near: no storage'));
  });
  opening.catch(() => { opening = null; });
  return opening;
}
async function tx<T>(stores: string[], mode: IDBTransactionMode, run: (of: (name: string) => IDBObjectStore) => () => T): Promise<T> {
  const go = async () => {
    const db = await database();
    return new Promise<T>((resolve, reject) => {
      const t = db.transaction(stores, mode);
      const result = run((n) => t.objectStore(n));
      t.oncomplete = () => { try { resolve(result()); } catch (e) { reject(e); } };
      t.onerror = t.onabort = () => reject(t.error ?? new Error('near: not saved'));
    });
  };
  try { return await go(); } catch (e) { if ((e as Error)?.name !== 'InvalidStateError') throw e; opening = null; return go(); } // the browser had closed it
}
const get = <T>(store: string, key: IDBValidKey) => tx<T | undefined>([store], 'readonly', (of) => { const r = of(store).get(key); return () => r.result as T | undefined; });
const all = <T>(store: string, start: string) => tx<T[]>([store], 'readonly', (of) => { const r = of(store).getAll(IDBKeyRange.bound(start, `${start}\uffff`)); return () => r.result as T[]; });

function deviceKey(): Promise<CryptoKey> {
  making ??= (async () => {
    const had = await get<CryptoKey>(KEYS, 'wrap');
    if (had) return had;
    const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    // Another window may have made one in between: then this fails and that one is used.
    try { await tx([KEYS], 'readwrite', (of) => { of(KEYS).add(key, 'wrap'); return () => undefined; }); return key; } catch {
      const theirs = await get<CryptoKey>(KEYS, 'wrap');
      if (!theirs) throw new Error('near: no device key');
      return theirs;
    }
  })();
  making.catch(() => { making = null; });
  return making;
}
const utf8 = new TextEncoder();
async function close(id: string, value: unknown): Promise<Row> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return { id, iv, ct: new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: utf8.encode(id) }, await deviceKey(), utf8.encode(JSON.stringify(value)))) };
}
async function read<T>(row: Row | undefined): Promise<T | null> {
  if (!row) return null;
  const key = await deviceKey();
  try { return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: row.iv as BufferSource, additionalData: utf8.encode(row.id) }, key, row.ct as BufferSource))) as T; } catch { return null; }
}

export class Stale extends Error { constructor() { super('near: another window changed it'); } }
const who = (s: string) => s.toLowerCase();
const cid = (account: string, peer: string) => `c|${who(account)}|${who(peer)}`;
const msgs = (account: string, peer: string) => `${who(account)}|${who(peer)}|`;
/** In order of time, whatever order they came in. */
const mid = (account: string, m: NearMessage) => `${msgs(account, m.peer)}${String(m.at).padStart(14, '0')}|${m.id}`;

export const emptyContact = (peer: string): Contact => ({ v: 1, rev: 0, peer: who(peer), name: '', inbox: '', on: false, asked: null, theirs: null, answered: [], sessions: [] });
export const loadContact = async (account: string, peer: string): Promise<Contact> => (await read<Contact>(await get<Row>(ROWS, cid(account, peer)))) ?? { ...emptyContact(peer), rev: (await get<Row>(ROWS, cid(account, peer)))?.rev ?? 0 };
export async function loadContacts(account: string): Promise<Contact[]> {
  return (await Promise.all((await all<Row>(ROWS, `c|${who(account)}|`)).map((r) => read<Contact>(r)))).filter((c): c is Contact => c?.v === 1);
}
export async function loadThread(account: string, peer: string, limit = THREAD): Promise<NearMessage[]> {
  const start = msgs(account, peer);
  const rows = await tx<Row[]>([MSGS], 'readonly', (of) => {
    const out: Row[] = [], r = of(MSGS).openCursor(IDBKeyRange.bound(start, `${start}\uffff`), 'prev');
    r.onsuccess = () => { const c = r.result; if (!c) return; out.push(c.value as Row); if (out.length < limit) c.continue(); };
    return () => out.reverse();
  });
  return (await Promise.all(rows.map((r) => read<NearMessage>(r)))).filter((m): m is NearMessage => !!m);
}
const named = (account: string, peer: string, mine: boolean, id: string) => `${msgs(account, peer)}${mine ? 'me' : 'them'}|${id}`;
/** One message by its number, or by the one it has in the chat, however long the chat is. */
export const loadMessage = async (account: string, peer: string, mine: boolean, id: string, by: 'mid' | 'chat' = 'mid'): Promise<NearMessage | null> =>
  read<NearMessage>(await tx<Row | undefined>([MSGS], 'readonly', (of) => { const r = of(MSGS).index(by).get(named(account, peer, mine, id)); return () => r.result as Row | undefined; }));

/** Kept for a month: the chat has them too. A disappearing one, for as long as it says. */
const KEEP_MS = 30 * 24 * 3600_000;
export const endsAt = (m: Pick<NearMessage, 'at' | 'text'>): number => { const b = /^__BURN_(\d{1,9})__::/.exec(m.text); return m.at + (b ? Math.min(Number(b[1]) * 1000, KEEP_MS) : KEEP_MS); };
/** Deletes what had to disappear, in every chat. */
export const dropEnded = (now: number): Promise<void> => tx([MSGS], 'readwrite', (of) => {
  const r = of(MSGS).index('ends').openCursor(IDBKeyRange.upperBound(now));
  r.onsuccess = () => { const c = r.result; if (c) { c.delete(); c.continue(); } };
  return () => undefined;
});

/** The contact as it is now and the messages that came with the change, all or nothing. */
export async function saveAll(account: string, c: Contact, messages: NearMessage[] = [], gone: NearMessage[] = []): Promise<void> {
  const next = { ...c, rev: c.rev + 1 };
  const row = { ...(await close(cid(account, c.peer), next)), rev: next.rev };
  const rows = await Promise.all(messages.map(async (m) => ({ ...(await close(mid(account, m), m)), mid: named(account, m.peer, m.mine, m.id), ends: endsAt(m), ...(m.chat ? { chat: named(account, m.peer, m.mine, m.chat) } : {}) })));
  let stale = false;
  await tx([ROWS, MSGS], 'readwrite', (of) => {
    const before = of(ROWS).get(row.id);
    before.onsuccess = () => {
      stale = ((before.result as Row | undefined)?.rev ?? 0) !== c.rev;
      if (stale) return;
      of(ROWS).put(row);
      for (const r of rows) of(MSGS).put(r);
      for (const m of gone) of(MSGS).delete(mid(account, m));
    };
    return () => undefined;
  });
  if (stale) throw new Stale();
  c.rev = next.rev;
}

export const keepKey = (device: string, key: CryptoKey) => tx([KEYS], 'readwrite', (of) => { of(KEYS).put(key, `p256|${device}`); return () => undefined; });
export const takeKey = (device: string) => get<CryptoKey>(KEYS, `p256|${device}`);
export const dropKey = (device: string) => tx([KEYS], 'readwrite', (of) => { of(KEYS).delete(`p256|${device}`); return () => undefined; });

/** Which phone this is, for the phones of others. Made once for each account, and it says nothing else. */
export async function phoneId(account: string, make: () => string): Promise<string> {
  const id = `phone|${who(account)}`;
  const had = await get<string>(KEYS, id);
  if (had) return had;
  const mine = make();
  await tx([KEYS], 'readwrite', (of) => { of(KEYS).add(mine, id); return () => undefined; }).catch(() => undefined);
  return (await get<string>(KEYS, id)) ?? mine;
}

export async function wipeNear(): Promise<void> {
  const was = opening;
  opening = making = null;
  try { (await was)?.close(); } catch { /* it was not open */ }
  if (typeof indexedDB === 'undefined') return;
  await new Promise<void>((done) => { const r = indexedDB.deleteDatabase(NEAR_DB); r.onsuccess = r.onerror = r.onblocked = () => done(); });
}
