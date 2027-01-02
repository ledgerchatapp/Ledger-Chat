/**
 * scripts/ui/estructura.mjs: is every screen well put together on each device? (1 Jan 2027, docs/audit/VERIFICATION_2027-01-01_PANTALLAS_TODAS.md)
 *
 *   CHROMIUM=/path/to/chrome PLAYWRIGHT_CORE=/path/to/playwright-core/index.js \
 *     node scripts/ui/estructura.mjs http://localhost:3000 [devices] [names, with commas]
 *
 * visual-audit.mjs read 548 screens and found one thing, and that day the name of the product was under the magnifying glass in every page of the
 * docs. It opened a phone that did not say it was one, and so it got the page of a narrow computer. Here each device is one that exists, says what
 * it is, and has the height that its browser leaves. It fails for:
 *
 *   broken   a word of a headline or of a button that goes on in the next line, with no hyphen
 *   collide  a button that is only a drawing, over words that are not its own
 *   spill    the words of a button that leave it
 *   wide     on a tablet or a computer, a button that is more than 640 px wide: it goes from one side of the window to the other
 *   notch    on a phone held sideways, a control under the camera
 *   line     a link or a button among words that is as tall as a button alone, and opens its line
 *   small    a text of less than 10.5 points, as it is seen: after the zoom of the page and the size of the phone
 *
 * Needs a build with NEXT_PUBLIC_E2E_HARNESS=1. SESSION=<JWT_SECRET of the server> opens them signed in. LANGS=es,de chooses the languages.
 *   node scripts/ui/estructura.mjs --self     proves that each measure sees its fault, and only its fault
 */
import { PAGES, signedIn } from './brand-audit.mjs';

const [, , BASE = 'http://localhost:3000', DEVICES = '', ONLY = ''] = process.argv;
const pw = (await import(process.env.PLAYWRIGHT_CORE || 'playwright-core')).default;
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 15; SM-A065F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0.0.0 Mobile Safari/537.36';
const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15';
const touch = (userAgent, width, height, tall, insets) => ({ viewport: { width, height }, screen: { width, height: tall }, userAgent, isMobile: true, hasTouch: true, insets });
/** What is seen of the page with the bars of the browser, or of the phone, in their place. */
export const DEVICE = {
  'iphone-se': touch(IPHONE, 375, 553, 667), 'iphone-16e': touch(IPHONE, 390, 797, 844, { bottom: 34 }), 'iphone-16-pro-max': touch(IPHONE, 440, 894, 956, { bottom: 34 }), 'iphone-sideways': touch(IPHONE, 844, 340, 390, { left: 47, right: 47, bottom: 21 }),
  'galaxy-a': touch(ANDROID, 360, 668, 800), 'redmi-note-13': touch(ANDROID, 393, 745, 873), 'galaxy-fold': touch(ANDROID, 344, 760, 882), 'galaxy-sideways': touch(ANDROID, 800, 304, 360), 'fold-open': touch(ANDROID, 673, 768, 841),
  ipad: touch(IPAD, 820, 1106, 1180), 'ipad-sideways': touch(IPAD, 1180, 746, 820),
  laptop: { viewport: { width: 1366, height: 650 } }, 'laptop-full-hd': { viewport: { width: 1536, height: 730 } }, monitor: { viewport: { width: 1920, height: 950 } },
};
/** Looked at and left, with its reason: [device or *, screen or *, measure, what it says]. */
const LEFT = [
  ['*', /^(landing|docs|how-it-works|b-(wallet|identity|qr|creating|createfail|preparing|proving|sending|settled|failed)$)/, 'small', /./], // the phones drawn in the landing and in the docs are pictures of a phone, and the wallet and the identity card are not touched (protected-surfaces.json)
  ['*', /^(play|guess)/, 'broken', /./], // the letters of a game
  ['*', /^b-(settled|failed|devices|createfail)$/, 'wide', /./], ['*', /^b-audio$/, 'notch', /./], // scenes without the panel that holds them in the app
  ['*', /^(connect|alpha|beta|verify|h-connect)$/, 'small', /./], // the phone drawn beside the form
  ['*', /^brief$/, 'small', /./], // a sheet of paper, in points of paper
];

