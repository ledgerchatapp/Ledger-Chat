// scripts/ui/direct-page.mjs: the screen of /direct on its own, without the rest of the site, to try it in a browser of a machine
// where the whole site cannot be built (a Mac of GitHub, for WebKit). The components are the real ones; the texts are the Spanish ones.
//   node scripts/ui/direct-page.mjs [port]
import { build } from 'esbuild';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..'), port = Number(process.argv[2] || 3200);
const json = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'lib/i18n/messages', f), 'utf8'));
const words = Object.assign({}, json('es.json'), ...fs.readdirSync(path.join(ROOT, 'lib/i18n/messages/es.d')).map((f) => json(`es.d/${f}`)));
const STUBS = {
  'next/navigation': 'export const useRouter = () => ({ push(u) { location.hash = u; } });',
  '@/lib/i18n/client': `const W = ${JSON.stringify(words)}; const t = (s, v) => { let o = W[s] ?? s; for (const k in v ?? {}) o = o.replaceAll('{' + k + '}', v[k]); return o; }; export const useT = () => t;`,
};
const { outputFiles } = await build({
  stdin: { contents: "import { createRoot } from 'react-dom/client'; import { DirectScreen } from '@/components/direct/DirectScreen'; createRoot(document.getElementById('root')).render(<DirectScreen />);", resolveDir: ROOT, loader: 'tsx' },
  bundle: true, write: false, format: 'iife', jsx: 'automatic', minify: true, define: { 'process.env.NODE_ENV': '"development"', 'process.env.NEXT_PUBLIC_BUILD_EPOCH': '"1"' },
  plugins: [{ name: 'apart', setup(b) {
    b.onResolve({ filter: /.*/ }, (a) => (STUBS[a.path] ? { path: a.path, namespace: 'stub' } : undefined));
    b.onLoad({ filter: /.*/, namespace: 'stub' }, (a) => ({ contents: STUBS[a.path] }));
    b.onResolve({ filter: /^@\// }, (a) => b.resolve(`./${a.path.slice(2)}`, { resolveDir: ROOT, kind: a.kind }));
  } }],
});
const css = fs.readFileSync(path.join(ROOT, 'app/ledger-ds.css'), 'utf8'), js = outputFiles[0].text.replaceAll('</script', '<\\/script');
const page = `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,#root{height:100%;margin:0;font-family:system-ui}p,h1,h2{margin:0}${css}</style><body><div id="root"></div><script>${js}</script>`;
http.createServer((_q, s) => { s.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); s.end(page); }).listen(port, () => console.log(`http://localhost:${port}/direct`));
