/**
 * scripts/ui/alcance.mjs: can every control be reached, and is there room to read? (31 Dec 2026, docs/plan/soberania/PROMPT_2_UNIFICADO.md)
 *
 *   CHROMIUM=/path/to/chrome PLAYWRIGHT_CORE=/path/to/playwright-core/index.js \
 *     node scripts/ui/alcance.mjs http://localhost:3000 [out folder] [names, with commas]
 *
 * In a channel of a community, with the keyboard of the phone open, 29 px of 508 were left for its posts. No measure looked at that: no text
 * was cut and no button was outside. This opens the screens of brand-audit.mjs in seven sizes and fails for:
 *
 *   covered  a control with something else on top of it: a finger there presses another thing
 *   outside  a control that leaves the screen by a side, where nothing scrolls
 *   finger   on a touch screen, a control that does not answer 21 px away from its middle (44 × 44, docs/design/NORMA.md). What is
 *            measured is what answers, not what is painted
 *   room     where one reads and writes: the list has less than 35 % of the height, or less than 120 px, with the keyboard open
 *   jump     what is on the screen moves by itself while it loads: more than 0.02 of layout shift
 *
 * The keyboard is the height that it takes: on Android the page gets that much shorter, and on an iPhone the chat does
 * (components/layout/KeyboardViewport.tsx). ENGINE=webkit|firefox opens them in the other two. SIZES=390x844k,1440x900 chooses. Needs a build
 * with NEXT_PUBLIC_E2E_HARNESS=1. SESSION=<JWT_SECRET of the server> opens them signed in, as brand-audit.mjs does. What it says is to be looked at: a person decides, with the picture in front.
 *   node scripts/ui/alcance.mjs --self     proves that each measure sees its fault, and only its fault
 */
import fs from 'node:fs';
import { PAGES, signedIn } from './brand-audit.mjs';

const [, , BASE = 'http://localhost:3000', OUT = '', ONLY = ''] = process.argv;
const SELF = BASE === '--self';
const pw = (await import(process.env.PLAYWRIGHT_CORE || 'playwright-core')).default;
/** «k»: with the keyboard open, and the box to write chosen. */
const SIZES = (process.env.SIZES || '390x844,390x508k,320x568,320x315k,844x390,951x669,1440x900').split(',');
/** The screens where one reads a list and writes under it: what scrolls, and what is written in. */
const READ_AND_WRITE = { 'h-open': ['[data-testid=community-posts]', 'form textarea'], 'h-reader': ['[data-testid=community-posts]', 'form textarea'] };
/** Looked at and left, with its reason. A line here is a decision: [screen or *, size or *, measure, what it says]. */
const LEFT = [
  ['*', '*', 'finger', /^(Idioma|Language), /], // the picker of the device, painted 36 high: over the 24 of WCAG 2.2, and a <select> has no area to grow
  ['*', '*', 'finger', /^(Pública|Toda la comunidad|Nuestro servidor|Cifrado de extremo a extremo): ?|^Toda la comunidad/], // who can read a channel, in one line of 30: 44 would be taken from its posts
  ['*', '320x568', 'finger', /^(Llamada de voz|Videollamada|Solicitudes de contacto)/], ['*', '320x315k', 'finger', /^(Llamada de voz|Videollamada|Solicitudes de contacto)/], // 35 px of 44 on the narrowest phone: the name comes first
  ['*', '*', 'finger', /^(Inicio|Ayuda|Estado|Guías|Try it), \d+ × 44/], // a word in a line of links: as wide as the word, and 44 high
  ['h-open', '320x315k', 'jump', /./], ['h-reader', '320x315k', 'jump', /./], // a pane that is already 315 high when it opens: in life the keyboard comes after
  ['b-island-active', '*', 'covered', /./], ['b-island-recording', '*', 'covered', /./], // the live activity is drawn twice while it goes from small to large: the one on top is the same button
  ['beta', '*', 'jump', /./], // asks for the state of an account, and the harness has no server; 0 in production (31 Dec 2026)
  ['h-support', '*', 'jump', /./], ['h-appeal', '*', 'jump', /./], // the notice that the tickets could not be read, which the harness has no server for
];
const MOST_JUMP = 0.02, FINGER = 21;

