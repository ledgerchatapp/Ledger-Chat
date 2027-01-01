/**
 * scripts/ui/dark-audit.mjs: is dark mode dark everywhere, and can it be read? (docs/design/DARK_MODE.md)
 *
 *   CHROMIUM=/path/to/chrome PLAYWRIGHT_CORE=/path/to/playwright-core/index.js \
 *     node scripts/ui/dark-audit.mjs http://localhost:3000 [out folder] [names, with commas] [dark|light] [phone|desk]
 *
 * Opens the pages of brand-audit.mjs as a person who chose the mode in Settings (the key of lib/theme/appearance.ts, nothing else), and
 * says for each one: the text under 4.5 to 1 against the ground painted under it (3 to 1 if large), and in dark mode every ground that
 * stayed light and is bigger than 200 by 60. A gradient counts with its worst stop. Text over a picture is judged by eye, on the screenshot.
 * What is light on purpose carries data-tone="fixed" and is counted apart. WAIT=<ms> gives each page longer, MAX the lines per page.
 */
import fs from 'node:fs';
import { PAGES, signedIn } from './brand-audit.mjs';

const [, , BASE = 'http://localhost:3000', OUT = '', ONLY = '', MODE = 'dark', SIZE = 'phone'] = process.argv;
const pw = (await import(process.env.PLAYWRIGHT_CORE || 'playwright-core')).default;
const phone = SIZE === 'phone', names = ONLY ? ONLY.split(',') : Object.keys(PAGES);
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const b = await pw.chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const c = await b.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 900 }, isMobile: phone, hasTouch: phone, reducedMotion: 'reduce', locale: 'en-US' });
await signedIn(c, BASE);
await c.addInitScript((m) => { try { localStorage.setItem('ledger_appearance', m); } catch { /* a page without storage */ } }, MODE);
/** The screen is there: two looks in a row with the same words. A minute at most. */
const settled = async (q) => { let was = ''; for (let i = 0; i < 40; i++) { const now = await q.evaluate(() => String(document.body.innerText.length)).catch(() => String(i)); if (now === was && Number(now) > 20) return; was = now; await q.waitForTimeout(1500); } };
let p = await c.newPage(), pages = 0, texts = 0, low = 0, bright = 0, wrong = 0;
for (const name of names) {
  p.setDefaultTimeout(Number(process.env.OPEN) || 280_000);
  try { await p.goto(BASE + PAGES[name], { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(Number(process.env.WAIT) || 1500); await settled(p); }
  catch (e) { console.log(`?? ${name} ${String(e).split('\n')[0]}`); wrong++; await p.close().catch(() => {}); p = await c.newPage(); continue; }
  const r = await p.evaluate((dark) => {
    const L = (v) => { const [x, y, z] = v.map((n) => ((n /= 255) <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4)); return 0.2126 * x + 0.7152 * y + 0.0722 * z; };
    const nums = (s) => (s.match(/[\d.]+/g) || []).map(Number), bad = new Map(), add = (k) => bad.set(k, (bad.get(k) || 0) + 1);
    const who = (el) => `${el.tagName.toLowerCase()}.${String(el.getAttribute('class') || '').slice(0, 80)}`;
    let n = 0;
    for (const el of document.querySelectorAll('body, body *')) {
      if (el.closest('defs, img, canvas, video, iframe, picture, [role="img"], [data-brand-free], [data-testid="gift-card"], nextjs-portal')) continue;
      const q = el.getBoundingClientRect(); if (q.width < 3 || q.height < 3) continue;
      const s = getComputedStyle(el); if (s.visibility === 'hidden' || Number(s.opacity) === 0) continue;
      const m0 = [nums(s.backgroundColor), ...(/url\(/.test(s.backgroundImage) ? [] : [...s.backgroundImage.matchAll(/rgba?\([^)]+\)/g)].map((m) => nums(m[0])))].find((m) => m.length >= 3 && (m[3] ?? 1) > 0.5 && L(m.slice(0, 3)) > 0.6);
      // Lime is lime in both modes, and pure white is only under a code that has to be scanned (docs/design/BRAND.md).
      if (dark && m0 && !(m0[0] === 200 && m0[1] === 250) && m0[2] !== 255 && q.width > 200 && q.height > 60 && !el.closest('[data-tone="fixed"]')) add(`LIGHT ${who(el)} rgba(${m0}) ${Math.round(q.width)}x${Math.round(q.height)}`);
      if (![...el.childNodes].some((x) => x.nodeType === 3 && x.textContent.trim()) || el.closest('[disabled],[aria-disabled="true"]')) continue;
      n++;
      // The grounds under the text: a colour, or every stop of a gradient. A picture on the way means it is judged by eye.
      const lay = []; let solid = false, seen = true;
      for (let a = el; a && !solid; a = a.parentElement) {
        // The open tab of a tab bar gives its ground to the drop that moves under it (components/ui/GlassTabs.tsx).
        const lens = a.matches('.lg-tabs[data-lg-ready] > :is([aria-selected="true"], [aria-pressed="true"], [aria-current="page"])') && a.parentElement.querySelector(':scope > .lg-tabs__lens');
        const w = getComputedStyle(lens || a), stops = /^0(%|px)/.test(w.backgroundSize) ? [] : [...w.backgroundImage.matchAll(/rgba?\([^)]+\)/g)].map((m) => nums(m[0]));
        if (/url\(/.test(w.backgroundImage)) { seen = false; break; }
        if (stops.length) { lay.push(stops.map((m) => [m[0], m[1], m[2], m[3] ?? 1])); solid = stops.every((m) => (m[3] ?? 1) > 0.97); }
        const m = nums(w.backgroundColor), al = m[3] ?? 1; if (!solid && m.length >= 3 && al > 0) { lay.push([[m[0], m[1], m[2], al]]); solid = al === 1; }
      }
      if (!seen) continue;
      let grounds = [dark ? [20, 25, 0] : [255, 249, 242]];
      for (const layer of lay.reverse()) grounds = grounds.flatMap((g) => layer.map((m) => g.map((x, i) => x * (1 - m[3]) + m[i] * m[3]))).slice(0, 64);
      const t = nums(s.color), ta = t[3] ?? 1, large = parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.6 && Number(s.fontWeight) >= 700);
      const worst = grounds.map((g) => { const ink = g.map((x, i) => x * (1 - ta) + t[i] * ta), [hi, lo] = [L(ink), L(g)].sort((x, y) => y - x); return [(hi + 0.05) / (lo + 0.05), g]; }).sort((x, y) => x[0] - y[0])[0];
      if (worst[0] < (large ? 3 : 4.5)) add(`${worst[0].toFixed(1)} ${s.color} on ${worst[1].map(Math.round)} ${who(el)} «${el.textContent.trim().slice(0, 24)}»`);
    }
    return { n, mode: document.documentElement.getAttribute('data-theme'), bad: [...bad] };
  }, MODE === 'dark').catch((e) => ({ n: 0, mode: String(e).split('\n')[0], bad: [] }));
  if (OUT) await p.screenshot({ path: `${OUT}/${name}-${MODE}-${SIZE}.png` }).catch(() => {});
  const lights = r.bad.filter(([k]) => k.startsWith('LIGHT'));
  pages++; texts += r.n; low += r.bad.length - lights.length; bright += lights.length; if (r.mode !== MODE) wrong++;
  console.log(`${r.bad.length || r.mode !== MODE ? '--' : 'ok'} ${name} texts ${r.n} low ${r.bad.length - lights.length} light ${lights.length}${r.mode === MODE ? '' : ` MODE ${r.mode}`}`);
  for (const [k, v] of r.bad.slice(0, Number(process.env.MAX) || 8)) console.log(`     ${v}× ${k}`);
}
await b.close();
console.log(`\n${pages} pages, ${MODE}, ${SIZE}: ${texts} texts, ${low} kinds under the contrast, ${bright} light grounds, ${wrong} that did not open or not in this mode.`);
process.exit(low + bright + wrong ? 1 : 0);
