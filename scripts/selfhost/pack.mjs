#!/usr/bin/env node
/**
 * From a finished build, only what a server of one's own runs (Dockerfile, stage "selfhost"). The whole folder has the packages that build
 * the app too: 3.7 GB, and it was carried to every server. Next.js writes down which files each page needs; those go, and:
 *
 *   <out>/app      the app: its pages, the packages that they use, the migrations with the program that applies them, and our own orders
 *   <out>/static   what a browser downloads and never changes, compressed beforehand, for the door to give (selfhost/door/Caddyfile)
 *
 *   NEXT_OUTPUT_STANDALONE=true npx next build && node scripts/selfhost/pack.mjs <out>
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { filesOf, press } from './stamp.mjs';

if (!isMainThread) {
  for (const f of workerData) { const b = fs.readFileSync(f); for (const [end, make] of Object.entries(press)) { const s = make(b); if (s.length < b.length * 0.95) fs.writeFileSync(f + end, s); } }
  parentPort.postMessage('done');
} else await main();

async function main() {
  const out = path.resolve(process.argv[2] ?? ''), app = path.join(out, 'app'), root = process.cwd(), from = path.join(root, '.next/standalone');
  if (!process.argv[2] || !fs.existsSync(path.join(from, 'server.js'))) throw new Error('pack.mjs <folder>, after a build with NEXT_OUTPUT_STANDALONE=true');
  fs.rmSync(out, { recursive: true, force: true });
  const size = (d) => { let n = 0; for (const f of filesOf(d)) n += fs.statSync(f).size; return `${Math.round(n / 1e6)} MB`; };
  const copy = (a, b, keep = () => true) => fs.cpSync(a, b, { recursive: true, dereference: false, verbatimSymlinks: true, filter: (s) => keep(s) });

  copy(from, app);
  // next.config.js leaves out what Next.js carries inside itself, because on Windows it made the build slow. Its server needs it. What only
  // builds, and what only is for whoever writes the app, stays here.
  const builds = /\/next\/dist\/(?:compiled\/(?:babel-packages|webpack|terser|amphtml-validator|next-devtools|[\w-]*-experimental)|esm|docs)(?:\/|$)|\.(?:map|d\.ts|d\.mts)$|\/next-server\/[\w.-]*(?:\.dev|turbo|experimental)[\w.-]*$/;
  copy(path.join(root, 'node_modules/next'), path.join(app, 'node_modules/next'), (s) => !builds.test(s));
  // Programs of ours that no page asks for, and that the server runs: the migrations, the invitations and the members.
  const closed = new Set();
  const bring = (name, near = root) => {
    let at = null;
    for (let d = near; ; d = path.dirname(d)) { const p = path.join(d, 'node_modules', name); if (fs.existsSync(path.join(p, 'package.json'))) { at = p; break; } if (d === root || d === path.dirname(d)) break; }
    if (!at || closed.has(at)) return;
    closed.add(at);
    copy(at, path.join(app, path.relative(root, at)), (s) => !/\.(?:map|d\.ts|d\.mts)$/.test(s) && !/\/effect\/(?:src|dist\/dts|dist\/esm)(?:\/|$)/.test(s));
    const p = JSON.parse(fs.readFileSync(path.join(at, 'package.json'), 'utf8'));
    for (const d of Object.keys({ ...p.dependencies, ...p.optionalDependencies })) bring(d, at);
  };
  for (const p of ['prisma', 'pg', 'ioredis', ...['@next/env', '@swc/helpers', 'styled-jsx', 'react', 'react-dom']]) bring(p); // the second five, for the server of Next.js
  fs.mkdirSync(path.join(app, 'node_modules/.bin'), { recursive: true });
  fs.rmSync(path.join(app, 'node_modules/.bin/prisma'), { force: true });
  fs.symlinkSync('../prisma/build/index.js', path.join(app, 'node_modules/.bin/prisma'));
  copy(path.join(root, 'node_modules/.prisma'), path.join(app, 'node_modules/.prisma'));
  copy(path.join(root, 'prisma'), path.join(app, 'prisma'));
  for (const f of ['start.sh', 'LICENSE-MIT', 'LICENSE-APACHE', 'NOTICE']) copy(path.join(root, f), path.join(app, f));
  // Each program of ours with the files that it asks for, and the ones that those ask for.
  const ours = (f) => {
    const to = path.join(app, path.relative(root, f));
    if (ours.done.has(f)) return;
    ours.done.add(f); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(f, to);
    for (const [, near] of fs.readFileSync(f, 'utf8').matchAll(/(?:from |\()['"](\.{1,2}\/[^'"]+)['"]/g)) {
      const at = path.resolve(path.dirname(f), near), there = [at, `${at}.js`, `${at}.mjs`, `${at}.json`, path.join(at, 'index.js')].find((x) => fs.existsSync(x) && fs.statSync(x).isFile());
      if (there) ours(there);
    }
  };
  ours.done = new Set();
  for (const f of ['scripts/serve.js', 'scripts/railway-pre-deploy.js', ...['invite', 'members', 'probe', 'stamp', 'deltas'].map((x) => `scripts/selfhost/${x}.mjs`)]) ours(path.join(root, f));
  // The pictures of the landing and of the documentation: on a server of one's own those pages lead to /server (lib/site/self-host-routes.ts).
  copy(path.join(root, 'public'), path.join(app, 'public'));
  for (const d of ['system-shots', 'landing', 'media']) fs.rmSync(path.join(app, 'public', d), { recursive: true, force: true });
  // Both kinds of Linux come in the package of the pictures. This image is of one.
  for (const d of fs.existsSync(path.join(app, 'node_modules/@img')) ? fs.readdirSync(path.join(app, 'node_modules/@img')) : []) if (d.includes('musl')) fs.rmSync(path.join(app, 'node_modules/@img', d), { recursive: true });
  fs.rmSync(path.join(app, '.next/cache'), { recursive: true, force: true });

  const still = path.join(out, 'static'); copy(path.join(root, '.next/static'), path.join(still, '_next/static'));
  const text = [...filesOf(still)].filter((f) => /\.(?:js|css|json|svg|wasm|txt|map)$/.test(f) && fs.statSync(f).size > 512).sort((a, b) => fs.statSync(b).size - fs.statSync(a).size);
  const hands = Math.max(1, os.availableParallelism()), t = Date.now();
  await Promise.all(Array.from({ length: hands }, (_, i) => new Promise((ok, no) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: text.filter((_f, j) => j % hands === i) }); w.on('message', ok); w.on('error', no); w.on('exit', (c) => { if (c) no(new Error(`it stopped: ${c}`)); }); })));
  console.log(`app ${size(app)}, static ${size(still)}, compressed in ${Math.round((Date.now() - t) / 1000)} s`);
}