/** In the page. */
const look = ({ touch, finger }) => {
  const W = innerWidth, H = innerHeight, out = [];
  const seen = (e) => { if (!e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false; for (let n = e; n && n !== document.body; n = n.parentElement) if (n.getAttribute('aria-hidden') === 'true' || n.inert) return false; return true; };
  const name = (e) => (e.getAttribute('aria-label') || e.innerText || e.getAttribute('placeholder') || e.dataset.testid || e.tagName).trim().replace(/\s+/g, ' ').slice(0, 40);
  const said = (e) => `${e.dataset?.testid || e.tagName.toLowerCase()}${e.className && !e.dataset?.testid ? '.' + String(e.className.baseVal ?? e.className).split(' ')[0] : ''}`.slice(0, 44);
  const scrolls = (e, axis) => { for (let n = e.parentElement; n && n !== document.body; n = n.parentElement) { const s = getComputedStyle(n); if (/(auto|scroll)/.test(axis === 'x' ? s.overflowX : s.overflowY) && (axis === 'x' ? n.scrollWidth > n.clientWidth + 1 : n.scrollHeight > n.clientHeight + 1)) return n; } return null; };
  const mine = (e, t) => !!t && (t === e || e.contains(t) || t.closest('label')?.contains(e) || (t.closest('label')?.htmlFor && t.closest('label').htmlFor === e.id));
  /** Under a sheet, a menu or a picture that is open: it is covered on purpose. */
  const sheet = [...document.querySelectorAll('[role=dialog],[aria-modal=true],[role=menu],.lg-scrim,.ld-scrim')].filter((e) => e.checkVisibility());
  const behind = (e, t) => sheet.some((s) => !s.contains(e) && (s.contains(t) || s === t || getComputedStyle(t).position === 'fixed' || t.closest('[class*=scrim]')));
  /** What floats over a page that scrolls: one moves the page, and the control comes out from under it. */
  const floats = (t) => { if (document.scrollingElement.scrollHeight <= H + 40) return false; for (let n = t; n && n !== document.body; n = n.parentElement) if (/fixed|sticky/.test(getComputedStyle(n).position)) return true; return false; };
  for (const e of document.querySelectorAll('button,a[href],summary,input:not([type=hidden]),textarea,select,[role=button],[role=tab],[role=switch]')) {
    if (!seen(e) || e.disabled || getComputedStyle(e).pointerEvents === 'none') continue;
    // A link in the middle of a text that breaks: its first line, not the box around them all.
    const r = getComputedStyle(e).display === 'inline' ? e.getClientRects()[0] ?? e.getBoundingClientRect() : e.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || r.bottom <= 0 || r.top >= H) continue;
    if (e.tagName === 'A' && e.getAttribute('href') === '#main-content' && document.activeElement !== e) continue; // «Skip to main content» waits for the Tab key
    if ((r.right > W + 1.5 || r.left < -1.5) && !scrolls(e, 'x')) out.push(['outside', `${name(e)}, by ${Math.round(Math.max(r.right - W, -r.left))} px`]);
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    // Half out of a list that scrolls, or under the bar that floats over it: one moves the list. It is there.
    const box = scrolls(e, 'y') ?? scrolls(e, 'x'), b = box?.getBoundingClientRect();
    if (x < 1 || y < 1 || x > W - 1 || y > H - 1 || (b && (y < b.top || y > b.bottom || x < b.left || x > b.right))) continue;
    const t = document.elementFromPoint(x, y);
    if (!mine(e, t) && !t?.contains(e) && !behind(e, t)) { if (!box && !(t && floats(t))) out.push(['covered', `${name(e)}, by ${said(t)}`]); continue; }
    if (!mine(e, t) || !touch || (e.tagName === 'A' && getComputedStyle(e).display === 'inline')) continue;
    for (const [side, dx, dy, size] of [['left', -finger, 0, r.width], ['right', finger, 0, r.width], ['above', 0, -finger, r.height], ['below', 0, finger, r.height]]) {
      if (size >= 2 * finger) continue;
      const px = x + dx, py = y + dy; if (px < 1 || py < 1 || px > W - 1 || py > H - 1) continue;
      if (b && (py < b.top || py > b.bottom || px < b.left || px > b.right)) continue; // that side is cut by the list it scrolls in, as its middle above: one moves the list
      if (!mine(e, document.elementFromPoint(px, py))) { out.push(['finger', `${name(e)}, ${Math.round(r.width)} × ${Math.round(r.height)}, ${side}`]); break; }
    }
  }
  return out;
};
const room = ([list]) => {
  const e = document.querySelector(list); if (!e) return null;
  let n = 0; for (let y = 1; y < innerHeight; y++) { const t = document.elementFromPoint(innerWidth / 2, y); if (t && e.contains(t)) n++; }
  return n;
};
const watchJumps = () => { window.__jumps = []; try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__jumps.push([e.value, (e.sources ?? []).map((s) => { const n = s.node?.nodeType === 1 ? s.node : s.node?.parentElement; return n?.dataset?.testid || n?.tagName?.toLowerCase() || '?'; })[0] ?? '?']); }).observe({ type: 'layout-shift', buffered: true }); } catch { /* only Chromium says it */ } };

