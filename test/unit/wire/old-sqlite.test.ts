/** Our own reader of SQLite against SQLite itself: whatever is in a table, both say the same. */
import { describe, expect, it } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { columnsOf, DamagedError, Sqlite, type Row, type Source } from '@/lib/wire/import/sqlite';

const source = (b: Uint8Array): Source => ({
  size: b.length,
  read(at, length) { if (at + length > b.length) throw new DamagedError('it ends before'); return b.subarray(at, at + length); },
});
function file(make: (db: DatabaseSync) => void): { bytes: Uint8Array; rows: (table: string) => Record<string, unknown>[] } {
  const dir = mkdtempSync(join(tmpdir(), 'old-sqlite-'));
  const path = join(dir, 'a.db');
  const db = new DatabaseSync(path);
  make(db);
  const all = new Map<string, Record<string, unknown>[]>();
  for (const { name } of db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]) {
    const q = db.prepare(`SELECT rowid AS rowid, * FROM "${name}" ORDER BY rowid`);
    q.setReadBigInts(true);
    all.set(name, q.all() as Record<string, unknown>[]);
  }
  db.close();
  const bytes = new Uint8Array(readFileSync(path));
  rmSync(dir, { recursive: true, force: true });
  return { bytes, rows: (t) => all.get(t)! };
}
/** The same way of writing for both. */
const plain = (r: Row | Record<string, unknown>) => Object.fromEntries(Object.entries(r).map(([k, v]) =>
  [k, v instanceof Uint8Array ? `x'${Buffer.from(v).toString('hex')}'` : typeof v === 'bigint' || (typeof v === 'number' && Number.isInteger(v)) ? `${v}` : v]).sort());

describe('the reader of the old database', () => {
  for (const page of [512, 1024, 4096, 65536]) {
    it(`gives what SQLite gives, with pages of ${page}`, () => {
      const f = file((db) => {
        db.exec(`PRAGMA page_size = ${page}; CREATE TABLE a(x, "a name" TEXT DEFAULT 'a, b' NOT NULL, -- a note, with a comma
          n INTEGER, f REAL, b BLOB, UNIQUE (n, x)); CREATE TABLE named(id INTEGER PRIMARY KEY, t TEXT); CREATE TABLE empty(z)`);
        const q = db.prepare('INSERT INTO a VALUES(?, ?, ?, ?, ?)');
        const numbers = [0, 1, -1, 127, -128, 40000, -8388608, 2147483647, 1n << 47n, -(1n << 62n), 1798382495216000010n];
        for (let i = 0; i < 700; i++) {
          // Of every length around the ones where a row starts to go on in other pages.
          const long = new Uint8Array(i % 50 === 0 ? i * 97 : (i * 7) % (page + 90)).fill(i);
          q.run(i % 3 ? null : `é${i}`, 'ñ 中文 🙂'.repeat(i % 5), numbers[i % numbers.length], i / 7, long);
        }
        db.exec('DELETE FROM a WHERE rowid % 11 = 0; ALTER TABLE a ADD COLUMN later TEXT');
        db.prepare('INSERT INTO named VALUES(?, ?)').run(7000000000, 'far');
        db.prepare('INSERT INTO named VALUES(?, ?)').run(3, 'near');
      });
      const mine = new Sqlite(source(f.bytes));
      for (const t of ['a', 'named', 'empty']) expect([...mine.rows(t)].map(plain)).toEqual(f.rows(t).map(plain));
      // From the middle: neither one more nor one less.
      expect([...mine.rows('a', 333)].map((r) => r.rowid)).toEqual(f.rows('a').map((r) => Number(r.rowid)).filter((n) => n > 333));
      expect([...mine.rows('nothing')]).toEqual([]);
    }, 30_000); // about a second alone. On a machine of GitHub that is doing other things it took eight (2 Jan 2027)
  }

  it('reads the names of the columns through notes, quotes and conditions', () => {
    expect(columnsOf(`CREATE TABLE "groups"( -- Random ID, made (there)
      "id" BLOB PRIMARY KEY NOT NULL, /* , */ n BIGINT DEFAULT (CAST(strftime('%s, ''now') AS INTEGER) * 10), [odd one] INT CHECK (a IN (1, 2)),
      rowid integer PRIMARY KEY CHECK (rowid = 1), PRIMARY KEY (a, b), FOREIGN KEY (n) REFERENCES x(y))`))
      .toEqual({ names: ['id', 'n', 'odd one', 'rowid'], rowid: 'rowid' });
  });

  it('ends with an error, and never in a loop, whatever is broken', () => {
    const f = file((db) => {
      db.exec('CREATE TABLE a(x)');
      const q = db.prepare('INSERT INTO a VALUES(?)');
      for (let i = 0; i < 400; i++) q.run('y'.repeat((i * 37) % 9000));
    });
    let seed = 7, damaged = 0, whole = 0;
    const draw = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
    for (let i = 0; i < 400; i++) {
      let b = f.bytes.slice();
      for (let k = draw(20); k >= 0; k--) b[draw(b.length)] = draw(256);
      if (i % 4 === 0) b = b.subarray(0, draw(b.length));
      let rows = 0;
      try { for (const r of new Sqlite(source(b)).rows('a')) if (r) rows++; whole++; } catch (e) { expect(e).toBeInstanceOf(DamagedError); damaged++; }
      expect(rows).toBeLessThan(100_000);
    }
    expect(damaged).toBeGreaterThan(50);
    expect(whole).toBeGreaterThan(10);
    for (const b of [new Uint8Array(0), new Uint8Array(4096), new TextEncoder().encode('SQLite format 3\0'.padEnd(600, 'z'))]) expect(() => new Sqlite(source(b))).toThrow(DamagedError);
  });
});
