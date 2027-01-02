/// <reference lib="webworker" />
/**
 * lib/wire/import/collect.worker.ts: the old engine, opened once more over the database that it left here, to take what its network still has
 * for this device.
 *
 * Nothing that it does leaves this worker. What it sends stays here (./only-reads.ts) and what it writes stays in memory (./in-memory.ts): the
 * files of before end as they were, byte by byte, and the version of before would go on from them as if this had not happened. What came goes
 * to our engine by the same reader that brought the history (./bring.ts).
 *
 * It is the engine of the SDK without the SDK, because only so can its requests be looked at one by one. It has to be the version that wrote
 * the database.
 */
import init, { createClient, generateInboxId, getInboxIdForIdentifier, LogOptions } from '@xmtp/wasm-bindings';
import { undoCutChanges } from '@/lib/xmtp/db-rollback';
import { wireAccount } from '../account';
import type { WireCallName } from '../core';
import { bringOld, type Call } from './bring';
import { databasesIn } from './files';
import { nothingToDisk } from './in-memory';
import { onlyReads } from './only-reads';

export interface CollectRequest {
  do: 'collect';
  host: string;
  address: string;
  /** The name of its database. */
  db: string;
  /** Milliseconds. Then it brings what has come until there. */
  limit: number;
}
export type ToCollector = CollectRequest | { do: 'answer'; id: number; ok?: unknown; error?: string };
export type FromCollector =
  /** Something for our engine, which is in another worker. */
  | { is: 'call'; id: number; name: WireCallName; args: unknown }
  | { is: 'report'; code: string; what: string }
  /** `whole`: every conversation was put up to date. `messages`: how many there are of before, now. Null: nothing to bring. */
  | { is: 'done'; whole: boolean; messages: number | null; stopped: string[] }
  /** Another window has the files. */
  | { is: 'busy' }
  | { is: 'failed'; why: string };

/** Unknown, accepted and blocked. */
const EVERYBODY = [0, 1, 2];
/** With people who go on writing there is always something new. */
const PASSES = 6;
const say = (m: FromCollector) => self.postMessage(m);
const words = (e: unknown) => String((e as Error)?.message ?? e ?? '').slice(0, 200);

const waiting = new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void }>();
let calls = 0;
const call: Call = (name, args) => new Promise((resolve, reject) => { const id = ++calls; waiting.set(id, { resolve, reject }); say({ is: 'call', id, name, args }); });

async function collect({ host, address, db, limit }: CollectRequest): Promise<FromCollector> {
  const stopped = new Set<string>();
  let unanswered = 0;
  self.fetch = onlyReads(self.fetch.bind(self), host, self.location.href, { stopped: (what) => stopped.add(what), unanswered: () => { unanswered++; } });
  const files = nothingToDisk();
  await init();
  const who = { identifier: address, identifierKind: 'Ethereum' as const };
  // Its first database has the name of the inbox. Those of a device that started again have the address.
  const inbox = /^xmtp-[a-z]+-([0-9a-f]{64})\.db3$/.exec(db)?.[1] ?? (await getInboxIdForIdentifier(host, null, who)) ?? generateInboxId(who);
  const client = await createClient(host, inbox, who, db, undefined, undefined, 'disabled', new LogOptions(false, false, 'off'));
  // If it cannot open its files it goes on with an empty database in memory, and says nothing (lib/xmtp/db-lock.ts). That one is nobody.
  if (!client.isRegistered) return { is: 'busy' };
  let over = false;
  const all = client.conversations();
  /** It does not say what it could not bring: a conversation that fails is only left for later. So it is whole when every question had its answer. */
  const passes = async () => {
    for (let pass = 1; ; pass++) {
      const before = unanswered;
      const { numSynced } = await all.syncAllConversations(EVERYBODY);
      const answered = unanswered === before;
      // `numSynced`: the conversations that had something. None, and all answered: there is nothing left.
      if (over || (answered && !numSynced) || pass === PASSES) return answered;
    }
  };
  const whole = await Promise.race([passes(), new Promise<false>((r) => { setTimeout(() => { over = true; r(false); }, limit); })]);
  // Of this moment: it may still be at it.
  const now = files.map((f) => f.copy());
  undoCutChanges(now);
  const brought = await bringOld({
    me: wireAccount(address)!, call, passing: true,
    open: async () => ({ files: databasesIn(now).filter((f) => f.name.replace(/^\//, '') === db), close() {} }),
    rest: async () => { await new Promise((go) => { setTimeout(go, 0); }); return true; },
    report: (code, e) => say({ is: 'report', code, what: words(e) }),
  });
  return { is: 'done', whole: whole && !brought?.damaged, messages: brought?.messages ?? null, stopped: [...stopped] };
}

self.onmessage = ({ data: m }: MessageEvent<ToCollector>) => {
  if (m.do === 'answer') {
    const p = waiting.get(m.id);
    waiting.delete(m.id);
    if (m.error === undefined) p?.resolve(m.ok); else p?.reject(new Error(m.error));
    return;
  }
  collect(m).then(say, (why) => say({ is: 'failed', why: words(why) }));
};
