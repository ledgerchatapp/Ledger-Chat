/**
 * lib/wire/import/collect.ts: the last collection. What somebody was sent in the old network while the app was closed is not in this
 * browser, and our reader (./bring.ts) only reads what is. Until that network closes, its engine is opened now and then over the files that
 * it left, only to receive (./collect.worker.ts), and what comes goes to our engine.
 *
 * Only in a browser where this account has a database of before. Nobody waits for it: the chat is already open.
 */
import { takeMessageDb, XmtpDbBusyError } from '@/lib/xmtp/db-lock';
import type { WireCallName, WireCalls } from '../core';
import { CLOSES } from './closes';
import type { FromCollector, ToCollector } from './collect.worker';
import { tellOld } from './news';

/** Somebody may go on writing from a version of before, so it is done again. */
export const EVERY_MS = 6 * 3_600_000;
/** After one that did not go well. */
export const AGAIN_MS = 10 * 60_000;
/** Another window has the files: it may be closing. */
export const BUSY_MS = 60_000;
/** It brings what has come until then, and the next time it has twice as long: each one begins from the files, and they are not changed. */
export const LIMIT_MS = 2 * 60_000;
const LONGEST_MS = 16 * 60_000;
/** After a day of trying, the groups of before go on with who was in them as far as this browser knows: a network that never answers does not keep them shut. */
export const LONG_ENOUGH_MS = 24 * 3_600_000;
/** To start, and to read what came. */
const AROUND_MS = 3 * 60_000;
/** The same addresses as the SDK (test/unit/wire/collect.test.ts). */
export const HOSTS: Readonly<Record<string, string>> = { production: 'https://api.production.xmtp.network:5558', dev: 'https://api.dev.xmtp.network:5558', local: 'http://localhost:5557' };

/** `part`: some of it came. */
export type Took = 'whole' | 'part' | 'busy' | 'failed';
/** When it was last done whole, whether something may be missing since, and whether the person has been told that nothing else can be done. */
export interface Remembered {
  whole: number; missing: boolean; told: boolean;
  /** When it was first tried. */
  since?: number;
}

