#!/usr/bin/env node
/**
 * Puts the message engine where the app serves it: public/wire/<version>, and that version in lib/wire/engine-version.ts.
 *
 *   docker build --target wire-engine --build-arg NEXT_PUBLIC_WIRE=on --output type=local,dest=/tmp/engine .
 *   node scripts/wire/engine.mjs /tmp/engine
 *   node scripts/wire/engine.mjs --version /tmp/engine    only says the version
 *
 * The version is the hash of what is inside, so a browser can keep it for ever and a new one is never confused with the old.
 * No built program is kept in the repository: the image of the app builds it from the source (Dockerfile), when it uses it.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../..');
const FILES = ['wire_wasm.js', 'wire_wasm_bg.wasm'];
const args = process.argv.slice(2).filter((a) => a !== '--version');
if (args.length !== 1) { console.error('node scripts/wire/engine.mjs [--version] <folder with the engine>'); process.exit(1); }
const folder = path.resolve(args[0]);

// Of both files: the program and the few lines that start it go together.
const all = createHash('sha256');
for (const f of FILES) all.update(createHash('sha256').update(fs.readFileSync(path.join(folder, f))).digest());
const version = all.digest('hex').slice(0, 16);

if (!process.argv.includes('--version')) {
  const served = path.join(root, 'public/wire'), names = path.join(root, 'lib/wire/engine-version.ts');
  fs.rmSync(served, { recursive: true, force: true });
  fs.mkdirSync(path.join(served, version), { recursive: true });
  for (const f of FILES) fs.copyFileSync(path.join(folder, f), path.join(served, version, f));
  const before = fs.readFileSync(names, 'utf8');
  if (!/ENGINE_PATH = '[^']*'/.test(before)) throw new Error('lib/wire/engine-version.ts has no ENGINE_PATH');
  fs.writeFileSync(names, before.replace(/ENGINE_PATH = '[^']*'/, `ENGINE_PATH = '/wire/${version}'`));
}
console.log(version);
