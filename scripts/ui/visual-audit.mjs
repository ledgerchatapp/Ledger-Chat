/**
 * scripts/ui/visual-audit.mjs: does every screen look finished? (30 Dec 2026, docs/plan/PROMPT_LOGO_Y_VISIBILIDAD_2026-12-30.md)
 *
 *   CHROMIUM=/path/to/chrome PLAYWRIGHT_CORE=/path/to/playwright-core/index.js \
 *     node scripts/ui/visual-audit.mjs http://localhost:3000 [out folder] [names, with commas]
 *
 * The sign-in code had a white square whose corners came out of its rounded frame, with the logo of the former name in the middle,
 * and no test looked at either. This opens every screen of brand-audit.mjs on a phone and on a computer and fails for:
 *
 *   corner   a child with square corners that comes out of a rounded frame: at a distance d from a frame of radius r, if d < 0.293 r
 *            and a square shadow around a round card
 *   edge     round corners against the four edges of the window
 *   arrow    a drop-down without its arrow, which looks like a label
 *   image    a picture that did not load, or a file that is not the picture its name says
 *   share    the picture of a shared link, an icon or the manifest that is not there
 *   retired  a file of the former brand, asked for from anywhere (lib/brand/retired.json)
 *   cut      a text cut by its own box with nothing to say so
 *   overlap  a text written over another
 *
 * Needs a build with NEXT_PUBLIC_E2E_HARNESS=1 for the screens of the harness. LANGS=en,es,de goes through them again in each
 * language. SESSION=<JWT_SECRET of the server> opens them signed in. WAIT=<ms> gives each page longer. It says what to look at: a person decides, with the picture in front.
 *   node scripts/ui/visual-audit.mjs --self     proves that each measure sees its fault, and only its fault
 */
import fs from 'node:fs';
import { PAGES, signedIn } from './brand-audit.mjs';
const RETIRED = JSON.parse(fs.readFileSync(new URL('../../lib/brand/retired.json', import.meta.url), 'utf8')).files;