const engine = process.env.ENGINE || 'chromium';
const browser = await pw[engine].launch({ ...(engine === 'chromium' && (process.env.CHROMIUM || process.env.CHROME) ? { executablePath: process.env.CHROMIUM || process.env.CHROME } : {}), args: engine === 'chromium' ? ['--no-sandbox'] : [] });
/** A phone says so: app/layout.tsx lays its page out narrower and shows it larger (1 Jan 2027). The keyboard does not make its screen shorter. */
const phone = (width, height, keyboard) => ({ userAgent: 'Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0.0.0 Mobile Safari/537.36', ...(keyboard ? { screen: { width, height: width < 360 ? 568 : 844 } } : {}) });
async function open(size, go) {
  const keyboard = size.endsWith('k'), [width, height] = size.replace('k', '').split('x').map(Number), touch = width < 1000;
  const context = await browser.newContext({ viewport: { width, height }, locale: 'es-ES', serviceWorkers: 'block', reducedMotion: 'reduce', ...(engine === 'firefox' ? {} : { hasTouch: touch, isMobile: touch && width < 900, ...(Math.min(width, height) < 600 && touch ? phone(width, height, keyboard) : {}) }) });
  const page = await context.newPage(); await page.addInitScript(watchJumps);
  try { return await go(page, { keyboard, touch }); } finally { await context.close(); }
}
async function measure(page, { keyboard, touch }, reads) {
  // Before the box is chosen from here: what gives way to the keyboard is not a jump, and a program's focus does not count as a touch.
  const jumps = await page.evaluate(() => [...(window.__jumps ?? [])]), sum = jumps.reduce((n, [v]) => n + v, 0);
  if (keyboard && reads) await page.locator(reads[1]).first().focus().catch(() => {});
  if (keyboard) await page.waitForTimeout(250);
  // Looked at twice: what is only on its way in or out is not a fault.
  let found = await page.evaluate(look, { touch, finger: FINGER });
  if (found.length) { await page.waitForTimeout(1_500); const still = new Set((await page.evaluate(look, { touch, finger: FINGER })).map((x) => x.join())); found = found.filter((x) => still.has(x.join())); }
  if (reads) { const height = await page.evaluate(() => innerHeight), px = await page.evaluate(room, reads); if (px !== null && (px < height * 0.35 || px < Math.min(120, height * 0.5))) found.push(['room', `${px} px of ${height} to read`]); }
  if (sum > MOST_JUMP) found.push(['jump', `${sum.toFixed(2)}, ${jumps.sort((a, b) => b[0] - a[0])[0][1]}`]);
  return found;
}

