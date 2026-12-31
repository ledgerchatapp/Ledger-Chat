#!/usr/bin/env node
/**
 * scripts/cleanup/reach.mjs: which files of the app does nothing reach? (31 Dec 2026)
 *
 * It starts where the app starts (pages, routes, the middleware, the configuration, the programs that production runs) and follows every
 * import, dynamic ones and workers included. What is left over is dead, or switched off on purpose: scripts/cleanup/reach-allow.json has
 * the second kind, each with its reason. No packages and no network.
 *
 *   node scripts/cleanup/reach.mjs           print what is left over, and who else mentions it
 *   node scripts/cleanup/reach.mjs --check   exit 1 if a file is left over with no reason, or a reason covers nothing now
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const APP = /^(app|components|lib|hooks|context|config)\//;
const CODE = /\.(tsx?|jsx?|mjs|cjs|css)$/;
/** The files that Next.js opens by their name. */
const NEXT = /^app\/(.*\/)?(page|layout|route|loading|error|not-found|template|default|global-error|sitemap|robots|manifest|opengraph-image|twitter-image|icon|apple-icon)\.(tsx?|jsx?)$/;
const STARTS = ['middleware.ts', 'instrumentation.ts', 'next.config.js', 'tailwind.config.ts', 'postcss.config.js',
  // What the container runs: start.sh, railway.purge.toml.
  'scripts/serve.js', 'scripts/railway-pre-deploy.js', 'scripts/alpha/purge.mjs'];
const IMPORT = /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire(?:\.resolve)?\s*\(\s*|new\s+URL\s*\(\s*|@import\s+(?:url\()?\s*)(?:\/\*[^*]*\*\/\s*)*['"`]([^'"`\n]+)['"`]/g;

export function leftOver(root = process.cwd()) {
  const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 })
    .split('\n').filter((f) => f && existsSync(path.join(root, f)));
  const all = new Set(files);
  const text = new Map(files.filter((f) => CODE.test(f)).map((f) => [f, readFileSync(path.join(root, f), 'utf8')]));
  const ends = ['', '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.json', '.css', '/index.ts', '/index.tsx', '/index.js'];
  const find = (from, asked) => {
    const s = asked.split('?')[0];
    const base = s.startsWith('@/') ? s.slice(2) : s.startsWith('.') ? path.posix.normalize(path.posix.join(path.posix.dirname(from), s)) : null;
    if (!base) return null;
    // «./x.js» in a TypeScript file is x.ts.
    const names = [...ends.map((e) => base + e), ...['.ts', '.tsx'].map((e) => base.replace(/\.(js|jsx|mjs)$/, '') + e)];
    return names.find((n) => all.has(n)) ?? null;
  };
  const reach = (starts) => {
    const seen = new Set(starts), next = [...starts];
    while (next.length) {
      const f = next.pop();
      for (const [, asked] of (text.get(f) ?? '').matchAll(IMPORT)) { const to = find(f, asked); if (to && !seen.has(to)) { seen.add(to); next.push(to); } }
    }
    return seen;
  };
  const app = [...text.keys()].filter((f) => APP.test(f) && !f.endsWith('.d.ts'));
  const live = reach([...text.keys()].filter((f) => NEXT.test(f) || STARTS.includes(f)));
  const tests = reach([...text.keys()].filter((f) => /^tests?\//.test(f)));
  const tools = reach([...text.keys()].filter((f) => f.startsWith('scripts/')));
  return { total: app.length, left: app.filter((f) => !live.has(f)).sort().map((file) => ({ file, lines: text.get(file).split('\n').length, by: [tests.has(file) && 'tests', tools.has(file) && 'scripts'].filter(Boolean) })) };
}

export function judge(left, allow) {
  const names = new Set(left.map((x) => x.file));
  return { unexplained: left.filter((x) => !allow[x.file]), stale: Object.keys(allow).filter((f) => !names.has(f)) };
}

const main = process.argv[1] && path.basename(process.argv[1]) === 'reach.mjs';
if (main) {
  const { total, left } = leftOver();
  const allow = JSON.parse(readFileSync(new URL('./reach-allow.json', import.meta.url), 'utf8'));
  const { unexplained, stale } = judge(left, allow);
  if (!process.argv.includes('--check')) for (const x of left) console.log(`${String(x.lines).padStart(5)}  ${x.file}  [${x.by.join(', ') || 'nobody'}]  ${allow[x.file] ?? 'NO REASON'}`);
  for (const x of unexplained) console.error(`Nothing in the app reaches ${x.file}: delete it, connect it, or say why in scripts/cleanup/reach-allow.json`);
  for (const f of stale) console.error(`scripts/cleanup/reach-allow.json explains ${f}, which is reached now or is gone: take it out`);
  console.log(`${total - left.length} of ${total} files of the app are reached; ${left.length - unexplained.length} are left on purpose; ${unexplained.length} without a reason.`);
  if (unexplained.length || stale.length) process.exitCode = 1;
}
