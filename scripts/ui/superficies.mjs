#!/usr/bin/env node
/**
 * scripts/ui/superficies.mjs: which screens are there, and which does nobody look at? (31 Dec 2026, UI-01 of PROMPT_2_UNIFICADO.md)
 *
 *   node scripts/ui/superficies.mjs            the count, and each one that nothing opens
 *   node scripts/ui/superficies.mjs --write    writes scripts/ui/superficies.json after one of them got its scene
 *
 * A measure that goes through «every screen» goes through the ones of PAGES (brand-audit.mjs). This reads the code and says what is missing there:
 *   pages     each page.tsx of app/ whose address is not in PAGES
 *   surfaces  each component that draws a sheet, a dialog or a menu, and that no harness (components/chat/e2e) nor page of PAGES reaches
 *             through its imports. The whole chat (LedgerChatV2) cannot be drawn alone, so what only it reaches is seen by nobody
 *
 * What is missing today is in superficies.json, and that list only gets shorter: test/unit/design/surfaces-have-a-scene.test.ts fails for a new
 * screen without its scene. To be reached is not to be open: it says that a scene could show it, not that one does.
 */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..'); const LIST = join(ROOT, 'scripts/ui/superficies.json');
const WHOLE = 'components/terminal/LedgerChatV2.tsx';
const walk = (dir) => readdirSync(join(ROOT, dir)).flatMap((n) => { const p = posix.join(dir, n); return statSync(join(ROOT, p)).isDirectory() ? walk(p) : [p]; });
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const code = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

function resolve(from, what) {
  const base = what.startsWith('@/') ? what.slice(2) : what.startsWith('.') ? posix.normalize(posix.join(posix.dirname(from), what)) : null;
  if (!base) return null;
  for (const end of ['', '.tsx', '.ts', '/index.tsx', '/index.ts']) { const p = join(ROOT, base + end); if (existsSync(p) && statSync(p).isFile()) return base + end; }
  return null;
}
const imports = new Map();
const importsOf = (p) => {
  if (!imports.has(p)) imports.set(p, /\.tsx?$/.test(p) ? [...code(read(p)).replace(/import type[^;]+;/g, '').matchAll(/(?:from\s*|import\s*\(\s*|import\s+)['"]([^'"]+)['"]/g)].map((m) => resolve(p, m[1])).filter(Boolean) : []);
  return imports.get(p);
};
function reached(starts) {
  const seen = new Set(starts), queue = [...starts];
  while (queue.length) for (const n of importsOf(queue.pop())) if (n !== WHOLE && !seen.has(n)) { seen.add(n); queue.push(n); }
  return seen;
}

/** What opens over the rest: a sheet, a dialog, a menu. A piece of the design system is not a screen. */
const OPENS = /<LdSheet\b|role=["{']+(?:alert)?dialog|role=["{']+menu["}']|aria-modal/;
export function census() {
  const source = read('scripts/ui/brand-audit.mjs'), block = source.slice(source.indexOf('export const PAGES'), source.indexOf('};', source.indexOf('export const PAGES')));
  const urls = [...block.matchAll(/:\s*(['`])(.*?)\1/g)].map((m) => m[2].split('?')[0]).filter((u) => u.startsWith('/'));
  const pages = walk('app').filter((p) => p.endsWith('/page.tsx') || p === 'app/page.tsx');
  const address = (p) => '/' + p.split('/').slice(1, -1).filter((x) => !/^\(.*\)$/.test(x)).join('/');
  if (/\$\{H\}/.test(block)) urls.push('/chat'); // the harness: the chat's address, with a scene in it
  const opens = (a) => { const like = new RegExp(`^${a.replace(/\[\.{3}[^\]]+\]/g, '.+').replace(/\[[^\]]+\]/g, '[^/]+')}/?$`); return urls.some((u) => like.test(u)); };
  // A page that only sends somewhere else draws nothing.
  const draws = (p) => !/\b(?:permanentRedirect|redirect|router\.replace)\(/.test(code(read(p)));
  const lookedAt = pages.filter((p) => opens(address(p)));
  const seen = reached([...walk('components/chat/e2e').filter((p) => p.endsWith('.tsx')), ...lookedAt]);
  const surfaces = [...walk('components'), ...walk('app')].filter((p) => p.endsWith('.tsx') && !p.startsWith('components/chat/e2e/') && !p.startsWith('components/ledger-ds/') && OPENS.test(code(read(p))));
  return {
    pages: { all: pages.length, missing: pages.filter((p) => draws(p) && !opens(address(p))).map(address).sort() },
    surfaces: { all: surfaces.length, missing: surfaces.filter((p) => !seen.has(p)).sort() },
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const now = census();
  console.log(`${now.pages.all} pages, ${now.pages.missing.length} not looked at:\n  ${now.pages.missing.join('\n  ') || '-'}`);
  console.log(`${now.surfaces.all} components that open a sheet, a dialog or a menu, ${now.surfaces.missing.length} that no scene reaches:\n  ${now.surfaces.missing.join('\n  ') || '-'}`);
  if (process.argv.includes('--write')) writeFileSync(LIST, JSON.stringify({ note: 'Screens that no measure opens (scripts/ui/superficies.mjs). This list only gets shorter.', pages: now.pages.missing, surfaces: now.surfaces.missing }, null, 1) + '\n');
}
