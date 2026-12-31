/**
 * lib/storage/move.ts — the encrypted files, from one store to another, with people using the app (31 Dec 2026).
 * How it is done and in what order: docs/runbooks/mudar-almacen.md. The order to run is scripts/soberania/mudar-almacen.ts.
 *
 * It copies and never deletes from where they come. Each file is read back from the new store and its hash held against
 * the one that left, so «moved» means that whoever asks will get those bytes. It can be stopped and started again: what
 * is already there and is the same is not sent twice. Everything here is ciphertext: neither store, nor this, can open it.
 */
import { createHash } from 'node:crypto';
import { r2Delete, r2GetTyped, r2Has, r2List, r2Put, type R2Config } from './r2';

/** Everything that Ledger Chat keeps in a store (objectKeyForScope). */
export const PREFIXES = ['chat-attachments/', 'avatars/', 'status-media/'] as const;

export interface Moved {
  /** Seen in the old store. */ seen: number;
  copied: number; bytes: number;
  /** Already in the new one, with the same bytes. */ same: number;
  /** Deleted by somebody while it was on its way: it is in neither. */ gone: number;
  /** With a name that is not of Ledger Chat. It stays where it was. */ other: number;
  /** What could not be moved, and why. Each of them is still in the old store. */ bad: { key: string; why: string }[];
}

/**
 * The names that are being written to the new store right now. If the program is killed there and somebody deletes that file, the copy
 * would stay in the new one with nobody to remember it. It is kept on the disk, and the next time these are looked at first.
 */
export interface Flight { left(): string[]; add(key: string): void; done(key: string): void }

const OURS = new RegExp(`^(?:${PREFIXES.join('|')})[0-9a-f]{32}$`);
const hash = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');

export async function moveStore(from: R2Config, to: R2Config, o: { prefixes?: readonly string[]; at?: number; tries?: number; flight?: Flight; wait?: (ms: number) => Promise<void>; said?: (so: Moved) => void } = {}): Promise<Moved> {
  const { prefixes = PREFIXES, at = 8, tries = 3, flight, wait = (ms) => new Promise((r) => setTimeout(r, ms)), said } = o;
  const out: Moved = { seen: 0, copied: 0, bytes: 0, same: 0, gone: 0, other: 0, bad: [] };
  const again = async <T>(f: () => Promise<T>): Promise<T> => { for (let n = 1; ; n++) try { return await f(); } catch (e) { if (n >= tries) throw e; await wait(500 * 2 ** n); } };

  /** `sent`: this program has written it to the new store, now or before it was killed. */
  const one = async (key: string, sent: boolean): Promise<void> => {
    // What is written there may have to be taken away again, also when the question that decides it fails: so each one is asked again
    // by itself, and not the whole from the beginning.
    const forget = () => again(() => r2Delete(to, key));
    const file = await again(() => r2GetTyped(from, key));
    if (!file) { if (sent) await forget(); out.gone++; return; }
    const want = hash(file.bytes), there = await again(() => r2GetTyped(to, key));
    let written = false;
    if (there && hash(there.bytes) === want) out.same++;
    else {
      flight?.add(key);
      await again(() => r2Put(to, key, file.bytes, file.contentType));
      const back = await again(() => r2GetTyped(to, key));
      if (!back || hash(back.bytes) !== want) {
        // Better none than a wrong one: without it the app reads it from the old store.
        await forget();
        throw new Error(back ? 'the new store gave back other bytes' : 'the new store did not keep it');
      }
      out.copied++; out.bytes += file.bytes.byteLength; written = true;
    }
    // Somebody may have deleted it between the first line and here. It does not come back to life in the new one.
    if ((sent || written) && !(await again(() => r2Has(from, key)))) {
      await forget();
      if (written) { out.copied--; out.bytes -= file.bytes.byteLength; } else out.same--;
      out.gone++;
    }
  };
  const move = async (key: string, sent = false) => {
    try { await one(key, sent); flight?.done(key); } catch (e) { out.bad.push({ key, why: e instanceof Error ? e.message : String(e) }); }
  };

  for (const key of flight?.left() ?? []) if (OURS.test(key)) await move(key, true);
  for (const prefix of prefixes) {
    let next: string | undefined;
    do {
      const page = await again(() => r2List(from, prefix, next));
      const left = page.items.filter(({ key }) => key.startsWith(prefix) && OURS.test(key));
      out.other += page.items.length - left.length; out.seen += left.length;
      await Promise.all(Array.from({ length: at }, async () => { for (let x = left.shift(); x; x = left.shift()) await move(x.key); }));
      said?.(out);
      next = page.next;
    } while (next);
  }
  return out;
}
