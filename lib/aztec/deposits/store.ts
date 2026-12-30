/**
 * lib/aztec/deposits/store.ts: the deposits from Ethereum that this device knows, for whatever they carry: cUSDC (add-money), Fee Juice
 * (fee-juice-deposits.ts) and Oxide (oxide). One list for each account, on the device.
 *
 *   - What cannot be written down is not made (`put`). What is on Ethereum already is kept in this page when there is no room (`keep`).
 *   - An answer that took minutes to come changes nothing of a deposit that went on meanwhile (`move`).
 *   - A list that cannot be read does not read as empty: that would say that nothing was ever sent. It can be made again (`rebuild`).
 */

import { ago } from './patience';

/** started: nothing sent yet, that we know. sent: on Ethereum, not confirmed. mined: confirmed. The rest is of each kind. */
export interface Deposit<S extends string = string> {
  id: string;
  state: S;
  l1TxHash?: string;
  messageHash?: string;
  /** Who sent it on Ethereum, and with which number: another transaction with the same number means that this one will never be. */
  from?: string;
  nonce?: number;
  /** Of one that failed. refused: by Ethereum. cancelled: something else took its place. unknown: a day later nobody knows it. */
  why?: 'refused' | 'cancelled' | 'unknown';
  updatedAt: number;
}

export interface ListStore<E extends Deposit> {
  list(): E[];
  /** Writes a new one down, or throws: what cannot be written down is not made. */
  put(e: E): void;
  /** One that is on Ethereum already: kept in this page when the device has no room for it. */
  keep(e: E): void;
  /**
   * Changes the entry `id` only while it is still in one of these states, starting from what is written now. An answer that
   * took minutes to come says nothing about a deposit that went on meanwhile. Returns what is written after it, if anything is.
   */
  move(id: string, from: readonly E['state'][], change: Partial<Omit<E, 'id'>>): E | undefined;
  /** Starts again when the list cannot be read: what can be saved of it stays, and the text is kept aside. */
  rebuild(): void;
}

export const same = (a: unknown, b: unknown): boolean => String(a).toLowerCase() === String(b).toLowerCase();
export const sameNumber = (a: unknown, b: unknown): boolean => { try { return BigInt(a as string) === BigInt(b as string); } catch { return false; } };
export const hex32 = (v: unknown): v is `0x${string}` => typeof v === 'string' && /^0x[0-9a-fA-F]{64}$/.test(v);
/** An amount in base units, as text: JSON has no big numbers. */
export const amountText = (v: unknown): boolean => typeof v === 'string' && /^[1-9]\d{0,38}$/.test(v);

/** A page closed while the wallet was asking leaves "started": the person may have said yes, so it counts for a while. */
export const STARTED_MS = 15 * 60_000;
/** One that was not made in the end is shown this long: what was "on its way" does not vanish without a word. */
export const FAILED_MS = 7 * 24 * 3_600_000;
/** Sent, or maybe sent, and not confirmed by Ethereum: no other one starts meanwhile. */
export const isUnconfirmed = (e: Deposit, now = Date.now()): boolean => e.state === 'sent' || (e.state === 'started' && ago(e.updatedAt, now) < STARTED_MS);

const WHYS = ['refused', 'cancelled', 'unknown'];
/** What every entry has, whatever it carries. `arrived`: the states in which Ethereum has confirmed it, and so its message is known. */
export function wellFormedDeposit(e: any, states: readonly string[], arrived: readonly string[]): boolean {
  return (
    !!e && typeof e.id === 'string' && states.includes(e.state) && Number.isFinite(e.updatedAt) && (e.l1TxHash === undefined || hex32(e.l1TxHash)) &&
    (e.from === undefined || /^0x[0-9a-fA-F]{40}$/.test(e.from)) && (e.nonce === undefined || (Number.isInteger(e.nonce) && e.nonce >= 0)) && (e.why === undefined || WHYS.includes(e.why)) &&
    (e.state !== 'sent' || hex32(e.l1TxHash)) && (!arrived.includes(e.state) || (hex32(e.messageHash) && /^\d{1,78}$/.test(String(e.leafIndex))))
  );
}

/** One that was found on Ethereum may have another id than the one this device gave it: its message is the same. */
const sameDeposit = (a: Deposit, b: Deposit): boolean => a.id === b.id || (!!a.messageHash && !!b.messageHash && sameNumber(a.messageHash, b.messageHash));

