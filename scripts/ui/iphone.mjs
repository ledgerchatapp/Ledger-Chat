/**
 * scripts/ui/iphone.mjs: what an iPhone does and Chromium does not (1 January 2027). The operator sent two pictures of his: a sheet under the
 * header and the tab bar, and a conversation with 75 px of nothing over the keyboard. No check saw either, because none had what an iPhone has:
 *
 *   keyboard  the page keeps its height and only what is seen gets shorter, and goes down in it (visualViewport). Fails when what is written
 *             in, or a button of the same screen, is out of what is seen, when something covers it, or when more than 24 points are left
 *             between the field of a conversation and the keys
 *   layer     each list that scrolls has a layer of its own, so what opens inside it does not get out. It is put in every screen here
 *   cut       a control that is cut by something that does not scroll: nothing brings it back («New community», on a low screen)
 *
 *   NEXT_PUBLIC_E2E_HARNESS=1 npx next build && npx next start -p 3100 &   node scripts/ui/iphone.mjs http://localhost:3100 [es,de] [words of the path]
 * PLAYWRIGHT=/path/to/playwright-core, CHROME=/path/to/chrome. It is an imitation: a real iPhone has the last word.
 */
const lib = await import(process.env.PLAYWRIGHT || 'playwright-core'), { chromium } = lib.chromium ? lib : lib.default;
const base = process.argv[2] || 'http://localhost:3100', languages = (process.argv[3] || 'es').split(','), only = new RegExp(process.argv[4] || '.');
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';
const chat = (e, key, names) => names.map((n) => `/chat?e2e=${e}&${key}=${n}`);
const WRITE = ['/chat?e2e=conversation', '/chat?e2e=chatlist', ...chat('chatlist', 'state', ['new-chat', 'folder-edit']), ...chat('communities', 'view', ['open', 'reader']),
  ...chat('conversation', 'sheet', ['report', 'share-contact', 'article-editor', 'forward', 'contact', 'saved', 'schedule']), '/chat?e2e=settings', '/chat?e2e=brand&scene=composer'];
const ALL = [...chat('conversation', 'sheet', ['ask-agent', 'burn', 'safety', 'saved', 'schedule', 'search', 'notes', 'contact', 'files', 'links', 'report', 'report-account', 'revoke', 'call-incoming', 'call-outgoing', 'call-live', 'meeting', 'call-ended', 'call-failed', 'backup', 'restore', 'aztec-node', 'relay', 'muted', 'notify-exceptions', 'export-chat', 'forward', 'contact-card', 'share-contact', 'article', 'article-editor', 'thread', 'mine', 'passport', 'pay']),
  ...chat('chatlist', 'state', ['', 'empty', 'archived', 'contacts', 'scan', 'stories', 'in-common', 'select', 'folders', 'folder-edit', 'new-device', 'new-device-partial', 'new-chat', 'guess']), ...chat('conversation', 'state', ['media', 'viewer', 'devices', 'story', 'guess']),
  ...chat('communities', 'view', ['open', 'reader', 'channels', 'manage', 'members', 'member', 'mute', 'mute-list', 'rules', 'transfer', 'legacy', 'archived']), ...chat('group', 'view', ['info', 'permissions', 'add', 'call']),
  ...chat('brand', 'scene', ['human', 'incoming', 'incomingvideo', 'outgoing', 'audio', 'pin', 'onboarding', 'picker', 'stickers', 'callstab', 'updates', 'composer', 'devices', 'phonelink']), '/chat?e2e=settings', '/chat?e2e=support', '/connect?e2e=connect'];
/** The letters of the phone (17 is the normal size), and what is seen of the page: an installed app, and Safari between its bars. */
const PHONES = [{ letters: 17, width: 390, height: 797, covers: 402 }, { letters: 23, width: 390, height: 643, covers: 307 }]; // in Safari the keyboard is over its bar too
const WENT_UP = 46; // points: how far iOS moves the page when it opens