const [, , BASE = 'http://localhost:3000', OUT = '', ONLY = ''] = process.argv;
const pw = (await import(process.env.PLAYWRIGHT_CORE || 'playwright-core')).default;
/** Screens that need a tap: the sign-in code of a computer. It asks the server for a code, so it needs a database. */
const TAP = { 'connect-qr': ['/connect', '[data-testid="phone-way"] button'] };
const ALL = { ...PAGES, ...Object.fromEntries(Object.entries(TAP).map(([k, [url]]) => [k, url])) };
const LANGS = (process.env.LANGS || 'en').split(',');
const SIZES = [[390, 844, 'phone'], [1440, 900, 'desk']];
/** A phone says so, and gets the page of a phone (app/layout.tsx). Until 1 Jan 2027 it did not, and this read the page of a narrow computer. */
const PHONE = { isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0.0.0 Mobile Safari/537.36' };

/** In the page. */
export const look = () => {
  const out = [];
  const name = (e) => `${e.tagName.toLowerCase()}.${String(e.getAttribute('class') || '').split(/\s+/).slice(0, 2).join('.')}`.slice(0, 80);
  const words = (e) => (e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 50);
  const seen = (e) => {
    if (!e.checkVisibility()) return false;
    for (let n = e; n && n !== document.documentElement; n = n.parentElement) if (+getComputedStyle(n).opacity < 0.05) return false;
    return true;
  };
  const colour = (c) => { const m = c.match(/[\d.]+/g)?.map(Number); return !m || c === 'transparent' ? [0, 0, 0, 0] : [m[0], m[1], m[2], m[3] ?? 1]; };
  const far = (a, b) => Math.max(...[0, 1, 2].map((i) => Math.abs(a[i] - b[i])));
  /** What is painted behind an element: the first solid colour going up. */
  const behind = (e) => { for (let n = e.parentElement; n; n = n.parentElement) { const s = getComputedStyle(n); if (s.backgroundImage !== 'none') return null; const c = colour(s.backgroundColor); if (c[3] > 0.95) return c; } return [255, 255, 255, 1]; };
  /** Pixels on the screen for one pixel of the style: `zoom` and `transform` change it. */
  const scale = (e, r) => (e.offsetWidth ? r.width / e.offsetWidth : 1);
  const CORNERS = [['TopLeft', 1, 1], ['TopRight', -1, 1], ['BottomLeft', 1, -1], ['BottomRight', -1, -1]];
  const radius = (e, r, c) => { const v = getComputedStyle(e)[`border${c}Radius`].split(' ')[0]; const px = v.endsWith('%') ? (parseFloat(v) / 100) * r.width : parseFloat(v) * scale(e, r); return Math.min(px || 0, r.width / 2, r.height / 2); };
  /** The colour a child fills its whole box with, and its own corners. null if it fills nothing. */
  const fills = (e, r) => {
    const s = getComputedStyle(e);
    if (e instanceof SVGSVGElement) { // a drawing with a ground of its own, as the QR code
      const box = e.viewBox.baseVal, g = [...e.children].find((n) => n.tagName === 'rect'); if (!g || !box?.width) return null;
      if (g.width.baseVal.value < box.width * 0.98 || g.height.baseVal.value < box.height * 0.98) return null;
      const c = colour(getComputedStyle(g).fill), rx = (g.rx.baseVal.value * r.width) / box.width; return c[3] > 0.5 ? { c, r: () => rx } : null;
    }
    if (['IMG', 'VIDEO', 'CANVAS'].includes(e.tagName)) return s.objectFit === 'contain' || (e.tagName === 'IMG' && /\.(png|svg|webp)/.test(e.currentSrc)) ? null : { c: null, r: (k) => radius(e, r, k) };
    const c = colour(s.backgroundColor); return c[3] > 0.5 ? { c, r: (k) => radius(e, r, k) } : null;
  };

  for (const frame of document.querySelectorAll('body *')) {
    if (!(frame instanceof HTMLElement)) continue;
    const s = getComputedStyle(frame); if (s.overflow !== 'visible' || (s.clipPath && s.clipPath !== 'none')) continue;
    if (Math.max(...['TopLeft', 'TopRight', 'BottomLeft', 'BottomRight'].map((k) => parseFloat(s[`border${k}Radius`]) || 0)) < 4) continue;
    // A frame nobody can see has no corners to come out of.
    const own = colour(s.backgroundColor), lined = parseFloat(s.borderTopWidth) > 0 && s.borderTopStyle !== 'none' && colour(s.borderTopColor)[3] > 0.05;
    if (own[3] < 0.05 && !lined && s.boxShadow === 'none') continue;
    const R = frame.getBoundingClientRect(); if (R.width < 24 || R.height < 24 || !seen(frame)) continue;
    const outside = behind(frame);
    const walk = (e, depth) => {
      if (depth > 4) return;
      for (const kid of e.children) {
        const q = getComputedStyle(kid); if (q.position === 'fixed' || q.display === 'none') continue;
        const r = kid.getBoundingClientRect(), f = r.width >= 12 && r.height >= 12 ? fills(kid, r) : null;
        if (f && !(f.c && outside && far(f.c, outside) < 3)) for (const [k, sx, sy] of CORNERS) {
          const big = radius(frame, R, k); if (big < 4) continue;
          // From the centre of the frame's arc to the farthest point of the child's corner.
          const cx = sx > 0 ? R.left + big : R.right - big, cy = sy > 0 ? R.top + big : R.bottom - big, x = sx > 0 ? r.left : r.right, y = sy > 0 ? r.top : r.bottom, own = f.r(k);
          const dx = (cx - x) * sx - own, dy = (cy - y) * sy - own; if (dx <= 0 || dy <= 0) continue;
          if ((x - (sx > 0 ? R.left : R.right)) * sx < -1.5 || (y - (sy > 0 ? R.top : R.bottom)) * sy < -1.5) continue; // outside on purpose, as a badge
          const poke = Math.hypot(dx, dy) + own - big; if (poke > 0.6 && seen(kid)) { out.push({ kind: 'corner', where: `${name(kid)} in ${name(frame)}`, what: `${poke.toFixed(1)} px out of a corner of ${Math.round(big)} px`, text: words(frame), box: [R.left, R.top, R.width, R.height].map(Math.round) }); break; }
        }
        if (q.overflow === 'visible' && !(kid instanceof SVGElement)) walk(kid, depth + 1);
      }
    };
    walk(frame, 0);
  }

  for (const e of document.querySelectorAll('body *')) {
    if (!(e instanceof HTMLElement)) continue;
    const s = getComputedStyle(e), r = e.getBoundingClientRect(); if (r.width < 60 || r.height < 40) continue;
    const rounds = ['TopLeft', 'TopRight', 'BottomLeft', 'BottomRight'].map((k) => radius(e, r, k));
    // A shadow has the shape of its own box: on a square one around a round card it leaves four light squares.
    if (/(?:^|, )rgba?\([^)]+\)(?! inset)/.test(s.boxShadow) && !/^[^,]*\)[^,]*inset$/.test(s.boxShadow) && Math.max(...rounds) < 2 && seen(e)) {
      let kid = e.firstElementChild; for (let n = 0; kid && n < 3; n++, kid = kid.firstElementChild) {
        const q = kid.getBoundingClientRect(); if (q.width < r.width * 0.98 || q.height < r.height * 0.98) break;
        if (radius(kid, q, 'BottomLeft') >= 8) { out.push({ kind: 'corner', where: `${name(e)} around ${name(kid)}`, what: `a square shadow around a corner of ${Math.round(radius(kid, q, 'BottomLeft'))} px`, text: words(e), box: [r.left, r.top, r.width, r.height].map(Math.round) }); break; }
      }
    }
    // Round on its four corners and against the four edges of the window: a card that is no longer one.
    if (Math.min(...rounds) >= 8 && r.left <= 1 && r.top <= 1 && r.right >= innerWidth - 1 && r.bottom >= innerHeight - 1 && r.height < innerHeight * 1.05 && seen(e)) out.push({ kind: 'edge', where: name(e), what: `corners of ${Math.round(rounds[0])} px against the edges of the window`, text: words(e) });
  }

  for (const i of document.images) if (i.complete && !i.naturalWidth && i.currentSrc && seen(i)) out.push({ kind: 'image', where: name(i), what: `did not load: ${i.currentSrc.slice(0, 120)}`, text: i.alt || '' });

  // A drop-down that does not say it is one: the arrow of the device was taken away and nobody drew another beside it.
  for (const e of document.querySelectorAll('select:not([multiple]):not([size])')) if (getComputedStyle(e).appearance === 'none' && seen(e) && !/url\(/.test(getComputedStyle(e).backgroundImage) && !e.parentElement.querySelector(':scope > svg')) out.push({ kind: 'arrow', where: name(e), what: 'a drop-down without an arrow', text: words(e.selectedOptions[0] || e) });

  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const e = n.parentElement; if (!n.nodeValue.trim() || !e || ['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'TITLE'].includes(e.tagName) || !e.checkVisibility()) continue;
    if (e.closest('[aria-hidden="true"], .sr-only, [data-visual-ok]')) continue;
    const range = document.createRange(); range.selectNodeContents(n); const lines = [...range.getClientRects()].filter((r) => r.width > 2 && r.height > 2); if (!lines.length || !seen(e)) continue;
    // The nearest box that cuts, unless it scrolls, says it with an ellipsis or a clamp, or is closed on purpose.
    for (let b = e; b && b !== document.body; b = b.parentElement) {
      const s = getComputedStyle(b); if (s.position === 'fixed') break;
      if (s.overflowX === 'visible' && s.overflowY === 'visible') continue;
      if (/auto|scroll/.test(s.overflowX + s.overflowY) || s.textOverflow === 'ellipsis' || s.webkitLineClamp !== 'none' || s.maskImage !== 'none') break;
      const r = b.getBoundingClientRect(); if (r.width < 4 || r.height < 4 || (s.clip !== 'auto' && s.clip !== '')) break;
      const by = Math.max(...lines.map((l) => Math.max(l.right - r.right, r.left - l.left)));
      const low = Math.max(...lines.map((l) => { const lead = Math.max(0, l.height - parseFloat(getComputedStyle(e).fontSize)) / 2; return Math.max(l.bottom - lead - r.bottom, r.top - (l.top + lead)); }));
      const some = lines.some((l) => l.right > r.left && l.left < r.right && l.bottom > r.top && l.top < r.bottom);
      if (some && (by > 2 || low > 3)) out.push({ kind: 'cut', where: `${name(e)} in ${name(b)}`, what: by > 2 ? `${Math.round(by)} px to the side` : `${Math.round(low)} px up or down`, text: n.nodeValue.trim().slice(0, 50), box: [r.left, r.top, r.width, r.height].map(Math.round) });
      break;
    }
  }
  return out;
};

/** In the page, once for each stretch of it: two texts in the same place, both on top. What is under a sheet or a menu does not answer there. */
export const over = () => {
  const out = [], texts = [], W = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const name = (e) => `${e.tagName.toLowerCase()}.${String(e.getAttribute('class') || '').split(/\s+/).slice(0, 2).join('.')}`.slice(0, 80);
  /** The part of a line that is seen: what its boxes that cut or scroll let through, and the letters, not the air around them. */
  const shown = (e, r) => {
    const size = parseFloat(getComputedStyle(e).fontSize), mid = (r.top + r.bottom) / 2, at = { left: r.left, right: r.right, top: Math.max(r.top, mid - size * 0.4), bottom: Math.min(r.bottom, mid + size * 0.4) };
    for (let n = e; n && n !== document.body; n = n.parentElement) { const s = getComputedStyle(n); if (s.overflowX === 'visible' && s.overflowY === 'visible') continue; const q = n.getBoundingClientRect(); at.left = Math.max(at.left, q.left); at.right = Math.min(at.right, q.right); at.top = Math.max(at.top, q.top); at.bottom = Math.min(at.bottom, q.bottom); }
    return at.right - at.left > 2 && at.bottom - at.top > 2 && at.bottom > 0 && at.top < innerHeight && at.right > 0 && at.left < innerWidth ? at : null;
  };
  for (let n = W.nextNode(); n; n = W.nextNode()) {
    const e = n.parentElement; if (!n.nodeValue.trim() || !e?.checkVisibility({ opacityProperty: true }) || e.closest('[aria-hidden="true"], [class*="sr-only"], [class*="srOnly"], [data-visual-ok], [inert]')) continue;
    const range = document.createRange(); range.selectNodeContents(n);
    for (const l of range.getClientRects()) { const at = l.width > 2 && l.height > 2 ? shown(e, l) : null; if (at) texts.push([e, at, n.nodeValue.trim()]); }
  }
  /** Whether both are seen at a point: nothing solid lies over the one below. */
  const both = (a, b, x, y) => {
    const pile = document.elementsFromPoint(x, y), low = Math.max(pile.indexOf(a), pile.indexOf(b)), under = pile[low]; if (!pile.includes(a) || !pile.includes(b)) return false;
    return !pile.slice(0, low).some((n) => { if (n.contains(under)) return false; const s = getComputedStyle(n), c = s.backgroundColor.match(/[\d.]+/g)?.map(Number) || []; return (c[3] ?? 1) > 0.85 || s.backgroundImage !== 'none' || (s.backdropFilter && s.backdropFilter !== 'none'); });
  };
  for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) {
    const [a, p, ta] = texts[i], [b, q, tb] = texts[j]; if (a === b || a.contains(b) || b.contains(a)) continue;
    const w = Math.min(p.right, q.right) - Math.max(p.left, q.left), h = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top); if (w < 3 || h < 3) continue;
    if (!both(a, b, Math.max(p.left, q.left) + w / 2, Math.max(p.top, q.top) + h / 2)) continue;
    // One of the two is stuck to the screen (a header, a bar) and the other goes under it: that is what they are for.
    const stuck = (e) => { for (let n = e; n && n !== document.body; n = n.parentElement) if (/fixed|sticky/.test(getComputedStyle(n).position)) return n; return null; };
    if (stuck(a) !== stuck(b)) continue;
    out.push({ kind: 'overlap', where: `${name(a)} and ${name(b)}`, what: `${Math.round(w)}×${Math.round(h)} px`, text: `«${ta.slice(0, 30)}» «${tb.slice(0, 30)}»` });
  }
  return out;
};

