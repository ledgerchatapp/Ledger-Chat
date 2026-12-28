/**
 * lib/wire/import/old-files.ts: the files that the old SDK left, once their history is in our database (./bring.ts).
 *
 * They are not encrypted and the app does not need them any more, so the person can delete them (Settings, Storage). Only those of
 * this account whose history came whole: another account of this browser may not have opened the app since the change.
 */
interface OldCopy { bytes: number; delete(): Promise<void> }

/** The names of the databases that came whole, from what the engine keeps of it. */
export function broughtWhole(mark: string): Set<string> {
  try {
    const all = JSON.parse(mark || '{}') as Record<string, { done?: unknown }>;
    return new Set(Object.entries(all).filter(([, m]) => m?.done === true).map(([name]) => name));
  } catch { return new Set(); }
}

/** The browser lets go of a file a moment after the worker that read it has ended. It is waited for, two seconds at most. */
async function letGo(remove: () => Promise<void>, tries = 20): Promise<void> {
  for (;;) {
    try { return await remove(); } catch (e) {
      const name = (e as Error)?.name;
      if (name === 'NotFoundError') return;
      if (name !== 'NoModificationAllowedError' || --tries <= 0) throw e;
      await new Promise((r) => { setTimeout(r, 100); });
    }
  }
}

/** Null if there is nothing that can be deleted. */
export async function oldCopy(mark: string): Promise<OldCopy | null> {
  const whole = broughtWhole(mark);
  if (!whole.size) return null;
  const found: { file: string; bytes: number }[] = [];
  let dir: any;
  try {
    dir = await (await ((await navigator.storage.getDirectory()) as any).getDirectoryHandle('.opfs-libxmtp-metadata')).getDirectoryHandle('.opaque');
    for await (const [file, h] of dir.entries()) {
      if (h.kind !== 'file') continue;
      const f = (await h.getFile()) as File;
      const b = new Uint8Array(await f.slice(0, 512).arrayBuffer()), end = b.indexOf(0);
      const name = end > 0 ? new TextDecoder().decode(b.subarray(0, end)) : '';
      if (whole.has(name.replace(/-journal$/, ''))) found.push({ file, bytes: f.size });
    }
  } catch { return null; }
  if (!found.length) return null;
  return {
    bytes: found.reduce((n, f) => n + f.bytes, 0),
    delete: async () => { for (const { file } of found) await letGo(() => dir.removeEntry(file)); },
  };
}
