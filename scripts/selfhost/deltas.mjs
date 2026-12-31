#!/usr/bin/env node
/**
 * What changed in each file of the app since the version before, for whoever has that one: RFC 9842, Compression Dictionary Transport. The
 * browser says which file it keeps (Available-Dictionary, its SHA-256) and the door gives only the difference (selfhost/door/Caddyfile). A
 * browser that does not know of this asks as always and gets the whole file.
 *
 *   node scripts/selfhost/deltas.mjs <files of now> <files of before>
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import { filesOf } from './stamp.mjs';

const HASH = /([-.])[0-9a-f]{10,16}(\.js)$/;
/** RFC 9842, section 5: these eight bytes, the SHA-256 of what it is compressed against, and Zstandard. */
export const MAGIC = Buffer.from([0x5e, 0x2a, 0x4d, 0x18, 0x20, 0, 0, 0]);
export function delta(now, before) {
  const z = zlib.constants;
  return Buffer.concat([MAGIC, createHash('sha256').update(before).digest(), zlib.zstdCompressSync(now, { dictionary: before, params: { [z.ZSTD_c_compressionLevel]: 19, [z.ZSTD_c_windowLog]: Math.min(23, Math.max(17, Math.ceil(Math.log2(now.length + before.length + 1)))) } })]);
}
export function deltas(now, before) {
  const was = new Map(), out = { files: 0, whole: 0, delta: 0 };
  for (const f of filesOf(before)) if (HASH.test(f)) was.set(path.relative(before, f).replace(HASH, '$1*$2'), f);
  for (const f of filesOf(now)) {
    const rel = path.relative(now, f), old = HASH.test(f) && was.get(rel.replace(HASH, '$1*$2'));
    if (!old || path.relative(before, old) === rel) continue;
    const a = fs.readFileSync(f), b = fs.readFileSync(old), d = delta(a, b), whole = fs.existsSync(`${f}.br`) ? fs.statSync(`${f}.br`).size : a.length;
    out.files++; out.whole += whole; out.delta += Math.min(d.length, whole);
    if (d.length > whole * 0.8) continue;
    // As the browser says it, with its colons: the door looks for that name. A slash inside makes a folder, and nothing else changes.
    const to = `${f}.:${createHash('sha256').update(b).digest('base64')}:.dcz`; fs.mkdirSync(path.dirname(to), { recursive: true });
    // Whole or not there: the door is giving files meanwhile, and a browser keeps what it gets for a year.
    fs.writeFileSync(`${to}.part`, d); fs.renameSync(`${to}.part`, to);
  }
  return out;
}
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [now, before] = process.argv.slice(2), r = fs.existsSync(before) ? deltas(now, before) : { files: 0, whole: 0, delta: 0 };
  console.log(`${r.files} files are another version: ${Math.round(r.whole / 1024)} KB whole, ${Math.round(r.delta / 1024)} KB of changes`);
}