/** `node scripts/ui/visual-audit.mjs --self`: one page with each fault and one without. A measure that does not see its own fault is worth nothing. */
const BAD = `<div style="width:200px;height:200px;box-sizing:border-box;padding:4px;border-radius:20px;background:#fff9f2;border:0;box-shadow:0 0 0 1px #ccc"><svg viewBox="0 0 10 10" width="192" height="192" style="display:block"><rect width="10" height="10" fill="#fff"/></svg></div>
<img src="data:image/png;base64,AAAA" width="40" height="40" alt="broken"><div style="width:80px;overflow:hidden;white-space:nowrap">A long sentence that does not fit</div>
<div style="position:relative;height:30px"><span style="position:absolute;left:0">First words here</span><span style="position:absolute;left:20px">Second words here</span></div>
<div style="width:200px;height:80px;box-shadow:0 10px 30px rgba(0,0,0,.3)"><div style="height:80px;border-radius:20px;background:#fff9f2"></div></div>
<div style="position:fixed;inset:0;border-radius:30px;border:1px solid #999;pointer-events:none"></div>
<select style="appearance:none"><option>One</option></select>`;
const GOOD = BAD.replace('<rect ', '<rect rx="1" ').replace('data:image/png;base64,AAAA', 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%2240%22 height=%2240%22/%3E').replace('width:80px;overflow:hidden', 'width:80px;overflow:hidden;text-overflow:ellipsis').replace('left:20px', 'left:200px').replace('width:200px;height:80px;box', 'width:200px;height:80px;border-radius:20px;box').replace('border-radius:30px', 'border-radius:0').replace('appearance:none', '');

if (process.argv[2] === '--self') {
  const b = await pw.chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--no-sandbox'] }), p = await b.newPage(), kinds = async (html) => { await p.setContent(`<body style="background:#f2ede4">${html}</body>`); await p.waitForTimeout(200); return [...await p.evaluate(look), ...await p.evaluate(over)].map((f) => f.kind).sort().join(' '); };
  const bad = await kinds(BAD), good = await kinds(GOOD); await b.close();
  console.log(`with the faults: ${bad}\nwithout them: ${good || 'nothing'}`); process.exit(bad === 'arrow corner corner cut edge image overlap' && !good ? 0 : 1);
}
if (process.argv[1]?.endsWith('visual-audit.mjs')) {
  const b = await pw.chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const all = new Map(), checked = new Map(); let screens = 0; if (OUT) fs.mkdirSync(OUT, { recursive: true });
  for (const lang of LANGS) for (const [w, h, tag] of SIZES) {
    const c = await b.newContext({ viewport: { width: w, height: h }, ...(w < 500 ? PHONE : {}), reducedMotion: 'reduce', locale: lang });
    await c.addCookies([{ name: 'hl_locale', value: lang, url: BASE }]); await signedIn(c, BASE);
    for (const [name, url] of Object.entries(ALL)) {
      if (ONLY && !ONLY.split(',').includes(name)) continue;
      const p = await c.newPage(), asked = []; p.setDefaultTimeout(25_000);
      p.on('response', (r) => {
        const u = new URL(r.url()), path = u.pathname; if (u.origin !== new URL(BASE).origin) return;
        if (RETIRED.some((x) => x.from === path)) asked.push({ kind: 'retired', where: path, what: 'a file of the former brand', text: '' });
        if (/\.(png|jpe?g|webp|avif|svg|ico|gif)$/.test(path) && r.status() === 200 && !/^image\//.test(r.headers()['content-type'] || '')) asked.push({ kind: 'image', where: path, what: `is ${r.headers()['content-type']}`, text: '' });
        if (/\.(png|jpe?g|webp|avif|svg|ico|gif)$/.test(path) && r.status() >= 400) asked.push({ kind: 'image', where: path, what: `answers ${r.status()}`, text: '' });
      });
      try { await p.goto(BASE + url, { waitUntil: 'domcontentloaded' }); } catch (e) { console.log(`?? ${lang} ${tag} ${name} ${String(e).split('\n')[0]}`); await p.close(); continue; }
      await p.waitForTimeout(Number(process.env.WAIT) || 1800); screens++;
      if (TAP[name]) { const way = p.locator(TAP[name][1]).first(); if (!(await way.count())) { await p.close(); continue; } await way.click(); await p.waitForTimeout(2500); }
      // Walk it once, so that what loads late is there, and go back.
      const over2 = [];
      const go = (y) => p.evaluate(async (to) => { const all = [document.scrollingElement, ...document.querySelectorAll('main, [data-harness-ready]')], s = all.sort((a, z) => (z.scrollHeight - z.clientHeight) - (a.scrollHeight - a.clientHeight))[0]; s.scrollTo({ top: to, behavior: 'instant' }); await new Promise((r) => setTimeout(r, 120)); return s.scrollHeight; }, y);
      try { for (let y = 0, n = 0, end = 1; y < end && n < 40; y += h * 0.85, n++) { end = await go(y); over2.push(...await p.evaluate(over)); } await go(0); } catch { /* the page went somewhere else: said below */ }
      // What other apps ask for: the picture of a shared link, the icons, the manifest. Each address once.
      const named = await p.evaluate(() => [...document.querySelectorAll('meta[property="og:image"], meta[name="twitter:image"], link[rel~="icon"], link[rel="apple-touch-icon"], link[rel="manifest"]')].map((e) => e.content || e.href)).catch(() => []);
      if (!named.some((u) => /og|opengraph|twitter/.test(u)) && !url.startsWith('/chat')) asked.push({ kind: 'share', where: url.split('?')[0], what: 'a shared link of this page has no picture', text: '' });
      for (const u of named) {
        const to = new URL(u, BASE), at = BASE + to.pathname + to.search; if (!checked.has(at)) checked.set(at, await p.request.get(at).then((r) => (r.ok() && /image|json/.test(r.headers()['content-type'] || '') ? '' : `answers ${r.status()} ${r.headers()['content-type'] || ''}`), (e) => String(e).slice(0, 60)));
        if (checked.get(at)) asked.push({ kind: 'share', where: to.pathname, what: checked.get(at), text: '' });
      }
      let found = []; try { found = [...asked, ...over2, ...await p.evaluate(look)]; } catch (e) { console.log(`?? ${lang} ${tag} ${name} ${String(e).split('\n')[0]}`); }
      if (OUT && (found.length || process.env.SHOTS === 'all')) await p.screenshot({ path: `${OUT}/${name}-${tag}-${lang}.png`, fullPage: true }).catch(() => {});
      for (const f of found) { const k = `${f.kind}|${f.where}`; if (!all.has(k)) all.set(k, { ...f, on: new Set() }); all.get(k).on.add(`${name}-${tag}${LANGS.length > 1 ? `-${lang}` : ''}`); }
      await p.close();
    }
    await c.close();
  }
  await b.close();
  const list = [...all.values()].sort((x, y) => x.kind.localeCompare(y.kind) || y.on.size - x.on.size);
  for (const f of list) console.log(`${f.kind.padEnd(8)} ${f.what}  ${f.where}\n         «${f.text}»  ${f.on.size}: ${[...f.on].slice(0, 6).join(', ')}`);
  if (OUT) fs.writeFileSync(`${OUT}/visual-audit.json`, JSON.stringify(list.map((f) => ({ ...f, on: [...f.on] })), null, 1));
  console.log(`\n${screens} screens read, ${list.length} things to look at.`); process.exitCode = list.length ? 1 : 0;
}
