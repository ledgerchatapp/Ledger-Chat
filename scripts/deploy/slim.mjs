#!/usr/bin/env node
/**
 * After the build, only what production runs (1 Jan 2027).
 *
 * The image of ledgerchat.org carried every package that builds and tests the app: Hardhat, the compilers, two copies of the tool that
 * packs Next.js, the programs of a proof for macOS. They are most of its weight, and nothing that runs asks for them.
 *
 *   node scripts/deploy/slim.mjs            takes them out of node_modules, here. Only in the image: Dockerfile, stage "built-slim"
 *   node scripts/deploy/slim.mjs --look     says what it would take out, and touches nothing
 *
 * What stays, whole packages and never half of one:
 *
 *   1. every package from which Next.js needs a file. It writes them down for each page when it builds (.next/**\/*.nft.json);
 *   2. every package that the server leaves to Node (`module.exports = require("…")` in .next/server), with all that it depends on: some
 *      of them ask for a piece by a name that is only known when they run;
 *   3. the packages of our own programs that run beside the server, with all that they depend on: the ones that start.sh starts, and the
 *      ones that the operator runs there (docs/runbooks).
 *
 * From those it takes the source maps, the types, and the programs for a machine that is not this one. The folder of the app does not
 * change: its pages, public/, the migrations, scripts/ and the rest are the same as in the whole image.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/** Programs of ours that run where the server runs. A folder means every program in it. */
export const PROGRAMS = ['scripts/serve.js', 'scripts/railway-pre-deploy.js', 'scripts/db-maintenance.mjs', 'scripts/calls/check-signalling.mjs', 'scripts/calls/check-sfu.mjs',
  'scripts/soberania/carpeta.mjs', 'scripts/soberania/mudar-almacen.ts', 'scripts/deploy', 'scripts/alpha', 'scripts/beta', 'scripts/ops'];
/** Asked for by their name in an order and not in an import: `npx prisma migrate deploy`, `npx tsx scripts/…`, and what draws the pictures of next/image. */
export const BY_NAME = ['next', 'react', 'react-dom', 'prisma', '@prisma/client', 'sharp', 'tsx'];

/** The compiler of Next.js, 143 MB twice. It builds pages; a server that only gives them never loads it. */
const BUILDS = /^@next\/swc-/;

const files = (dir, keep = () => true) => (fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }) : []).flatMap((e) => {
  const p = path.join(dir, e.name);
  return e.isDirectory() ? (keep(p) ? files(p, keep) : []) : [p];
});
const nameOf = (asked) => asked.split('/').slice(0, asked.startsWith('@') ? 2 : 1).join('/');

/** node_modules/a/node_modules/@b/c for a file inside it, or null. */
export function packageOf(file) {
  const parts = file.split(path.sep).join('/').split('/'), at = parts.lastIndexOf('node_modules');
  if (at < 0 || !parts[at + 1] || parts[at + 1].startsWith('.')) return null;
  return parts.slice(0, at + (parts[at + 1].startsWith('@') ? 3 : 2)).join('/');
}

/** Where Node would find a package asked for from a folder. */
function find(root, from, name) {
  for (let d = from; ; d = path.posix.dirname(d)) {
    const at = path.posix.join(d === '.' ? '' : d, 'node_modules', name);
    if (fs.existsSync(path.join(root, at, 'package.json'))) return at;
    if (d === '.' || d === '/' || d === '') return null;
  }
}

