/**
 * lib/wire/import/sqlite.ts: reads the rows of a SQLite file. It cannot write: there is no code here that does.
 *
 * It is for the message database that the old SDK left in the browser (./old.ts). Reading it takes three things of the format
 * (https://sqlite.org/fileformat2.html): the pages of a table, the records in them, and the pages where a long record goes on.
 * One page is in memory at a time, so a history of any size can be read, and from any row.
 *
 * Nothing in the file is believed. A number that points outside, a page that comes twice or a record that does not fit is a
 * {@link DamagedError}, and what was read before is good.
 */
export interface Source {
  readonly size: number;
  /** As many bytes as asked for, or an error. */
  read(at: number, length: number): Uint8Array;
}
export type Value = null | number | bigint | string | Uint8Array;
export type Row = Record<string, Value> & { readonly rowid: number };

export class DamagedError extends Error {
  constructor(what: string) { super(`the old database is damaged: ${what}`); this.name = 'DamagedError'; }
}

const utf8 = new TextDecoder();
/** No table of ours is deeper than five pages; more than this is a loop. */
const DEEPEST = 40;

interface Varint { value: number | bigint; next: number }
function varint(b: Uint8Array, at: number): Varint {
  let value = 0n;
  for (let i = 0; i < 9; i++) {
    const x = b[at + i];
    if (x === undefined) throw new DamagedError('a number goes past the end');
    if (i === 8) return small(BigInt.asIntN(64, (value << 8n) | BigInt(x)), at + 9);
    value = (value << 7n) | BigInt(x & 0x7f);
    if (x < 0x80) return small(value, at + i + 1);
  }
  throw new DamagedError('a number without an end');
}
const small = (v: bigint, next: number): Varint => ({ value: v >= -9007199254740991n && v <= 9007199254740991n ? Number(v) : v, next });
function count(b: Uint8Array, at: number): { value: number; next: number } {
  const v = varint(b, at);
  if (typeof v.value !== 'number' || v.value < 0) throw new DamagedError('a length that is not one');
  return { value: v.value, next: v.next };
}

