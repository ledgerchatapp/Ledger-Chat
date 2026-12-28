#!/usr/bin/env node
/**
 * The public pages outside Next.js (28 Dec 2026): the same server components, drawn by React's own server renderer into one HTML
 * file per language, with the real styles, fonts and pictures. A small machine cannot run `next dev` with the whole app; this
 * takes seconds. The islands of the page run too: the scroll and the fold of the iPhone Duo.
 *
 *   node scripts/design/preview/site.mjs [out-dir] [home|everything|how] [en,es,de,ru,zh]
 *   npx serve … or any static server with out-dir as its root (public/ is linked inside it)
 *
 * It is for looking. What the page weighs and how fast it opens is measured on a build (.github/workflows/landing-webkit.yml).
 */
import { build } from 'esbuild';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../../..');
const out = resolve(process.argv[2] || '/tmp/ld-site');
const page = process.argv[3] || 'home';
const langs = (process.argv[4] || 'en').split(',');
const PAGES = {
  home: ['components/landing/site/HomeLanding', 'HomeLanding'],
  everything: ['components/landing/site/Everything', 'Everything'],
  how: ['components/landing/site/SiteLanding', 'SiteLanding'],
};
mkdirSync(out, { recursive: true });
for (const d of readdirSync(join(ROOT, 'public'))) if (!existsSync(join(out, d))) symlinkSync(join(ROOT, 'public', d), join(out, d));
if (!existsSync(join(out, 'fonts-app'))) symlinkSync(join(ROOT, 'app/fonts'), join(out, 'fonts-app'));