/** The packages that stay, each with the first reason found. */
export function kept(root = '.') {
  const stay = new Map();
  const whole = (at, why) => {
    const todo = [at];
    while (todo.length) {
      const p = todo.pop();
      if (!p || (stay.get(p) ?? '').startsWith('whole: ')) continue;
      stay.set(p, `whole: ${why}`);
      const { dependencies, optionalDependencies } = JSON.parse(fs.readFileSync(path.join(root, p, 'package.json'), 'utf8'));
      for (const d of Object.keys({ ...dependencies, ...optionalDependencies })) if (!BUILDS.test(d)) todo.push(find(root, p, d));
    }
  };

  // 3. Our programs. Only the names between quotes after from, import or require: no comment, no text.
  const text = (f) => fs.readFileSync(path.join(root, f), 'utf8');
  const ours = PROGRAMS.flatMap((p) => (/\.([mc]?js|ts)$/.test(p) ? [p] : files(path.join(root, p)).map((f) => path.relative(root, f)).filter((f) => /\.([mc]?js|ts)$/.test(f))));
  for (const f of ours) for (const [, asked] of text(f).matchAll(/^(?!\s*(?:\*|\/\/)).*?(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)['"]([@a-z][\w@./-]*)['"]/gm)) {
    const at = find(root, '.', nameOf(asked));
    if (at) whole(at, f);
  }
  for (const n of BY_NAME) { const at = find(root, '.', n); if (at) whole(at, 'asked for by its name'); }

  // 2. What the server leaves to Node.
  for (const f of files(path.join(root, '.next/server')).filter((x) => x.endsWith('.js'))) {
    for (const [, asked] of fs.readFileSync(f, 'utf8').matchAll(/module\.exports\s*=\s*(?:require|import)\("([@a-z][^"]*)"\)/g)) {
      const at = find(root, '.', nameOf(asked));
      if (at) whole(at, 'the server leaves it to Node');
    }
  }

  // 1. What Next.js wrote down.
  const lists = files(path.join(root, '.next'), (d) => !/[\\/]\.next[\\/](cache|static)$/.test(d)).filter((f) => f.endsWith('.nft.json'));
  for (const list of lists) for (const f of JSON.parse(fs.readFileSync(list, 'utf8')).files) {
    const p = packageOf(path.relative(root, path.resolve(path.dirname(list), f)));
    if (p && !stay.has(p) && fs.existsSync(path.join(root, p, 'package.json'))) stay.set(p, 'Next.js needs a file of it');
  }
  if (!lists.length) throw new Error('No list of Next.js in .next: build first. Nothing was touched.');
  return stay;
}

/** Every package that is installed, with those inside others. */
export function installed(root = '.') {
  const out = [];
  const look = (dir) => {
    for (const e of fs.existsSync(path.join(root, dir)) ? fs.readdirSync(path.join(root, dir), { withFileTypes: true }) : []) {
      if (!e.isDirectory() || e.name.startsWith('.')) continue;
      const at = path.posix.join(dir, e.name);
      if (e.name.startsWith('@')) { look(at); continue; }
      out.push(at);
      look(path.posix.join(at, 'node_modules'));
    }
  };
  look('node_modules');
  return out;
}

const LINUX = process.arch === 'arm64' ? 'arm64-linux' : 'amd64-linux';
/** Inside a package that stays: nothing that runs opens these. */
export const idle = (f) => /\.(?:map|d\.ts|d\.mts|d\.cts)$/.test(f)
  || (/\/bb\.js\/build\/(?:amd64|arm64)-(?:linux|macos)\//.test(f) && !f.includes(`/build/${LINUX}/`))
  || /\/@img\/sharp-(?:libvips-)?(?:linuxmusl|darwin|win32|wasm32)[^/]*\//.test(f);

export function slim({ root = '.', look = false } = {}) {
  const stay = kept(root), all = installed(root);
  // A server without these does not start, or starts and cannot migrate: better a build that fails than that.
  for (const n of ['next', 'react', 'react-dom', 'pg', 'prisma', '@prisma/client', '@zkpassport/sdk']) if (!stay.has(`node_modules/${n}`)) throw new Error(`${n} would have been taken out. Nothing was touched.`);
  const size = (f) => fs.lstatSync(f).size;
  let before = 0, after = 0, out = 0;
  for (const at of all) {
    const own = files(path.join(root, at), (d) => path.basename(d) !== 'node_modules'), goes = !stay.has(at);
    if (goes) out++;
    for (const f of own) {
      const n = size(f); before += n;
      if (goes || idle(f.split(path.sep).join('/'))) { if (!look) fs.rmSync(f); } else after += n;
    }
  }
  if (!look) {
    // The folders that were left empty, and the orders in .bin that lead nowhere.
    const sweep = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) if (e.isDirectory()) sweep(path.join(d, e.name)); if (!fs.readdirSync(d).length) fs.rmdirSync(d); };
    sweep(path.join(root, 'node_modules'));
    for (const bin of files(path.join(root, 'node_modules')).filter((f) => /[\\/]\.bin[\\/]/.test(f))) if (!fs.existsSync(bin)) fs.rmSync(bin);
  }
  return { packages: all.length, out, before, after, stay };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const look = process.argv.includes('--look');
  const r = slim({ look });
  const mb = (n) => `${Math.round(n / 1e6)} MB`;
  if (process.argv.includes('--list')) for (const [p, why] of [...r.stay].sort()) console.log(`${p}  ${why}`);
  console.log(`[slim] ${r.packages - r.out} of ${r.packages} packages stay. node_modules: ${mb(r.before)} → ${mb(r.after)}${look ? ' (only looking: nothing was touched)' : ''}`);
}