export interface ListOptions<E extends Deposit> {
  storage: Pick<Storage, 'getItem' | 'setItem'>;
  key: string;
  wellFormed: (e: unknown) => e is E;
  /** The state after which nothing changes: what another tab wrote with it wins over what this page remembers. */
  finished: E['state'];
  /** record: it could not be written. unreadable: the list cannot be read. */
  words: (reason: 'record' | 'unreadable', cause?: unknown) => Error;
}

/** The list of one account. One that cannot be read stops new deposits, and nothing that could not be read again is written. */
export function listStore<E extends Deposit>({ storage, key, wellFormed, finished, words }: ListOptions<E>): ListStore<E> {
  /** What this device had no room for. It is on Ethereum: another page finds it there. */
  const unsaved = new Map<string, E>();
  /** A list that could not be read, and could not be written over either. */
  let given: string | null = null;
  const saved = (): E[] => {
    let v: unknown;
    try {
      const text = storage.getItem(key);
      v = text === null || text === given ? [] : JSON.parse(text);
    } catch (e) { throw words('unreadable', e); }
    if (!Array.isArray(v) || !v.every(wellFormed)) throw words('unreadable');
    return v;
  };
  const list = (): E[] => {
    const v = saved();
    // Another tab may have finished one of these meanwhile, with more room or more luck.
    const late = [...unsaved.values()].filter((u) => !v.some((e) => sameDeposit(e, u) && e.state === finished));
    return [...late, ...v.filter((e) => !late.some((u) => sameDeposit(u, e)))].sort((a, b) => b.updatedAt - a.updatedAt);
  };
  /** Null once it is written; why not, when the device has no room. */
  const write = (v: E[]): unknown => {
    try { storage.setItem(key, JSON.stringify(v)); } catch (x) { return x ?? new Error('no room'); }
    unsaved.clear();
    given = null;
    return null;
  };
  const withIt = (e: E): E[] => {
    if (!wellFormed(e)) throw words('record'); // one bad entry would make the whole list unreadable
    return [e, ...list().filter((x) => x.id !== e.id)];
  };
  const keep = (e: E): void => { if (write(withIt(e))) unsaved.set(e.id, e); };
  return {
    list,
    put: (e) => { const no = write(withIt(e)); if (no) throw words('record', no); },
    keep,
    move: (id, from, change) => {
      const e = list().find((x) => x.id === id);
      if (!e || !from.includes(e.state)) return e;
      const next = { ...e, ...change };
      keep(next);
      return next;
    },
    rebuild: () => {
      let text: string | null = null;
      let good: E[] = [];
      try {
        text = storage.getItem(key);
        const v = JSON.parse(text ?? '[]');
        if (Array.isArray(v)) good = v.filter(wellFormed);
      } catch { /* nothing of it can be read */ }
      try { if (text) storage.setItem(`${key}.unreadable`, text); } catch { /* no room for the copy: the list matters more */ }
      if (write(good)) { given = text; for (const e of good) unsaved.set(e.id, e); }
    },
  };
}

/**
 * Takes in what Ethereum shows now. One that this device knows with another message (Ethereum reordered its last blocks) is corrected,
 * and one that was given up comes back: given up is not gone. `asked`: this entry, with no message yet, is that deposit. Nothing is
 * waited for from reading the list to writing it: another tab may be finishing one of these. Returns how many entries changed.
 */
export function takeIn<E extends Deposit>(store: ListStore<E>, found: ReadonlyArray<Omit<E, 'id'>>, name: (d: Omit<E, 'id'>) => string, asked: (e: E, d: Omit<E, 'id'>) => boolean): number {
  const known = store.list();
  const messages = new Set(found.map((d) => String(d.messageHash).toLowerCase()));
  let changed = 0;
  for (const d of found) {
    const twin = known.find((e) => e.messageHash && sameNumber(e.messageHash, d.messageHash));
    if (twin && twin.state !== 'failed') continue;
    const open = twin ?? known.find((e) => (e.state === 'mined' && same(e.l1TxHash, d.l1TxHash) && !messages.has(String(e.messageHash).toLowerCase()))
      || (['sent', 'started', 'failed'].includes(e.state) && !e.messageHash && (same(e.l1TxHash, d.l1TxHash) || asked(e, d))));
    store.keep({ ...d, id: open?.id ?? name(d) } as E);
    if (open) known.splice(known.indexOf(open), 1);
    changed++;
  }
  return changed;
}
