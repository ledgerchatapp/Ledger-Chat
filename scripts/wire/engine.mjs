#!/usr/bin/env node
/**
 * The message engine that the app serves (public/wire/<version>), built from engine/.
 *
 *   node scripts/wire/engine.mjs build <folder>   builds it there. Needs Rust (engine/rust-toolchain.toml) and wasm-bindgen
 *   node scripts/wire/engine.mjs put <folder>     puts what was built where the app serves it, and writes its version
 *   node scripts/wire/engine.mjs check <folder>   fails if what the app serves is not what was built
 *
 * The program is in the repository because the server that builds the app has no Rust. Nobody has to trust it: the workflow
 * "Message engine" builds it again from the source and runs `check`.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../..');
const FILES = ['wire_wasm.js', 'wire_wasm_bg.wasm'];
const SERVED = path.join(root, 'public/wire');
const VERSION = path.join(root, 'lib/wire/engine-version.ts');

/** Of both files: the program and the few lines that start it go together. */
export function versionOf(folder) {
  const h = createHash('sha256');
  for (const f of FILES) h.update(createHash('sha256').update(fs.readFileSync(path.join(folder, f))).digest());
  return h.digest('hex').slice(0, 16);
}
const served = () => /ENGINE_PATH = '\/wire\/([0-9a-z]+)'/.exec(fs.readFileSync(VERSION, 'utf8'))?.[1];

const [what, where] = process.argv.slice(2);
const folder = where && path.resolve(where);
if (!folder || !['build', 'put', 'check'].includes(what)) {
  console.error('node scripts/wire/engine.mjs build|put|check <folder>');
  process.exit(1);
}
if (what === 'build') {
  const engine = path.join(root, 'engine');
  // The paths of this computer do not go in the program, or two computers would not build the same one.
  const home = process.env.CARGO_HOME ?? path.join(process.env.HOME ?? '', '.cargo');
  const RUSTFLAGS = ['--cfg getrandom_backend="wasm_js"', `--remap-path-prefix=${home}=/cargo`, `--remap-path-prefix=${root}=/src`].join(' ');
  const run = (cmd, args) => execFileSync(cmd, args, { cwd: engine, stdio: 'inherit', env: { ...process.env, RUSTFLAGS } });
  run('cargo', ['rustc', '--release', '--locked', '-p', 'wire-wasm', '--target', 'wasm32-unknown-unknown', '--crate-type', 'cdylib', '--', '-C', 'opt-level=s', '-C', 'panic=abort', '-C', 'strip=symbols']);
  run('wasm-bindgen', ['--target', 'web', '--no-typescript', '--out-dir', folder, 'target/wasm32-unknown-unknown/release/wire_wasm.wasm']);
  console.log(versionOf(folder));
}
if (what === 'put') {
  const version = versionOf(folder);
  fs.rmSync(SERVED, { recursive: true, force: true });
  fs.mkdirSync(path.join(SERVED, version), { recursive: true });
  for (const f of FILES) fs.copyFileSync(path.join(folder, f), path.join(SERVED, version, f));
  fs.writeFileSync(VERSION, fs.readFileSync(VERSION, 'utf8').replace(/ENGINE_PATH = '[^']*'/, `ENGINE_PATH = '/wire/${version}'`));
  console.log(`public/wire/${version}`);
}
if (what === 'check') {
  const [built, now] = [versionOf(folder), served()];
  if (now === 'none') { console.log(`The app serves no engine yet. This one is ${built}.`); process.exit(0); }
  const real = versionOf(path.join(SERVED, now));
  if (built !== now || real !== now) {
    console.error(`The app serves ${now} (its files say ${real}) and the source builds ${built}. Take the artifact «wire-engine» of this run and: node scripts/wire/engine.mjs put <folder>`);
    process.exit(1);
  }
  console.log(`The app serves what the source builds: ${now}`);
}
