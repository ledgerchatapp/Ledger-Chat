#!/usr/bin/env node
/**
 * The program of mediasoup that moves the sound and the pictures, as its authors publish it. Its own installer takes whatever is at the address;
 * this one says which bytes have to come, and stops with any other. For another version: package.json, and the two fingerprints of the .tgz.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const BYTES = {
  version: '3.40.0',
  x64: '1f172ba7777fb1ddd9664e627362a2f0761c09bb2892b2394d62189455892469',
  arm64: '0e1fc79bea8ce7652df221e0bc959951fceb5ae2e7d432c7f115e17e3993fc1a',
};
const here = path.dirname(fileURLToPath(import.meta.url)), at = path.join(here, 'node_modules/mediasoup');

async function main() {
  const version = JSON.parse(readFileSync(path.join(at, 'package.json'), 'utf8')).version, want = BYTES[process.arch];
  if (version !== BYTES.version) throw new Error(`mediasoup is ${version}, and the fingerprints are of ${BYTES.version}`);
  if (process.platform !== 'linux' || !want) throw new Error(`there is none for ${process.platform} ${process.arch}: npm rebuild mediasoup`);
  const base = process.env.MEDIASOUP_WORKER_PREBUILT_DOWNLOAD_BASE_URL || 'https://github.com/versatica/mediasoup/releases/download';
  const res = await fetch(`${base}/${version}/mediasoup-worker-${version}-linux-${process.arch}-kernel6.tgz`), got = Buffer.from(await res.arrayBuffer()), is = createHash('sha256').update(got).digest('hex');
  if (!res.ok || is !== want) throw new Error(`what came is not what was expected (HTTP ${res.status}, ${is})`);
  const out = path.join(at, 'worker/out/Release'), tmp = mkdtempSync(path.join(tmpdir(), 'sfu-'));
  mkdirSync(out, { recursive: true }); writeFileSync(path.join(tmp, 'w.tgz'), got);
  execFileSync('tar', ['-xzf', path.join(tmp, 'w.tgz'), '-C', out, 'mediasoup-worker']); chmodSync(path.join(out, 'mediasoup-worker'), 0o755); rmSync(tmp, { recursive: true });
  console.log(`mediasoup-worker ${version}, ${process.arch}: ${is}`);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e.message); process.exit(1); });