/** The columns that a `CREATE TABLE` names, in their order, and which one is only another name of the number of the row. */
export function columnsOf(sql: string): { names: string[]; rowid: string | null } {
  // Without comments, and with every quoted text in one piece.
  const pieces = sql.match(/--[^\n]*|\/\*[\s\S]*?\*\/|'(?:[^']|'')*'|"(?:[^"]|"")*"|`[^`]*`|\[[^\]]*\]|[(),]|[^\s(),'"`[]+/g) ?? [];
  const parts: string[][] = [[]];
  let depth = 0;
  for (const p of pieces) {
    if (p.startsWith('--') || p.startsWith('/*')) continue;
    if (p === ')' && --depth === 0) break;
    if (depth === 1 && p === ',') parts.push([]);
    else if (depth >= 1) parts[parts.length - 1].push(p);
    if (p === '(') depth++;
  }
  const names: string[] = [];
  let rowid: string | null = null;
  for (const [first, ...rest] of parts) {
    if (!first || /^(PRIMARY|FOREIGN|UNIQUE|CHECK|CONSTRAINT)$/i.test(first)) continue;
    const name = first.replace(/^["`[]|["`\]]$/g, '');
    names.push(name);
    if (/^INTEGER PRIMARY KEY\b/i.test(rest.join(' '))) rowid = name;
  }
  return { names, rowid };
}

export class Sqlite {
  private readonly page: number;
  private readonly usable: number;
  private readonly pages: number;
  private readonly tables = new Map<string, { root: number; names: string[]; rowid: string | null }>();

  constructor(private readonly source: Source) {
    if (source.size < 512) throw new DamagedError('it is too short');
    const h = source.read(0, 100);
    if (utf8.decode(h.subarray(0, 16)) !== 'SQLite format 3\0') throw new DamagedError('it is not a database');
    const size = (h[16] << 8) | h[17];
    this.page = size === 1 ? 65536 : size;
    if (this.page < 512 || (this.page & (this.page - 1)) !== 0) throw new DamagedError('pages of a size that does not exist');
    this.usable = this.page - h[20];
    if (this.usable < 480) throw new DamagedError('pages with nothing in them');
    // 1: UTF-8, which is what everybody uses. 0: a database with nothing in it.
    if (this.u32(h, 56) > 1) throw new DamagedError('its texts are not UTF-8');
    this.pages = Math.floor(source.size / this.page);
    for (const r of this.walk(1, { names: ['type', 'name', 'tbl_name', 'rootpage', 'sql'], rowid: null }, 0)) {
      if (r.type !== 'table' || typeof r.name !== 'string' || typeof r.rootpage !== 'number' || typeof r.sql !== 'string') continue;
      if (r.rootpage > 0 && !/\bWITHOUT\s+ROWID\b/i.test(r.sql)) this.tables.set(r.name, { root: r.rootpage, ...columnsOf(r.sql) });
    }
  }
  has(table: string): boolean { return this.tables.has(table); }

  /** The rows of a table in the order of their numbers, from the one after `after`. A column that the row does not have is null. */
  *rows(table: string, after = 0): Generator<Row> {
    const t = this.tables.get(table);
    if (t) yield* this.walk(t.root, t, after);
  }

  private u16(b: Uint8Array, at: number): number { return (b[at] << 8) | b[at + 1]; }
  private u32(b: Uint8Array, at: number): number { return ((b[at] << 24) | (b[at + 1] << 16) | (b[at + 2] << 8) | b[at + 3]) >>> 0; }
  private load(n: number): Uint8Array {
    if (n < 1 || n > this.pages) throw new DamagedError(`there is no page ${n}`);
    return this.source.read((n - 1) * this.page, this.page);
  }

  private *walk(root: number, t: { names: string[]; rowid: string | null }, after: number): Generator<Row> {
    const seen = new Set<number>();
    const path: { b: Uint8Array; cell: number; cells: number; start: number }[] = [];
    const go = (n: number): void => {
      if (seen.has(n) || path.length > DEEPEST) throw new DamagedError('its pages go in circles');
      seen.add(n);
      const b = this.load(n), start = n === 1 ? 100 : 0;
      if (b[start] !== 5 && b[start] !== 13) throw new DamagedError('a page that is not of a table');
      path.push({ b, cell: 0, cells: this.u16(b, start + 3), start });
    };
    go(root);
    while (path.length) {
      const p = path[path.length - 1];
      const leaf = p.b[p.start] === 13, list = p.start + (leaf ? 8 : 12);
      if (list + p.cells * 2 > this.usable) throw new DamagedError('a page that promises more than it has');
      if (p.cell > p.cells || (leaf && p.cell === p.cells)) { path.pop(); continue; }
      const last = p.cell === p.cells;
      const at = last ? 0 : this.u16(p.b, list + p.cell * 2);
      p.cell++;
      if (!leaf) {
        // The pages of an inner one, each with the largest number that it holds; and the last, with the rest.
        if (last) { go(this.u32(p.b, p.start + 8)); continue; }
        if (Number(varint(p.b, at + 4).value) > after) go(this.u32(p.b, at));
        continue;
      }
      const length = count(p.b, at), id = varint(p.b, length.next);
      const rowid = Number(id.value);
      if (rowid <= after) continue;
      yield this.record(this.payload(p.b, id.next, length.value), t, rowid);
    }
  }
  /** What a cell carries: in its page, and in the ones that follow if it is long. */
  private payload(b: Uint8Array, at: number, length: number): Uint8Array {
    if (length > this.source.size) throw new DamagedError('a row larger than the file');
    const most = this.usable - 35;
    let here = length;
    if (length > most) {
      const least = Math.floor(((this.usable - 12) * 32) / 255) - 23;
      here = least + ((length - least) % (this.usable - 4));
      if (here > most) here = least;
    }
    if (at + here > this.usable) throw new DamagedError('a row that goes out of its page');
    if (here === length) return b.subarray(at, at + length);
    const all = new Uint8Array(length);
    all.set(b.subarray(at, at + here));
    let next = this.u32(b, at + here);
    for (let done = here; done < length;) {
      // Each one brings something, so it ends.
      const p = this.load(next), n = Math.min(length - done, this.usable - 4);
      all.set(p.subarray(4, 4 + n), done);
      done += n;
      next = this.u32(p, 0);
    }
    return all;
  }
  private record(b: Uint8Array, t: { names: string[]; rowid: string | null }, rowid: number): Row {
    const row = Object.create(null) as Record<string, Value>;
    const head = count(b, 0);
    if (head.value > b.length) throw new DamagedError('a row without its contents');
    let kind = head.next, at = head.value;
    for (const name of t.names) {
      row[name] = null;
      if (kind >= head.value) continue; // a column added after this row was written
      const k = count(b, kind);
      kind = k.next;
      const size = k.value >= 12 ? (k.value - 12) >> 1 : [0, 1, 2, 3, 4, 6, 8, 8, 0, 0][k.value];
      if (size === undefined || k.value > 2 ** 31 || at + size > b.length) throw new DamagedError('a value that does not fit');
      const v = b.subarray(at, at + size);
      at += size;
      if (k.value >= 12) row[name] = k.value % 2 ? utf8.decode(v) : v.slice();
      else if (k.value === 7) row[name] = new DataView(v.buffer, v.byteOffset, 8).getFloat64(0);
      else if (k.value >= 8) row[name] = k.value - 8;
      else if (k.value > 0) {
        let n = 0n;
        for (const x of v) n = (n << 8n) | BigInt(x);
        row[name] = small(BigInt.asIntN(size * 8, n), 0).value;
      }
    }
    if (t.rowid) row[t.rowid] = rowid;
    row.rowid ??= rowid;
    return row as Row;
  }
}