if (SELF) {
  const html = (body, late = '') => `<!doctype html><meta name=viewport content="width=device-width"><style>*{box-sizing:border-box;margin:0}body{font:16px sans-serif}button{width:60px;height:48px}</style><body>${body}<script>${late}</script>`;
  const LIST = '<div data-testid=community-posts style="overflow:auto;flex:1;min-height:0"><p style="height:2000px">x</p></div><form><textarea style="height:48px"></textarea></form>';
  const CASES = [
    ['covered', '390x844', html('<button>Send</button><div style="position:absolute;inset:0 auto auto 0;width:80px;height:60px;background:#eee"></div>')],
    ['outside', '390x844', html('<div style="overflow:hidden;width:100vw"><button style="margin-left:360px">Send</button></div>')],
    ['finger', '390x844', html('<div style="padding:60px"><button style="width:32px;height:32px">x</button></div>')],
    ['room', '390x508k', html(`<div style="height:100vh;display:flex;flex-direction:column"><header style="height:420px">x</header>${LIST}</div>`), READ_AND_WRITE['h-open']],
    ['jump', '390x844', html('<div id=a></div><p style="height:300px;background:#ccc">text</p><p>more</p>', 'setTimeout(()=>{document.getElementById("a").style.height="300px"},900)')],
    // What must not be called a fault
    [null, '390x844', html('<div style="padding:60px"><button style="width:32px;height:32px;position:relative">x<i style="position:absolute;inset:-9px"></i></button></div>')],
    [null, '390x844', html('<button style="margin:20px">Send</button><div role=dialog style="position:fixed;inset:0;background:#fff">sheet</div>')],
    [null, '390x844', html('<div style="overflow-x:auto;width:100vw;white-space:nowrap"><button style="margin-left:360px">a</button><button>b</button></div>')],
    [null, '390x508k', html(`<div style="height:100vh;display:flex;flex-direction:column"><header style="height:60px">x</header>${LIST}</div>`), READ_AND_WRITE['h-open']],
  ];
  let wrong = 0;
  for (const [want, size, page, reads] of CASES) {
    const found = await open(size, async (p, how) => { await p.route('http://self.test/', (r) => r.fulfill({ contentType: 'text/html', body: page })); await p.goto('http://self.test/'); await p.waitForTimeout(1_800); return measure(p, how, reads); });
    const kinds = [...new Set(found.map(([k]) => k))], ok = want ? kinds.join() === want : !kinds.length;
    if (!ok) wrong++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${want ?? 'nothing'}: ${JSON.stringify(found)}`);
  }
  await browser.close(); process.exit(wrong ? 1 : 0);
}

if (OUT) fs.mkdirSync(OUT, { recursive: true });
const names = Object.keys(PAGES).filter((n) => !ONLY || ONLY.split(',').includes(n)), jobs = SIZES.flatMap((s) => names.map((n) => [n, s]));
const rows = []; let left = 0;
await Promise.all(Array.from({ length: Number(process.env.AT_ONCE || 3) }, async () => {
  for (let job; (job = jobs.shift());) {
    const [n, size] = job;
    await open(size, async (page, how) => {
      // Only this server: what others would answer is not what is looked at. Said healthy, so no notice of maintenance covers the chat.
      await page.route((u) => u.hostname !== new URL(BASE).hostname, (r) => r.abort());
      await page.route('**/api/status/summary?lite=1', (r) => r.fulfill({ json: { overall: 'operational', maintenance: { on: false, reason: null }, build: { commit: null, uptimeMinutes: 1 }, checkedAt: new Date().toISOString() } }));
      // With SESSION, as somebody who is in: without it /scan, /support and nine more only show the page to sign in.
      await signedIn(page.context(), BASE);
      await page.goto(BASE + PAGES[n], { waitUntil: 'load', timeout: 45_000 });
      if (READ_AND_WRITE[n]) await page.locator(`${READ_AND_WRITE[n][0]} li`).first().waitFor({ timeout: 15_000 }).catch(() => {});
      await page.waitForTimeout(Number(process.env.WAIT || 1_500));
      const found = await measure(page, how, READ_AND_WRITE[n]);
      const now = found.filter(([k, what]) => { const known = LEFT.some(([a, b, c, d]) => (a === '*' || a === n) && (b === '*' || b === size) && c === k && d.test(what)); if (known) left++; return !known; });
      for (const [k, what] of now) rows.push({ screen: n, size, measure: k, what });
      if (OUT && now.length) await page.screenshot({ path: `${OUT}/${n}-${size}.png` });
    }).catch((e) => rows.push({ screen: n, size, measure: 'open', what: String(e.message).split('\n')[0].slice(0, 100) }));
  }
}));
await browser.close();
const by = new Map(); for (const r of rows) { const k = `${r.measure}: ${r.what.replace(/, (left|right|above|below)$/, '')}`; by.set(k, [...(by.get(k) ?? []), `${r.screen} ${r.size}`]); }
for (const [k, where] of [...by].sort((a, b) => a[0].localeCompare(b[0]))) console.log(`${k}   [${where.length}] ${where.slice(0, 4).join(', ')}`);
if (OUT) fs.writeFileSync(`${OUT}/alcance.json`, JSON.stringify(rows, null, 1));
console.log(`${names.length} screens, ${SIZES.length} sizes, ${engine}: ${rows.length} to look at (${by.size} causes)${left ? `, ${left} known` : ''}`);
process.exit(rows.length ? 1 : 0);