/** In the page. */
export const look = ({ computer, insets }) => {
  const out = [], W = innerWidth, H = innerHeight, scale = window.visualViewport?.scale ?? 1;
  const seen = (e) => { if (!e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false; for (let n = e; n && n !== document.body; n = n.parentElement) if (n.getAttribute('aria-hidden') === 'true' || n.inert || /sr-only|srOnly/.test(n.getAttribute('class') || '')) return false; return true; };
  const say = (e) => (e.getAttribute('aria-label') || e.innerText || e.tagName).trim().replace(/\s+/g, ' ').slice(0, 44);
  const onTop = (e, x, y) => { const t = document.elementFromPoint(x, y); return !!t && (e.contains(t) || t.contains(e)); };
  const scrolls = (e) => { for (let n = e.parentElement; n && n !== document.body; n = n.parentElement) { const s = getComputedStyle(n); if (/auto|scroll/.test(s.overflowX) && n.scrollWidth > n.clientWidth + 1) return true; } return false; };
  const letters = (root) => { const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), l = []; for (let n = w.nextNode(); n; n = w.nextNode()) if (n.nodeValue.trim() && n.parentElement && !/SCRIPT|STYLE|NOSCRIPT|TEXTAREA|OPTION/.test(n.parentElement.tagName)) l.push(n); return l; };
  /** Something between the words and the button cuts what does not fit, with an ellipsis, or takes them out of sight for a screen reader alone. */
  const cuts = (e, to) => { for (let n = e; n; n = n.parentElement) { if (getComputedStyle(n).overflowX !== 'visible') return true; if (n === to) return false; } return false; };
  const range = document.createRange(), controls = [...document.querySelectorAll('button,a[href],[role=button],[role=tab],select')].filter(seen);

  for (const e of document.querySelectorAll('h1,h2,h3,button,a[class*=btn],a[class*=Btn],[role=tab]')) {
    if (!seen(e)) continue;
    for (const n of letters(e)) for (const m of n.nodeValue.matchAll(/[\p{L}\p{M}]{4,}/gu)) { // Chinese has no spaces, and goes on wherever it wants
      if (/\p{Script=Han}/u.test(m[0])) continue;
      range.setStart(n, m.index); range.setEnd(n, m.index + m[0].length); const tops = new Set([...range.getClientRects()].filter((r) => r.width > 1).map((r) => Math.round(r.top / 4)));
      const hyphen = getComputedStyle(n.parentElement).hyphens === 'auto' && !/^(en)/.test(document.documentElement.lang);
      if (tops.size > 1 && !hyphen) out.push(['broken', `«${m[0]}» in «${say(e)}»`]);
    }
  }
  const words = letters(document.body).filter((n) => seen(n.parentElement)).flatMap((n) => { range.selectNodeContents(n); return [...range.getClientRects()].filter((r) => r.width > 3 && r.height > 3 && r.bottom > 0 && r.top < H).map((r) => [n.parentElement, r, n.nodeValue.trim()]); });
  for (const c of controls) {
    const r = c.getBoundingClientRect(); if (r.width < 4 || r.bottom <= 0 || r.top >= H || r.right <= 0 || r.left >= W) continue;
    if (!c.innerText?.trim() && c.tagName !== 'SELECT' && r.width < 64) {
      const d = c.querySelector('svg,img')?.getBoundingClientRect() ?? r;
      for (const [e, q, t] of words) {
        if (c.contains(e) || e.contains(c)) continue;
        const w = Math.min(d.right, q.right) - Math.max(d.left, q.left), mid = (q.top + q.bottom) / 2, x = Math.max(d.left, q.left) + w / 2;
        if (w > 2 && mid > d.top && mid < d.bottom && document.elementsFromPoint(x, mid).includes(e) && onTop(c, x, mid) && !document.elementsFromPoint(x, mid).some((n) => n !== c && !c.contains(n) && !n.contains(e) && !e.contains(n) && (getComputedStyle(n).backgroundColor.match(/[\d.]+/g)?.map(Number)[3] ?? 1) > 0.85)) { out.push(['collide', `«${say(c)}» over «${t.slice(0, 30)}»`]); break; }
      }
    }
    if (c.tagName !== 'SELECT' && c.innerText?.trim() && getComputedStyle(c).display !== 'inline') {
      for (const n of letters(c)) { if (!seen(n.parentElement) || cuts(n.parentElement, c)) continue; range.selectNodeContents(n); const low = [...range.getClientRects()].some((q) => q.height > 2 && (q.top + q.height * 0.15 < r.top - 1 || q.bottom - q.height * 0.15 > r.bottom + 1 || q.left < r.left - 2 || q.right > r.right + 2)); if (low) { out.push(['spill', `«${say(c)}», ${Math.round(r.width)} × ${Math.round(r.height)}`]); break; } }
    }
    // A link or a button among words, as tall as a button alone: its line stands away from the one above and the one below.
    const own = getComputedStyle(c), tall = c.offsetHeight + parseFloat(own.marginTop) + parseFloat(own.marginBottom), line = getComputedStyle(c.parentElement), high = parseFloat(line.lineHeight) || parseFloat(line.fontSize) * 1.4;
    if (c.innerText?.trim() && /^inline-(block|flex)$/.test(getComputedStyle(c).display) && /, 0\)$/.test(getComputedStyle(c).backgroundColor) && getComputedStyle(c).boxShadow === 'none' && !/flex|grid/.test(line.display) && tall > high * 1.7 && c.offsetHeight <= 48
      && [...c.parentElement.childNodes].some((n) => n !== c && n.textContent?.trim() && (n.nodeType === 3 || getComputedStyle(n).display === 'inline'))) out.push(['line', `«${say(c)}» in «${say(c.parentElement)}»`]);
    const box = getComputedStyle(c), solid = (box.backgroundColor.match(/[\d.]+/g)?.map(Number)[3] ?? 1) > 0.5 || box.backgroundImage !== 'none';
    if (computer && r.width > 640 && r.height < 64 && solid && box.textAlign === 'center' && !/^(Close|Cerrar|Schließen|Закрыть|关闭)$/.test(say(c))) out.push(['wide', `«${say(c)}», ${Math.round(r.width)} px`]);
    if (insets && !scrolls(c) && r.width < W * 0.8) { const x = r.left + r.width / 2; if (r.left < insets.left - 6 && x < insets.left + 30 && onTop(c, Math.max(1, x), r.top + r.height / 2)) out.push(['notch', `«${say(c)}» from ${Math.round(r.left)}`]); else if (r.right > W - insets.right + 6 && x > W - insets.right - 30 && onTop(c, Math.min(W - 2, x), r.top + r.height / 2)) out.push(['notch', `«${say(c)}» to ${Math.round(W - r.right)} of the edge`]); }
  }
  for (const [e, r, t] of words) {
    if (t.length < 2 || e.closest('[data-visual-ok],svg')) continue;
    const painted = parseFloat(getComputedStyle(e).fontSize) * (e.offsetWidth && e.getBoundingClientRect().width ? Math.min(1.5, e.currentCSSZoom ?? 1) : 1) * scale;
    if (painted < 10.5 && onTop(e, r.left + r.width / 2, r.top + r.height / 2)) out.push(['small', `${painted.toFixed(1)} «${t.slice(0, 30)}»`]);
  }
  return [...new Map(out.map((x) => [x.join(), x])).values()];
};