const find = (p) => { for (const e of ['', '.tsx', '.ts', '.js', '/index.tsx', '/index.ts']) if (existsSync(p + e) && (e || /\.[a-z]+$/.test(p))) return p + e; return p; };
/** What the server gives the pages: the dictionary of the language that is being drawn. */
const I18N = `import { readFileSync, readdirSync, existsSync } from 'node:fs'; import { translateWith } from '@/lib/i18n/runtime';
const read = (l) => { if (l === 'en') return null; const d = 'lib/i18n/messages/'; const all = JSON.parse(readFileSync(d + l + '.json', 'utf8')); if (existsSync(d + l + '.d')) for (const f of readdirSync(d + l + '.d')) if (f.endsWith('.json')) Object.assign(all, JSON.parse(readFileSync(d + l + '.d/' + f, 'utf8'))); return all; };
const cache = {}; export const getServerLocale = async () => globalThis.__lang; export const getMessages = async () => (cache[globalThis.__lang] ??= read(globalThis.__lang)) ?? {};
export const getT = async () => { const m = await getMessages(); return (v, vars) => translateWith(m, v, vars); };`;
const plugin = {
  name: 'site-preview',
  setup(b) {
    b.onResolve({ filter: /^\// }, (a) => (a.kind === 'url-token' ? { path: a.path, external: true } : undefined));
    b.onResolve({ filter: /^@\/lib\/i18n\/server$/ }, () => ({ path: 'i18n-server', namespace: 'stub' }));
    b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: I18N, loader: 'js', resolveDir: ROOT }));
    b.onResolve({ filter: /^next\/link$/ }, () => ({ path: join(HERE, 'stubs/link.tsx') }));
    b.onResolve({ filter: /^next\/image$/ }, () => ({ path: join(HERE, 'stubs/image.tsx') }));
    b.onResolve({ filter: /^next\/navigation$/ }, () => ({ path: join(HERE, 'stubs/navigation.ts') }));
    b.onResolve({ filter: /^@\// }, (a) => ({ path: find(join(ROOT, a.path.slice(2))) }));
  },
};
const common = { bundle: true, jsx: 'automatic', target: 'es2022', loader: { '.module.css': 'local-css', '.json': 'json', '.woff2': 'empty' }, plugins: [plugin], logLevel: 'error', absWorkingDir: ROOT };
const [file, name] = PAGES[page];
const tmp = join(ROOT, `node_modules/.cache-site-preview-${process.pid}`);
mkdirSync(tmp, { recursive: true });
try {
  await build({ ...common, platform: 'node', format: 'esm', outfile: join(tmp, 'page.mjs'), banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
    stdin: { contents: `import React from 'react'; import { renderToPipeableStream } from 'react-dom/server'; import { Writable } from 'node:stream'; import { I18nProvider } from '@/lib/i18n/client'; import { getMessages, getT } from '@/lib/i18n/server'; import { DUO } from '@/lib/landing/chapters'; import { translateDeep } from '@/lib/i18n/deep'; import { ${name} as Page } from '@/${file}';
      export async function draw(lang) { globalThis.__lang = lang; const messages = await getMessages(); let html = ''; await new Promise((ok, no) => { const s = renderToPipeableStream(<I18nProvider locale={lang} messages={messages}><Page /></I18nProvider>, { onAllReady() { s.pipe(new Writable({ write(c, _e, n) { html += c; n(); }, final(n) { n(); ok(); } })); }, onError: no }); }); const t = await getT(); return html + '<script type="application/json" id="duo-copy">' + JSON.stringify(translateDeep({ ...DUO }, (x) => t(x))).replace(/</g, '\\u003c') + '</script>'; }`, loader: 'tsx', resolveDir: ROOT } });
  await build({ ...common, format: 'iife', outfile: join(out, 'islands.js'), define: { 'process.env.NODE_ENV': '"production"', 'process.env': '{}', global: 'globalThis' },
    stdin: { contents: `import React from 'react'; import { createRoot } from 'react-dom/client'; import { ScrollMotion } from '@/components/landing/site/ScrollMotion'; import { DuoFold } from '@/components/landing/site/DuoFold'; 
      const d = document.createElement('div'); document.body.append(d);
      const duo = document.getElementById('iphone-duo'); const copy = JSON.parse(document.getElementById('duo-copy').textContent);
      if (duo) { const w = document.createElement('div'); duo.replaceWith(w); createRoot(w).render(<DuoFold copy={copy} />); }
      createRoot(d).render(<ScrollMotion />);`, loader: 'tsx', resolveDir: ROOT } });
  const tw = join(out, 'tw.css');
  if (!existsSync(tw)) execSync(`npx tailwindcss -i app/globals.css -o ${tw}`, { cwd: ROOT, stdio: 'ignore' });
  const layout = [...readFileSync(join(ROOT, 'app/layout.tsx'), 'utf8').matchAll(/^import '\.\/([\w-]+\.css)'/gm)].map((m) => m[1]).filter((f) => f !== 'globals.css');
  const inline = (f) => readFileSync(f, 'utf8').replace(/@import ['"](?:\.\/)?([\w./-]+\.css)['"][^;]*;/g, (_, p) => (existsSync(join(dirname(f), p)) ? inline(join(dirname(f), p)) : ''));
  writeFileSync(join(out, 'layout.css'), layout.map((f) => inline(join(ROOT, 'app', f))).join('\n'));
  writeFileSync(join(out, `${page}.css`), readFileSync(join(tmp, 'page.css')));
  const face = (n, f, w, r) => `@font-face{font-family:${n};src:url(fonts-app/${f}.woff2);font-weight:${w};font-display:swap;${r ? `unicode-range:${r}` : ''}}`;
  const cyr = 'U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116';
  const fonts = [face('G', 'geist-latin', '100 900'), face('G', 'geist-cyrillic', '100 900', cyr), face('M', 'martel-latin', '400'), face('GM', 'geist-mono-latin', '100 900'), face('GM', 'geist-mono-cyrillic', '100 900', cyr)].join('');
  const { draw } = await import(pathToFileURL(join(tmp, 'page.mjs')).href);
  for (const lang of langs) {
    const body = await draw(lang);
    writeFileSync(join(out, `${page}-${lang}.html`), `<!doctype html><html lang="${lang === 'zh' ? 'zh-Hans' : lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>${page} ${lang}</title>
<link rel="stylesheet" href="tw.css"><link rel="stylesheet" href="layout.css"><link rel="stylesheet" href="${page}.css"><style>${fonts}:root{--geist:G;--geist-ext:G;--geist-cyr:G;--martel:M;--martel-ext:M;--geist-mono:GM;--geist-mono-ext:GM;--geist-mono-cyr:GM}html,body{margin:0}</style></head><body>${body}<script src="islands.js"></script></body></html>`);
    console.log(join(out, `${page}-${lang}.html`));
  }
} finally { rmSync(tmp, { recursive: true, force: true }); }
