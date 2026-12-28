/** Deleting the copy that the old network left: the browser may still hold a file for a moment (lib/wire/import/old-files.ts). */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { oldCopy } from '@/lib/wire/import/old-files';

const fault = (name: string) => Object.assign(new Error(name), { name });
/** One file of the pool, of the database `me.db3`. Each time that it is asked to go, it does what `says` tells next. */
function disk(...says: (string | null)[]) {
  const head = new Uint8Array(512);
  head.set(new TextEncoder().encode('me.db3'));
  const removeEntry = vi.fn(async () => { const f = says.length > 1 ? says.shift() : says[0]; if (f) throw fault(f); });
  const pool = { entries: async function* () { yield ['f1', { kind: 'file', getFile: async () => new Blob([head]) }]; }, removeEntry };
  const root = { getDirectoryHandle: async () => ({ getDirectoryHandle: async () => pool }) };
  vi.stubGlobal('navigator', { storage: { getDirectory: async () => root } });
  return removeEntry;
}
const mark = JSON.stringify({ 'me.db3': { done: true } });

describe('the old copy', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

  it('waits for a file that the browser has not let go of yet', async () => {
    const remove = disk('NoModificationAllowedError', 'NoModificationAllowedError', null);
    await (await oldCopy(mark))!.delete();
    expect(remove).toHaveBeenCalledTimes(3);
  });
  it('gives up after two seconds, and at once with any other fault', async () => {
    vi.useFakeTimers();
    const held = disk('NoModificationAllowedError');
    const end = expect((await oldCopy(mark))!.delete()).rejects.toThrow('NoModificationAllowedError');
    await vi.advanceTimersByTimeAsync(2_500);
    await end;
    expect(held).toHaveBeenCalledTimes(20);
    disk('SecurityError');
    await expect((await oldCopy(mark))!.delete()).rejects.toThrow('SecurityError');
  });
  it('is only there when all of it was brought in', async () => {
    disk(null);
    expect(await oldCopy(JSON.stringify({ 'me.db3': { done: false } }))).toBeNull();
    expect(await oldCopy('')).toBeNull();
  });
});