const engine = process.env.ENGINE || 'chromium';
const browser = await pw[engine].launch({ ...(engine === 'chromium' && process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}), args: engine === 'chromium' ? ['--no-sandbox'] : [] });
if (BASE === '--self') {
  const page = await (await browser.newContext({ viewport: { width: 1000, height: 600 } })).newPage(), lay = (body) => `<!doctype html><html lang=es><style>*{box-sizing:border-box;margin:0}body{font:16px sans-serif}button{border:0;background:#ddd;text-align:center}</style><body>${body}`;
  const all = { computer: true, insets: { left: 47, right: 47 } }, icon = '<svg width=20 height=20><rect width=20 height=20 /></svg>';
  const CASES = [
    ['broken', '<h1 style="width:90px;margin-left:100px;overflow-wrap:anywhere">Documentación</h1>'], ['collide', `<div style="margin-left:100px;height:40px;position:relative"><b style="position:absolute;left:0;top:8px">Ledger Chat</b><button aria-label=Search style="position:absolute;left:60px;top:0;width:40px;height:40px;background:none">${icon}</button></div>`],
    ['spill', '<button style="margin-left:100px;width:90px;height:22px;line-height:20px">Report and block</button>'], ['wide', '<button style="margin-left:100px;width:800px;height:48px">Connect</button>'], ['notch', '<button style="width:44px;height:44px">x</button>'], ['small', '<p style="margin-left:100px;font-size:9px">Terms of service</p>'],
    ['line', '<p style="margin-left:100px">Sent by <button style="min-height:44px;background:none">Hugo</button> today</p>'],
    [null, `<h1 style="margin-left:100px">Documentación de Ledger Chat</h1><div style="margin:10px 100px"><b>Ledger Chat</b> <button aria-label=Search style="width:40px;height:40px">${icon}</button> <button style="height:44px;padding:0 16px">Report and block</button><p style="font-size:12px">Terms</p></div>`],
  ];
  let bad = 0;
  for (const [kind, body] of CASES) { await page.setContent(lay(body)); const k = [...new Set((await page.evaluate(look, all)).map((x) => x[0]))].join(); if (k !== (kind ?? '')) { bad++; console.log(`FAIL wanted ${kind ?? 'nothing'}, got ${k || 'nothing'}`); } }
  console.log(bad ? `${bad} measures do not see what they should` : 'ok   each measure sees its fault, and only its fault'); await browser.close(); process.exit(bad ? 1 : 0);
}
const found = new Map(), unseen = new Set(); let screens = 0, left = 0; const names = ONLY ? ONLY.split(',') : Object.keys(PAGES);
for (const device of DEVICES ? DEVICES.split(',') : Object.keys(DEVICE)) for (const lang of (process.env.LANGS || 'es').split(',')) {
  const { insets, ...options } = DEVICE[device]; if (engine === 'firefox') delete options.isMobile;
  const context = await browser.newContext({ ...options, locale: lang, reducedMotion: 'reduce', serviceWorkers: 'block' }); await context.addCookies([{ name: 'hl_locale', value: lang, url: BASE }]); await signedIn(context, BASE);
  const todo = [...names];
  await Promise.all([0, 1, 2].map(async () => { while (todo.length) {
    const name = todo.shift(), page = await context.newPage();
    try {
      // An older Chromium, Firefox and Safari have no camera to put: without one, all that is at the edge would be «under» it.
      const camera = !!insets && engine === 'chromium' && await (await context.newCDPSession(page)).send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 0, left: 0, right: 0, bottom: 0, ...insets } }).then(() => true, () => false);
      if (insets?.left && !camera) unseen.add(device);
      await page.goto(BASE + PAGES[name], { waitUntil: 'load', timeout: 60_000 });
      // The same words twice in a row: the screen is there.
      for (let was = -1, i = 0; i < 20; i++) { await page.waitForTimeout(500); const now = await page.evaluate(() => document.body?.innerText.length ?? 0).catch(() => -2); if (now === was && now > 20 && i > 2) break; was = now; }
      const faults = await page.evaluate(look, { computer: !options.isMobile || options.viewport.width >= 800, insets: insets?.left && camera ? insets : null }); screens++;
      for (const [kind, what] of faults) { if (LEFT.some(([d, n, k, w]) => (d === '*' || d === device) && (n === '*' || n.test(name)) && k === kind && w.test(what))) { left++; continue; } const key = `${kind}: ${what}`; if (!found.has(key)) found.set(key, new Set()); found.get(key).add(`${name} ${device}${lang === 'es' ? '' : ` ${lang}`}`); }
    } catch (e) { const key = `did not open: ${name}, ${String(e).split('\n')[0].slice(0, 90)}`; found.set(key, new Set([device])); }
    await page.close();
  } }));
  await context.close();
}
await browser.close();
for (const [k, on] of [...found].sort()) console.log(`${k}   [${on.size}] ${[...on].slice(0, 4).join(', ')}`);
if (unseen.size) console.log(`notch: not measured on ${[...unseen].join(', ')}. This browser cannot draw the camera of a phone: a newer Chromium can (PLAYWRIGHT_CORE, CHROMIUM)`);
console.log(`${screens} screens, ${engine}: ${found.size} things to look at, ${left} known`);
process.exit(found.size || (unseen.size && engine === 'chromium') ? 1 : 0); // what was not looked at is not right
