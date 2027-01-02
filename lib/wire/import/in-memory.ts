/**
 * lib/wire/import/in-memory.ts: a file that is read as it is and written only in memory.
 *
 * During the last collection (./collect.worker.ts) the old engine believes that it has its files, and it writes in them all the time. If that
 * reached the disk, going back to the version of before would find a database that somebody else has changed: what was waiting to be sent
 * would be marked as sent, and a collection cut in the middle would leave half a change. So none of it is written. What came is read from
 * here (./bring.ts), and with the worker all of it is gone.
 */
import type { SyncHandle } from '@/lib/xmtp/db-rollback';

const BLOCK = 4096;

export class InMemory implements SyncHandle {
  private changed = new Map<number, Uint8Array>();
  private size: number;
  /** How much of the file still counts. Cut short and made long again, what was there is not there any more. */
  private counts: number;

  constructor(private readonly file: Pick<SyncHandle, 'read' | 'getSize'> & { close?(): void }) {
    this.size = this.counts = file.getSize();
  }
  getSize(): number { return this.size; }
  read(into: Uint8Array, { at = 0 }: { at?: number } = {}): number {
    const n = Math.max(0, Math.min(into.length, this.size - at)), here = into.subarray(0, n);
    const real = Math.max(0, Math.min(n, this.counts - at));
    if (real && this.file.read(here.subarray(0, real), { at }) !== real) throw new Error('the file ends before it should');
    here.fill(0, real);
    for (let k = Math.floor(at / BLOCK); k * BLOCK < at + n; k++) {
      const b = this.changed.get(k);
      if (!b) continue;
      const from = Math.max(at, k * BLOCK), to = Math.min(at + n, (k + 1) * BLOCK);
      here.set(b.subarray(from - k * BLOCK, to - k * BLOCK), from - at);
    }
    return n;
  }
  write(from: Uint8Array, { at = 0 }: { at?: number } = {}): number {
    if (!from.length) return 0;
    for (let done = 0; done < from.length;) {
      const k = Math.floor((at + done) / BLOCK), inside = at + done - k * BLOCK, n = Math.min(BLOCK - inside, from.length - done);
      let b = this.changed.get(k);
      if (!b) {
        b = new Uint8Array(BLOCK);
        if (n < BLOCK) this.read(b, { at: k * BLOCK });
        this.changed.set(k, b);
      }
      b.set(from.subarray(done, done + n), inside);
      done += n;
    }
    this.size = Math.max(this.size, at + from.length);
    return from.length;
  }
  truncate(size: number): void {
    this.counts = Math.min(this.counts, size);
    for (const [k, b] of this.changed) {
      if (k * BLOCK >= size) this.changed.delete(k);
      else if ((k + 1) * BLOCK > size) b.fill(0, size - k * BLOCK);
    }
    this.size = size;
  }
  flush(): void { /* there is nothing to keep */ }
  close(): void { this.file.close?.(); }
  /** As it is at this moment, although it goes on being written. */
  copy(): InMemory {
    const c = new InMemory(this.file);
    [c.size, c.counts] = [this.size, this.counts];
    c.changed = new Map([...this.changed].map(([k, b]) => [k, b.slice()]));
    return c;
  }
}

/** From here on, every private file that this worker opens is one of these. Gives the ones that it has opened. */
export function nothingToDisk(): InMemory[] {
  const opened: InMemory[] = [];
  // Not in the types of a worker that the app uses: the same names as in the browser.
  const files = (globalThis as any).FileSystemFileHandle.prototype as { createSyncAccessHandle(): Promise<SyncHandle & { close(): void }> };
  const real = files.createSyncAccessHandle;
  files.createSyncAccessHandle = async function (this: unknown) {
    const f = new InMemory(await real.call(this as typeof files));
    opened.push(f);
    return f;
  };
  return opened;
}