/** In the page, before anything: the text size of the phone, and a visualViewport that the keyboard shortens. */
const pretend = (letters) => {
  const style = window.getComputedStyle; window.getComputedStyle = (e, p) => (e.tagName === 'I' && e.parentNode === document.documentElement ? { fontSize: `${letters}px` } : style(e, p));
  const real = window.visualViewport, heard = []; let keys = null;
  const vv = { get width() { return real.width; }, get height() { return keys ? real.height - keys.covers / real.scale : real.height; }, get offsetTop() { return keys ? keys.up / real.scale : 0; }, get scale() { return real.scale; }, offsetLeft: 0, pageLeft: 0, pageTop: 0,
    addEventListener: (t, f, o) => { heard.push(f); real.addEventListener(t, f, o); }, removeEventListener: (t, f) => { heard.splice(heard.indexOf(f), 1); real.removeEventListener(t, f); } };
  Object.defineProperty(window, 'visualViewport', { get: () => vv, configurable: true });
  window.__keys = (k) => { keys = k; for (const f of [...heard]) f(new Event('resize')); };
};
const name = `((e) => (e.getAttribute('aria-label') || e.innerText || e.placeholder || e.tagName).replace(/\\s+/g, ' ').trim().slice(0, 40))`;
const lookKeyboard = (nameOf) => {
  const say = eval(nameOf), R = (e) => e.getBoundingClientRect(), vv = window.visualViewport, top = vv.offsetTop, end = top + vv.height, bad = [];
  if (!document.documentElement.classList.contains('hl-kb-open')) return ['the page does not know that the keyboard is open'];
  const dialog = [...document.querySelectorAll('[role=dialog],[data-private-notes]')].filter((e) => e.checkVisibility()).pop(), root = dialog || document.querySelector('[data-chat-root]') || document.body;
  for (const e of root.querySelectorAll('button,a[href],input,textarea,h1,h2')) {
    if (!e.checkVisibility() || e.closest('[data-hl-dock],[data-chat-filters],[aria-hidden=true],[data-swipe-actions]')) continue;
    const r = R(e), x = r.left + r.width / 2, y = r.top + r.height / 2; if (r.width < 3) continue;
    let list = e.parentElement; while (list && !/auto|scroll/.test(getComputedStyle(list).overflowY)) list = list.parentElement;
    if (list && list !== document.body && (y < R(list).top || y > R(list).bottom)) continue; // it scrolls
    if (y < top || y > end) bad.push(`out of what is seen: «${say(e)}»`);
  }
  const field = !dialog && document.querySelector('.hl-composer-dock .lg-composer'), left = field && Math.round((end - R(field).bottom) * vv.scale);
  if (left > 24) bad.push(`${left} points of nothing between the field and the keys`);
  return [...new Set(bad)];
};
const lookCut = (nameOf) => {
  const say = eval(nameOf), bad = [], dialog = [...document.querySelectorAll('[role=dialog],[role=alertdialog]')].filter((e) => e.checkVisibility()).pop();
  for (const e of (dialog || document).querySelectorAll('button,a[href],input:not([type=hidden]),textarea,select,[role=switch],[role=menuitem]')) {
    if (!e.checkVisibility() || e.closest('[aria-hidden=true],[inert],[data-chat-filters]')) continue;
    const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; if (r.width < 4 || r.height < 4) continue;
    for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) {
      const s = getComputedStyle(a), z = a.getBoundingClientRect();
      if ((/auto|scroll/.test(s.overflowY) && a.scrollHeight > a.clientHeight) || (/auto|scroll/.test(s.overflowX) && a.scrollWidth > a.clientWidth)) break;
      if ((/hidden|clip/.test(s.overflowY) && (y < z.top - 1 || y > z.bottom + 1)) || (/hidden|clip/.test(s.overflowX) && (x < z.left - 1 || x > z.right + 1))) { bad.push(`cut: «${say(e)}»`); break; }
      if (s.position === 'fixed') { if (y < -1 || y > innerHeight + 1) bad.push(`off the screen: «${say(e)}»`); break; }
    }
    // What opened over the screen is over the header and the tab bar.
    if (dialog && y > 0 && y < innerHeight) { const o = document.elementFromPoint(x, y); if (o && !dialog.contains(o) && o.closest('[data-hl-dock],.lg-bar')) bad.push(`under the ${o.closest('[data-hl-dock]') ? 'tab bar' : 'header'}: «${say(e)}»`); }
  }
  return [...new Set(bad)];
};

const browser = await chromium.launch({ ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}), args: ['--no-sandbox'] });
let seen = 0, out = 0;
for (const l of languages) for (const { letters, width, height, covers } of PHONES) {
  const ctx = await browser.newContext({ userAgent: UA, viewport: { width, height }, screen: { width, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block', locale: l, reducedMotion: 'reduce' });
  await ctx.addCookies([{ name: 'hl_locale', value: l, url: base }]); await ctx.addInitScript(pretend, letters);
  const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 0, bottom: 34, left: 0, right: 0 } }).catch(() => {}); // an older Chromium has none: then the rest is still looked at
  const open = async (path) => { await page.goto(base + path, { waitUntil: 'load' }); await page.addStyleTag({ content: '[class*="overflow-y-auto"],[class*="overflow-auto"]{isolation:isolate}' }); await page.waitForTimeout(1300); seen++; };
  const tell = (path, what, bad) => { for (const b of bad) { out++; console.log(`FAIL ${what} ${l} ${letters}/${width}x${height} ${path}: ${b}`); } };
  for (const path of ALL.filter((p) => only.test(p))) { await open(path); tell(path, 'cut', await page.evaluate(lookCut, name)); }
  for (const path of WRITE.filter((p) => only.test(p))) {
    await open(path);
    await page.evaluate((k) => { const q = (s) => document.querySelector(s); (q('[role=dialog] input:not([type=checkbox]),[role=dialog] textarea') || (q('[data-testid=community-posts]') && q('form textarea')) || q('.lg-composer textarea') || q('input'))?.focus({ preventScroll: true }); window.__keys(k); }, { covers, up: WENT_UP });
    await page.waitForTimeout(500); tell(path, 'keyboard', await page.evaluate(lookKeyboard, name));
  }
  await ctx.close();
}
console.log(out ? `${out} things that an iPhone would show wrong` : `ok   ${seen} screens as an iPhone shows them: nothing cut, nothing covered, and the keyboard leaves room`);
await browser.close(); process.exit(out ? 1 : 0);
