/**
 * lib/wire/import/files.ts: the files where the old SDK kept its databases (`.opfs-libxmtp-metadata/.opaque`). Only for a
 * worker: only a worker may open them this way.
 *
 * Each one is a database or its journal, under a number, with its real name in the first bytes. If the old app was closed in
 * the middle of a write, the pages that it was changing are put back first (lib/xmtp/db-rollback.ts), as SQLite would have
 * done. That is the only thing that is ever written there.
 */
import { hasCutChanges, POOL_CONTENT_AT, undoCutChanges, type SyncHandle } from '@/lib/xmtp/db-rollback';
import type { OldFile, OldFiles } from './bring';
import { DamagedError, type Source } from './sqlite';

type Handle = SyncHandle & { close(): void };

class Part implements Source {
  readonly size: number;
  constructor(private readonly h: SyncHandle) { this.size = Math.max(0, h.getSize() - POOL_CONTENT_AT); }
  read(at: number, length: number): Uint8Array {
    const b = new Uint8Array(length);
    if (this.h.read(b, { at: POOL_CONTENT_AT + at }) !== length) throw new DamagedError('it ends before it should');
    return b;
  }
}

/** The databases among the files of the pool, each with its name. */
export function databasesIn(handles: readonly SyncHandle[]): OldFile[] {
  return handles.flatMap((h) => {
    const b = new Uint8Array(512);
    const n = h.read(b, { at: 0 }), end = b.indexOf(0);
    const name = n === 512 && end > 0 ? new TextDecoder().decode(b.subarray(0, end)) : '';
    return name.replace(/^\//, '').startsWith('xmtp-') && name.endsWith('.db3') ? [{ name, source: new Part(h) }] : [];
  });
}

/** Null: there is nothing, or another window of the app has them open now. The next time will do. */
export async function openOldFiles(report?: (code: string, e?: unknown) => void): Promise<OldFiles | null> {
  const open: Handle[] = [];
  const close = () => { for (const h of open.splice(0)) { try { h.close(); } catch { /* closed with the worker */ } } };
  try {
    const root = (await navigator.storage.getDirectory()) as any;
    const dir = await (await root.getDirectoryHandle('.opfs-libxmtp-metadata')).getDirectoryHandle('.opaque');
    for await (const [, h] of dir.entries()) if (h.kind === 'file') open.push(await h.createSyncAccessHandle());
    if (hasCutChanges(open) && undoCutChanges(open).includes('failed')) {
      // No room to put the old pages back. They are still in the journal, so nothing is lost: another day.
      report?.('old_not_repaired');
      close();
      return null;
    }
    return { files: databasesIn(open), close };
  } catch (e) {
    close();
    const name = (e as Error)?.name ?? '';
    if (!/NotFoundError|NoModificationAllowed|InvalidState/.test(name)) report?.('old_files', e);
    return null;
  }
}
