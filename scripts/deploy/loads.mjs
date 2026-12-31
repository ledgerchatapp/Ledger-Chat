#!/usr/bin/env node
/**
 * Does the code of every page and of every route load? (1 Jan 2027)
 *
 *   node scripts/deploy/loads.mjs [folder of the app]
 *
 * Next.js loads them all when it starts and says nothing of the ones that fail: whoever opens the page finds out. After scripts/deploy/slim.mjs
 * a package that is missing has to stop the build (Dockerfile, "built-slim"), and not a person. Nothing is asked of a database nor of the network.
 *
 * And the packages that a page asks Node for only when somebody uses it (`require("pg")` inside a function): each one, in a process of its own.
 * The ones that come with `import()` are looked at by scripts/ops/starts.mjs.
 */
import { spawnSync } from 'node:child_process';
import { builtinModules, createRequire } from 'node:module';
import { AsyncLocalStorage } from 'node:async_hooks';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.argv[2] ?? '.');
process.chdir(root);
const require = createRequire(path.join(root, 'package.json'));
// As when Next.js reads each page during the build: a secret that is not here is not a fault of the page.
process.env.NODE_ENV = 'production'; process.env.NEXT_PHASE = 'phase-production-build'; process.env.DATABASE_URL ??= 'postgresql://nobody:nobody@127.0.0.1:1/none';
globalThis.AsyncLocalStorage ??= AsyncLocalStorage;
process.on('unhandledRejection', () => {}); // what a page does by itself once it is loaded, with no database
require('next/dist/server/node-environment.js');
require('next/dist/server/require-hook.js');

const say = console.log;
for (const k of ['log', 'info', 'warn', 'error', 'debug']) console[k] = () => {};
const pages = Object.entries(JSON.parse(readFileSync('.next/server/app-paths-manifest.json', 'utf8')));
const bad = [];
for (const [name, file] of pages) {
  try { const page = await require(path.join(root, '.next/server', file)); await page.routeModule?.userland; }
  catch (e) { bad.push(`${name}: ${String(e?.message ?? e).split('\n')[0]}`); }
}
const loaded = pages.length - bad.length;

/** Next.js has a copy of its own, and asks for this one first in case the app brings another. */
const MAY_BE_MISSING = ['@opentelemetry/api'];
const files = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(d, e.name)) : e.name.endsWith('.js') ? [path.join(d, e.name)] : []));
const asked = new Set();
for (const f of files('.next/server')) for (const [, name] of readFileSync(f, 'utf8').matchAll(/module\.exports\s*=\s*require\("([^"]+)"\)/g)) {
  if (!name.startsWith('node:') && !builtinModules.includes(name) && !MAY_BE_MISSING.includes(name)) asked.add(name);
}
let packages = 0;
for (const name of [...asked].sort()) {
  // What Next.js puts in place before its own pieces are asked for.
  const code = `globalThis.AsyncLocalStorage ??= require('node:async_hooks').AsyncLocalStorage; require(${JSON.stringify(name)}); process.stdout.write('LOADED', () => process.exit(0));`;
  const r = spawnSync(process.execPath, ['-e', code], { encoding: 'utf8', timeout: 90_000 });
  if (r.stdout?.includes('LOADED')) packages++; else bad.push(`${name}: ${/Error: [^\n]+/.exec(r.stderr ?? '')?.[0] ?? 'does not load'}`);
}
for (const b of bad) say(`FAIL ${b}`);
say(`[loads] ${loaded} of ${pages.length} pages and routes load, and ${packages} of the ${asked.size} packages that they ask Node for`);
process.exit(bad.length || pages.length < 100 || asked.size < 5 ? 1 : 0);
