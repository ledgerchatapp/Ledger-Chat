// scripts/calls/change-engines.mjs: do the voice packets and the path of a running call change in this browser? (26 Dec 2026)
//   npm install --no-save playwright; npx playwright install chromium webkit firefox
//   BROWSER=webkit node scripts/calls/change-engines.mjs
//
// The app's own code (lib/calls/packets.ts, lib/calls/repath.ts) between two connections of one page, with sound and
// picture running. Not covered: a phone, a network that is really lost (scripts/ui/calls-two-person.mjs has that, in Chrome).
import http from 'node:http';
import path from 'node:path';
import { build } from 'esbuild';
import * as pw from 'playwright';

const engine = process.env.BROWSER || 'chromium'; const root = path.resolve(import.meta.dirname, '../..');
const page1 = (await build({ entryPoints: [path.join(root, 'scripts/calls/change-page.ts')], bundle: true, write: false, format: 'iife', target: 'es2022', alias: { '@': root }, define: { 'process.env': '{}' }, logLevel: 'error' })).outputFiles[0].text;
const files = { '/page.js': page1, '/': '<!doctype html><meta charset=utf-8><body><script src="/page.js"></script>' };
const server = http.createServer((q, r) => { const f = files[q.url]; r.writeHead(f ? 200 : 404, { 'content-type': q.url === '/' ? 'text/html' : 'text/javascript' }); r.end(f ?? ''); });
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const browser = await pw[engine].launch({ executablePath: process.env.BROWSER_PATH || undefined, ...(engine === 'chromium' ? { args: ['--autoplay-policy=no-user-gesture-required'] } : {}), ...(engine === 'firefox' ? { firefoxUserPrefs: { 'media.autoplay.default': 0, 'media.peerconnection.ice.loopback': true, 'media.peerconnection.ice.obfuscate_host_addresses': false } } : {}) });
const page = await browser.newPage(); page.on('pageerror', (e) => console.log('page error:', String(e).slice(0, 200))); page.on('console', (m) => { if (/\[Call\]/.test(m.text())) console.log('  ', m.text().slice(0, 200)); });
await page.goto(`http://localhost:${server.address().port}/`); await page.mouse.click(5, 5);
let bad = 0; const say = (ok, words) => { if (!ok) bad += 1; console.log(`${ok ? 'ok  ' : 'FAIL'} ${engine} ${browser.version()}: ${words}`); };
const near = (n, want) => Math.abs(n - want) <= Math.max(3, want * 0.15);
const flows = (f) => f.aGets > 25 && f.bGets > 25 && f.aSees > 15 && f.bSees > 15;

const p = await page.evaluate(() => window.bench.packets().catch((e) => ({ error: String(e) })));
if (p.error) say(false, `packets: ${p.error}`);
else {
  const want = { a: 50, b: 50 };
  for (const s of p.steps) {
    const [who, ms] = s.step.split(' '); if (ms && s.ok) want[who] = 1000 / ms;
    // A browser that keeps its own length is not a failure: the voice goes on as it was, with the bitrate of before.
    const took = near(s.aSends, want.a) && near(s.bSends, want.b);
    say(flows(s) && (took || !s.ok), `packets, ${s.step}: ${s.ok === false ? 'NOT TAKEN, ' : ''}${s.aSends} and ${s.bSends} a second; ${s.aGets} and ${s.bGets} arrive, ${s.aSees} and ${s.bSees} pictures; ${s.madeMs.join(' and ')} ms of voice made up`);
  }
  say(p.tracks === 0 && /connected\/connected stable\/stable/.test(p.states) && !p.troubles.length, `packets, at the end: ${p.states}, ${p.tracks} new tracks, ${p.troubles[0] ?? 'no trouble'}`);
}
for (const who of ['a', 'b', 'both', 'both, b takes it back', 'old', 'old, asked by b', 'mixed']) {
  const r = await page.evaluate((w) => window.bench.path(w).catch((e) => ({ error: String(e) })), who);
  if (r.error) { say(false, `path, ${who}: ${r.error}`); continue; }
  const moved = r.changed.every(Boolean);
  say(flows(r.flow) && /connected\/connected stable\/stable/.test(r.states) && !r.troubles.length && r.tracks === 0 && (who.startsWith('old') ? !r.ok[0] : moved && r.ok.some(Boolean)),
    `path, asked by ${{ a: 'who called', b: 'who answered', both: 'both at once', 'both, b takes it back': 'both at once, and who answered takes it back', old: 'who called, of an older app', 'old, asked by b': 'who answered, of an older app', mixed: 'both, with the packets changing' }[who]}: ${r.ok.join(', ')} in ${r.tookMs} ms, new on both sides: ${moved}; ${r.flow.aGets} and ${r.flow.bGets} packets of voice, ${r.flow.aSees} and ${r.flow.bSees} pictures; ${r.states}; ${r.troubles[0] ?? 'no trouble'}`);
}
const k = await page.evaluate(() => window.bench.camera().catch((e) => ({ error: String(e) })));
if (k.error) say(false, `a camera nobody agreed on: ${k.error}`);
else for (const s of k.steps) say(s.aGets > 25 && s.bGets > 25, `a camera nobody agreed on, ${s.step}: ${s.ok ?? ''} ${s.aGets} and ${s.bGets} arrive; ${s.madeMs.join(' and ')} ms made up; ${k.states} ${k.troubles[0] ?? ''}`);
await browser.close(); server.close(); process.exit(bad ? 1 : 0);
