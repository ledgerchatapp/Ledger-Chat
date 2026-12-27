// The private files that a browser gives a page, on the disk of a computer: just what the message engine asks of them.
// The engine is the same program as in the app and keeps one encrypted database; here its files are real files in the
// agent's folder, readable only by this user.
//
// One process has them at a time. Two engines over one database would break it, so the folder is locked while it is open.
import { closeSync, existsSync, fsyncSync, fstatSync, ftruncateSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, renameSync, rmSync, statSync, writeFileSync, writeSync } from 'node:fs';
import { uptime } from 'node:os';
import { join } from 'node:path';

const BEAT_MS = 10_000;
/** Without a sign of life for this long, a lock from before the computer started again is nobody's. */
const QUIET_MS = 3 * BEAT_MS;
/** The clock can be corrected a little while the computer is on. More than this is another start. */
const SAME_START_MS = 120_000;
const open = new Set();
const held = new Set();
/** The handles that are opened while an engine opens, to close them with it: it leaves them to the end of the browser's worker. */
let opening = null;

export class FilesInUseError extends Error {
  constructor(folder, pid) {
    super(`Another Ledger Chat Agent (process ${pid}) has the messages in ${folder} open.`);
    this.inUse = true;
    this.name = 'NoModificationAllowedError';
  }
}

const startedAt = () => Date.now() - uptime() * 1000;
function alive(pid) {
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
}

/** Takes the folder for this process, or says who has it. Gives back how to let it go. */
export function lockFolder(folder, { pid = process.pid, isAlive = alive, start = startedAt } = {}) {
  const file = join(folder, 'owner.json');
  if (held.has(folder)) throw new FilesInUseError(folder, pid);
  let before = null;
  try { before = JSON.parse(readFileSync(file, 'utf8')); } catch { /* nobody, or cut in the middle of writing it */ }
  if (before && Number.isInteger(before.pid) && before.pid !== pid && isAlive(before.pid)) {
    // After a restart of the computer the number can belong to any other program.
    const sameStart = Math.abs(Number(before.start) - start()) < SAME_START_MS;
    const quiet = Date.now() - statSync(file).mtimeMs > QUIET_MS;
    if (sameStart || !quiet) throw new FilesInUseError(folder, before.pid);
  }
  const mark = () => {
    const tmp = `${file}.${pid}`;
    writeFileSync(tmp, JSON.stringify({ pid, start: start() }), { mode: 0o600 });
    renameSync(tmp, file);
  };
  mark();
  held.add(folder);
  const beat = setInterval(() => { try { mark(); } catch { /* the disk is full: the number still says who it is */ } }, BEAT_MS);
  beat.unref();
  return () => { clearInterval(beat); held.delete(folder); rmSync(file, { force: true }); };
}

class SyncHandle {
  #fd; #path;
  constructor(path) {
    if (open.has(path)) throw Object.assign(new Error('Access Handle in use'), { name: 'NoModificationAllowedError' });
    this.#fd = openSync(path, 'r+');
    this.#path = path;
    open.add(path);
    opening?.push(this);
  }
  read(into, { at = 0 } = {}) {
    let n = 0;
    while (n < into.byteLength) {
      const now = readSync(this.#fd, into, n, into.byteLength - n, at + n);
      if (!now) break;
      n += now;
    }
    return n;
  }
  write(from, { at = 0 } = {}) {
    let n = 0;
    while (n < from.byteLength) n += writeSync(this.#fd, from, n, from.byteLength - n, at + n);
    return n;
  }
  getSize() { return fstatSync(this.#fd).size; }
  truncate(size) { ftruncateSync(this.#fd, size); }
  flush() { fsyncSync(this.#fd); }
  close() {
    if (this.#fd === null) return;
    closeSync(this.#fd);
    this.#fd = null;
    open.delete(this.#path);
  }
}
class FileHandle {
  kind = 'file';
  constructor(path, name) { this.path = path; this.name = name; }
  async createSyncAccessHandle() { return new SyncHandle(this.path); }
}
const missing = (name) => Object.assign(new Error(`${name} is not there`), { name: 'NotFoundError' });
class Directory {
  kind = 'directory';
  constructor(path, name = '') { this.path = path; this.name = name; }
  #at(name) {
    if (!/^[\w.-]+$/.test(name) || name === '.' || name === '..') throw new TypeError(`not a file name: ${name}`);
    return join(this.path, name);
  }
  async getDirectoryHandle(name, { create = false } = {}) {
    const path = this.#at(name);
    if (create) mkdirSync(path, { recursive: true, mode: 0o700 });
    else if (!existsSync(path)) throw missing(name);
    return new Directory(path, name);
  }
  async getFileHandle(name, { create = false } = {}) {
    const path = this.#at(name);
    if (!existsSync(path)) {
      if (!create) throw missing(name);
      closeSync(openSync(path, 'a', 0o600));
    }
    return new FileHandle(path, name);
  }
  async removeEntry(name) { rmSync(this.#at(name)); }
  async *entries() {
    for (const e of readdirSync(this.path, { withFileTypes: true })) {
      if (e.isDirectory()) yield [e.name, new Directory(join(this.path, e.name), e.name)];
      else if (e.isFile()) yield [e.name, new FileHandle(join(this.path, e.name), e.name)];
    }
  }
}

/**
 * Runs `work` with the names that a browser has for these files, over `folder`, and takes them away again. The engine only
 * looks for them while it opens; nothing else in this process sees them for longer than that. Gives what `work` gives, and how
 * to close every file that it opened.
 */
export async function withFiles(folder, work) {
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const root = new Directory(folder);
  const names = {
    DedicatedWorkerGlobalScope: class { static [Symbol.hasInstance](o) { return o === globalThis; } },
    FileSystemSyncAccessHandle: SyncHandle, FileSystemFileHandle: FileHandle, FileSystemDirectoryHandle: Directory,
  };
  const before = Object.keys(names).map((n) => [globalThis, n, Object.getOwnPropertyDescriptor(globalThis, n)]);
  before.push([navigator, 'storage', Object.getOwnPropertyDescriptor(navigator, 'storage')]);
  for (const [n, value] of Object.entries(names)) Object.defineProperty(globalThis, n, { value, configurable: true, writable: true });
  Object.defineProperty(navigator, 'storage', { value: { getDirectory: async () => root }, configurable: true });
  const handles = opening = [];
  const close = () => handles.forEach((h) => h.close());
  try {
    return [await work(), close];
  } catch (e) {
    close();
    throw e;
  } finally {
    opening = null;
    for (const [where, n, was] of before) { if (was) Object.defineProperty(where, n, was); else delete where[n]; }
  }
}
