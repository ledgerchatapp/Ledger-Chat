#!/usr/bin/env node
/**
 * scripts/ops/starts.mjs: does what has just been built start, and is everything there that it loads by itself? (31 Dec 2026)
 *
 *   node scripts/ops/starts.mjs            after `next build`, in the folder of the app. Run by ci.yml
 *   node scripts/ops/starts.mjs --only-packages [folder of the build]
 *
 * A pull request that touched nothing of ZKPassport broke its verifier in production, and every check was green: they built the app and
 * nobody started it (next.config.js says what happened). Two questions:
 *
 *   packages  the server leaves some packages to Node (`module.exports = import("…")` in .next/server) and Next runs all of them when it
 *             starts, without a word if one fails. Each one is loaded here in a clean process
 *   verifier  the app is started, with no database and no keys, and asked until its verifier says that it is ready
 */
import { spawn, spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';

const args = process.argv.slice(2), onlyPackages = args.includes('--only-packages');
const build = args.find((a) => !a.startsWith('--')) ?? '.next';
let failed = 0; const say = (ok, name, detail = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? `: ${detail}` : ''}`); };

const files = (dir) => readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? files(p) : p.endsWith('.js') ? [p] : []; });
const found = new Map();
for (const f of files(join(build, 'server'))) for (const m of readFileSync(f, 'utf8').matchAll(/module\.exports = (import|require)\("([^"]+)"\)/g)) if (m[1] === 'import') found.set(m[2], f);
for (const [name, where] of [...found].sort()) {
  // The answer is said before leaving: some packages keep a process alive, others end it badly after having loaded.
  const code = `import(${JSON.stringify(name)}).then(() => { process.stdout.write('LOADED', () => process.exit(0)); }, (e) => { process.stdout.write(String(e?.code ?? '') + ' ' + String(e?.message ?? e).split('\\n')[0], () => process.exit(1)); });`;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8', timeout: 90_000 });
  say(r.stdout.includes('LOADED'), `Node loads ${name}`, r.stdout.includes('LOADED') ? '' : `${r.stdout.trim().slice(0, 200) || 'no answer'} (in ${where})`);
}
if (!found.size) console.log('     no package is left to a native import()');

if (!onlyPackages) {
  const port = await new Promise((ok, no) => { const s = createServer(); s.on('error', no); s.listen(0, '127.0.0.1', () => { const { port: p } = s.address(); s.close(() => ok(p)); }); });
  const app = spawn(process.execPath, [join('node_modules', 'next', 'dist', 'bin', 'next'), 'start', '-p', String(port), '-H', '127.0.0.1'], { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, NODE_ENV: 'production', OPS_JOBS: 'off' } });
  let log = ''; for (const s of [app.stdout, app.stderr]) s.on('data', (d) => { log = (log + d).slice(-20_000); });
  const until = Date.now() + 150_000; let state = null;
  while (Date.now() < until && app.exitCode === null) {
    await new Promise((r) => setTimeout(r, 3_000));
    try {
      const j = await (await fetch(`http://127.0.0.1:${port}/api/status/summary`, { signal: AbortSignal.timeout(20_000) })).json();
      state = j.components?.find((c) => c.id === 'zkpassport')?.state ?? 'not in the status';
      if (state !== 'info') break;
    } catch { /* still starting */ }
  }
  say(state === 'operational', 'the app starts and its ZKPassport verifier loads', state === 'operational' ? '' : state ?? 'it did not answer');
  if (state !== 'operational') console.log(log.split('\n').slice(-25).join('\n'));
  app.kill('SIGKILL');
}
process.exit(failed ? 1 : 0);