/** The database that the version of before would open now, among the ones of this account (the names in what the engine keeps of them). */
export function databaseNow(mark: string, env: string, address: string, generation: number): string | null {
  let names: string[] = [];
  try { names = Object.keys(JSON.parse(mark || '{}')).map((n) => n.replace(/^\//, '')); } catch { return null; }
  const again = generation > 0 ? `xmtp-${env}-${address.toLowerCase()}-g${generation}.db3` : null;
  const first = new RegExp(`^xmtp-${env}-[0-9a-f]{64}\\.db3$`);
  return names.find((n) => (again ? n === again : first.test(n))) ?? null;
}

export interface TakeOptions {
  host: string;
  address: string;
  db: string;
  limit: number;
  call: (name: WireCallName, args: any) => Promise<WireCalls[WireCallName][1]>;
  /** There are messages of before that were not here. */
  arrived?: (messages: number) => void;
  report?: (code: string, e?: unknown) => void;
}
/** Opens the old engine in a worker of its own, alone with its files, and ends it. */
export async function take({ host, address, db, limit, call, arrived, report = () => {} }: TakeOptions): Promise<Took> {
  let letGo: () => void;
  try { letGo = await takeMessageDb(); } catch (e) {
    if (e instanceof XmtpDbBusyError) return 'busy';
    throw e;
  }
  let w: Worker | undefined, late: ReturnType<typeof setTimeout> | undefined;
  const post = (m: ToCollector) => w?.postMessage(m);
  try {
    const end = await new Promise<Extract<FromCollector, { is: 'done' | 'busy' | 'failed' }>>((resolve) => {
      late = setTimeout(() => resolve({ is: 'failed', why: 'it did not end' }), limit + AROUND_MS);
      w = new Worker(new URL('./collect.worker.ts', import.meta.url), { type: 'module' });
      w.onerror = (e) => resolve({ is: 'failed', why: `it stopped: ${e.message || 'without saying why'}` });
      w.onmessage = ({ data: m }: MessageEvent<FromCollector>) => {
        if (m.is === 'call') call(m.name, m.args).then((ok) => post({ do: 'answer', id: m.id, ok }), (e) => post({ do: 'answer', id: m.id, error: String((e as Error)?.message ?? e) }));
        else if (m.is === 'report') report(m.code, m.what);
        else resolve(m);
      };
      post({ do: 'collect', host, address, db, limit });
    });
    if (end.is === 'busy') return 'busy';
    if (end.is === 'failed') { report('old_collect', end.why); return 'failed'; }
    if (end.messages !== null) arrived?.(end.messages);
    return end.whole ? 'whole' : 'part';
  } finally {
    clearTimeout(late);
    w?.terminate();
    letGo();
  }
}

export interface CollectOptions {
  /** The history that is in the old files has been brought, or cannot be now. */
  brought: () => Promise<void>;
  /** The database to open. Null: this account has none here. */
  database: () => Promise<string | null>;
  /** It is known who is in the groups of before, or it will not be known better: they can go on (core.ts, oldSettled). */
  settled: () => Promise<unknown>;
  take: (db: string, limit: number) => Promise<Took>;
  memory: { get(): Remembered | null; set(r: Remembered): void };
  report?: (code: string, e?: unknown) => void;
  online?: () => boolean;
  now?: () => number;
}

/** Collects when it is time, until the old network closes. Gives how to stop. */
export function keepCollecting(o: CollectOptions): () => void {
  const clock = o.now ?? Date.now, online = o.online ?? (() => navigator.onLine !== false);
  let next: ReturnType<typeof setTimeout> | undefined;
  let stopped = false, running = false, quiet = false, busy = 0, limit = LIMIT_MS;
  const later = (ms: number) => { clearTimeout(next); if (!stopped) next = setTimeout(() => void go(), ms); };
  const remember = (r: Partial<Remembered>) => o.memory.set({ whole: 0, missing: false, told: false, ...o.memory.get(), ...r });

  /** Gives in how long it has to be done again. Null: never. */
  const once = async (): Promise<number | null> => {
    await o.brought();
    const db = await o.database();
    if (stopped) return null;
    if (!db) { await o.settled(); return null; }
    const was = o.memory.get();
    if (clock() >= CLOSES) {
      await o.settled();
      // Who never did it, or whose last one went wrong, may have lost something, and nothing brings it any more.
      if ((!was?.whole || was.missing) && !was?.told) tellOld({ what: 'late' }, () => remember({ told: true }));
      else tellOld(null);
      return null;
    }
    if (was?.whole && !was.missing && clock() - was.whole < EVERY_MS) { await o.settled(); return was.whole + EVERY_MS - clock(); }
    if (!was?.since) remember({ since: clock() });
    else if (clock() - was.since >= LONG_ENOUGH_MS) await o.settled();
    if (!online()) return BUSY_MS;
    const began = clock(), took = await o.take(db, limit);
    if (stopped) return null;
    if (took === 'whole') {
      [busy, limit, quiet] = [0, LIMIT_MS, false];
      remember({ whole: began, missing: false });
      await o.settled();
      tellOld(null);
      return EVERY_MS;
    }
    // A window that is closing is not worth a notice. One that stays open is.
    if (took === 'busy' && ++busy < 3) return BUSY_MS;
    if (took === 'part') limit = Math.min(limit * 2, LONGEST_MS);
    remember({ missing: true });
    // Read once is enough: it goes on trying, and says so again if it ends badly another day.
    if (!quiet) tellOld({ what: 'missing', again: () => { tellOld(null); void go(); } }, () => { quiet = true; });
    return AGAIN_MS;
  };
  const go = async () => {
    if (running || stopped) return;
    running = true;
    clearTimeout(next);
    const wait = await once().catch((e) => { o.report?.('old_collect', e); return AGAIN_MS; });
    running = false;
    if (wait !== null) later(Math.max(1_000, Math.min(wait, EVERY_MS)));
  };
  void go();
  return () => { stopped = true; clearTimeout(next); };
}
