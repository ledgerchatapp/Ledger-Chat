/**
 * lib/storage/move.ts — the encrypted files, from one store to another, with people using the app (31 Dec 2026).
 * How it is done and in what order: docs/runbooks/mudar-almacen.md. The order to run is scripts/soberania/mudar-almacen.ts.
 *
 * It copies and never deletes from where they come. Each file is read back from the new store and its hash held against
 * the one that left, so «moved» means that whoever asks will get those bytes. It can be stopped and started again: what
 * is already there and is the same is not sent twice. Everything here is ciphertext: neither store, nor this, can open it.
 */
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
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

/** Where they go: another store, or a disk. */
export interface Place { get(key: string): Promise<{ bytes: Uint8Array; contentType?: string } | null>; put(key: string, bytes: Uint8Array, contentType: string): Promise<void>; delete(key: string): Promise<void> }
const inStore = (c: R2Config): Place => ({ get: (k) => r2GetTyped(c, k), put: (k, b, t) => r2Put(c, k, b, t), delete: (k) => r2Delete(c, k) });
const none = (e: unknown) => { if ((e as { code?: string }).code === 'ENOENT') return null; throw e; };
/** The disk of the app, with the names that it gives them (lib/storage/chat-attachment-store.ts). Each file is whole there, or it is not there. */
export function onDisk(dir: string): Place {
  const at = (key: string) => { const [scope, id] = key.split('/'); return path.join(dir, scope === 'chat-attachments' ? '' : scope, `${id}.bin`); };
  return {
    get: async (k) => { const bytes = await readFile(at(k)).catch(none); return bytes && { bytes }; },
    put: async (k, b) => { const f = at(k); await mkdir(path.dirname(f), { recursive: true }); try { await writeFile(`${f}.new`, b); await rename(`${f}.new`, f); } catch (e) { await rm(`${f}.new`, { force: true }); throw e; } },
    delete: (k) => rm(at(k), { force: true }),
  };
}
/** What of ours is on a disk already, in bytes. */
export async function bytesOn(dir: string): Promise<number> {
  let all = 0;
  for (const d of [dir, ...PREFIXES.map((p) => path.join(dir, p))]) for (const n of await readdir(d).catch(() => [] as string[])) if (/^[0-9a-f]{32}\.bin$/.test(n)) all += (await stat(path.join(d, n)).catch(() => ({ size: 0 }))).size;
  return all;
}

const OURS = new RegExp(`^(?:${PREFIXES.join('|')})[0-9a-f]{32}$`);
const hash = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');

export async function moveStore(from: R2Config, place: R2Config | Place, o: { prefixes?: readonly string[]; at?: number; tries?: number; flight?: Flight; wait?: (ms: number) => Promise<void>; said?: (so: Moved) => void } = {}): Promise<Moved> {
  const { prefixes = PREFIXES, at = 8, tries = 3, flight, wait = (ms) => new Promise((r) => setTimeout(r, ms)), said } = o;
  const to = 'put' in place ? place : inStore(place);
  const out: Moved = { seen: 0, copied: 0, bytes: 0, same: 0, gone: 0, other: 0, bad: [] };
  const again = async <T>(f: () => Promise<T>): Promise<T> => { for (let n = 1; ; n++) try { return await f(); } catch (e) { if (n >= tries) throw e; await wait(500 * 2 ** n); } };

  /** `sent`: this program has written it to the new store, now or before it was killed. */
  const one = async (key: string, sent: boolean): Promise<void> => {
    // What is written there may have to be taken away again, also when the question that decides it fails: so each one is asked again
    // by itself, and not the whole from the beginning.
    const forget = () => again(() => to.delete(key));
    const file = await again(() => r2GetTyped(from, key));
    if (!file) { if (sent) await forget(); out.gone++; return; }
    const want = hash(file.bytes), there = await again(() => to.get(key));
    let written = false;
    if (there && hash(there.bytes) === want) out.same++;
    else {
      flight?.add(key);
      await again(() => to.put(key, file.bytes, file.contentType));
      const back = await again(() => to.get(key));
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

/**
 * Over and over until nothing new comes, and for as long as somebody may still be sending to the old one: the address that a phone was given to send a file is
 * good for a while after the app stopped giving them. Only then can the old one be left. `still`: that is so.
 */
export async function moveUntilStill(once: () => Promise<Moved>, o: { settleMs: number; now?: () => number; wait?: (ms: number) => Promise<void>; passes?: number }): Promise<{ still: boolean; last: Moved }> {
  const now = o.now ?? Date.now, wait = o.wait ?? ((ms: number) => new Promise((r) => setTimeout(r, ms))), begun = now(); let last: Moved;
  for (let i = 0; ; i++) {
    const at = now(); last = await once();
    // It began when nobody could be sending any more, and it found nothing.
    if (!last.bad.length && !last.copied && at - begun >= o.settleMs) return { still: true, last };
    if (i + 1 >= (o.passes ?? 40)) return { still: false, last };
    const left = o.settleMs - (now() - begun); await wait(last.copied || left <= 0 ? 5_000 : Math.min(left, 60_000));
  }
}
