// scripts/ui/guess-me.mjs: two people play Guess me (docs/product/guess.md) with the buttons they would press: from a link on
// /guess, with no network, and inside a conversation (the harness of ChatListHarness, with the real bubble, card and sheet).
//   node scripts/ui/guess-me.mjs <baseUrl> <outDir>
//   It needs a production build with NEXT_PUBLIC_E2E_HARNESS=1. With a host such as http://guess.localhost:3100 it also closes the
//   browser's network and opens the page again: on plain localhost the app keeps no service worker.
// What this does not prove: real phones, X, WhatsApp, and a message through XMTP.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const base = process.argv[2] || 'http://localhost:3100', out = process.argv[3] || 'guess-shots';
const pw = await import(process.env.PLAYWRIGHT || 'playwright');
const chromium = (pw.chromium ?? pw.default.chromium);
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--no-sandbox'] });
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };
const errors = [];

async function person(name, o = {}) {
  const c = await browser.newContext({ ...PHONE, locale: 'es-ES', permissions: ['clipboard-read', 'clipboard-write'], ...o });
  // The language as a cookie too: the worker that keeps the page asks for it without Playwright's locale.
  await c.addCookies([{ name: 'hl_locale', value: (o.locale ?? 'es-ES').slice(0, 2), url: base }]);
  const p = await c.newPage();
  // The harness screens of /chat already gave the notice of the inline script before this game (28 Dec 2026); /chat and /guess do not.
  p.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_|inline script violates/.test(m.text())) errors.push(`${name}: ${m.text().slice(0, 300)}`); });
  return p;
}
const shot = (p, n, o = {}) => p.screenshot({ path: path.join(out, `${n}.png`), ...o });
const view = (p, v) => p.waitForSelector(`[data-testid="guess"][data-view="${v}"]`, { timeout: 30_000 });
const pickAll = async (p, five) => { await view(p, 'pick'); for (const n of five) { await p.locator('[data-testid="guess-pick"] button').nth(n).click(); await p.waitForTimeout(60); } };
const guessAll = async (p, five, during) => {
  await view(p, 'guess');
  for (const [i, n] of five.entries()) {
    await p.locator('[data-testid="guess-board"] button:not([disabled])').nth(n).click();
    if (i === 3 && during) { await p.waitForTimeout(250); await shot(p, during); }
    await p.waitForTimeout(1150);
  }
};
const clip = (p) => p.evaluate(() => navigator.clipboard.readText());
const inBase = (link) => link.replace('https://ledgerchat.org', base);
const wide = async (p, what) => { const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert.ok(over <= 0, `${what} is ${over}px wider than the screen`); };

// ── From a link ───────────────────────────────────────────────────────────
const ana = await person('Ana');
await ana.goto(`${base}/guess`, { waitUntil: 'load', timeout: 120_000 });
await view(ana, 'pick'); await wide(ana, '/guess'); await shot(ana, '01-pick');
await pickAll(ana, [0, 1, 2, 3, 0]);
await view(ana, 'ready'); await ana.fill('#guess-name', 'Ana'); await shot(ana, '02-ready', { fullPage: true });
await ana.getByRole('button', { name: 'Copiar enlace' }).click();
const link = await clip(ana);
assert.match(link, /^https:\/\/ledgerchat\.org\/guess#m[a-z2-7]+$/);
const post = new URL(await ana.getByRole('link', { name: 'Publicar en X' }).getAttribute('href')).searchParams.get('text');
assert.ok(post.endsWith(link) && post.includes('⬛⬛⬛⬛⬛'), post);

const luis = await person('Luis');
await luis.goto(inBase(link), { waitUntil: 'load', timeout: 120_000 });
await guessAll(luis, [0, 1, 2, 0, 0], '03-guess');
await view(luis, 'done'); await shot(luis, '04-done', { fullPage: true });
assert.match(await luis.locator('[data-testid="guess"]').innerText(), /4 de 5[\s\S]*Sabes cómo piensa Ana/);
await luis.getByRole('button', { name: 'Ver la imagen' }).click();
await luis.waitForSelector('[data-testid="guess"] img'); await shot(luis, '05-picture', { fullPage: true });
await luis.getByRole('button', { name: 'Ahora, las tuyas' }).click();
await pickAll(luis, [3, 3, 1, 1, 2]);
await view(luis, 'done'); await luis.fill('#guess-name', 'Luis');
await luis.getByRole('button', { name: /Copiar tu respuesta/ }).click();
const reply = await clip(luis);

// With no network from here on, for Ana. On a host that keeps the page, it is opened again from nothing.
const keeps = !/^https?:\/\/(localhost|127\.)/.test(base);
if (keeps) for (let n = 0; !(await ana.evaluate(async () => !!(await caches.match('/guess')) && !!navigator.serviceWorker.controller)); n++) { assert.ok(n < 60, 'the page was not kept'); await ana.waitForTimeout(500); }
await ana.context().setOffline(true);
if (keeps) { await ana.goto(`${base}/guess`, { waitUntil: 'load' }); await view(ana, 'ready'); }
await ana.getByRole('button', { name: 'Tengo un enlace' }).click();
await ana.fill('#guess-link', reply); await ana.getByRole('button', { name: 'Abrir', exact: true }).click();
await view(ana, 'about'); await shot(ana, '06-about', { fullPage: true });
await ana.getByRole('button', { name: /Ahora adivina las cinco de Luis/ }).click();
await guessAll(ana, [3, 3, 1, 1, 2]);
await view(ana, 'done'); await ana.waitForTimeout(700); await shot(ana, '07-five-of-five', { fullPage: true });
const kept = await ana.evaluate(() => JSON.parse(localStorage.getItem('ledger_guess_v1')).people);
assert.deepEqual(kept, { 'n:luis': { name: 'Luis', me: [4, 5], them: [5, 5] } });
// A link of one's own, one that is broken, and one more turn at the same person.
const say = async (p, text) => { await p.evaluate(() => { location.hash = ''; }); await p.waitForTimeout(150); await p.evaluate((x) => { location.hash = x; }, text); await p.waitForTimeout(300); return p.locator('[data-testid="guess"]').innerText(); };
assert.match(await say(ana, link.split('#')[1]), /Estas cinco son las tuyas/);
assert.match(await say(ana, 'mabc'), /no es de Adivíname/);
assert.match(await say(luis, link.split('#')[1]), /Cuenta la primera vez/);

// ── In a chat ─────────────────────────────────────────────────────────────
const marta = await person('Marta');
await marta.goto(`${base}/chat?e2e=conversation&state=guess`, { waitUntil: 'load', timeout: 180_000 });
const cards = marta.locator('[data-testid="guess-card"]');
await cards.first().waitFor({ timeout: 90_000 }); await shot(marta, '10-chat-card');
await cards.first().getByRole('button', { name: 'Adivinar' }).click();
await guessAll(marta, [0, 1, 2, 0, 1], '11-chat-sheet');
await view(marta, 'done'); await marta.waitForTimeout(400); await shot(marta, '12-chat-done');
assert.ok(!(await marta.getByRole('link', { name: 'Publicar en X' }).getAttribute('href')).includes('#m'), 'a post from a chat carried the picks of the other person');
await marta.getByRole('button', { name: 'Ahora, las tuyas' }).click();
await pickAll(marta, [1, 1, 1, 1, 1]);
await marta.getByTestId('guess-answer').click();
await marta.waitForSelector('[data-testid="guess"]', { state: 'detached' });
assert.equal(await cards.count(), 2);
assert.deepEqual(await cards.evaluateAll((x) => x.map((e) => e.dataset.state)), ['tried', 'answer']);
await marta.waitForTimeout(400); await shot(marta, '13-chat-answer'); await wide(marta, 'the conversation');

const list = await person('List');
await list.goto(`${base}/chat?e2e=chatlist&state=guess`, { waitUntil: 'load', timeout: 180_000 });
await list.getByTestId('guess-row').waitFor({ timeout: 90_000 }); await shot(list, '20-list');
await list.getByTestId('guess-row').click();
await pickAll(list, [0, 0, 0, 0, 0]); await view(list, 'ready'); await list.waitForTimeout(300); await shot(list, '21-list-sheet');
await list.getByTestId('guess-send').click(); await list.getByTestId('forward-sheet').waitFor(); await list.waitForTimeout(400); await shot(list, '22-choose-chat');

for (const [n, viewport] of [['30-desktop', { width: 1366, height: 768 }], ['31-small', { width: 320, height: 640 }]]) {
  const p = await person(n, { viewport, isMobile: false, hasTouch: false });
  await p.goto(`${base}/guess`, { waitUntil: 'load' }); await view(p, 'pick'); await wide(p, n); await shot(p, n);
}
const foreign = await person('foreign', { locale: 'ru-RU' });
await foreign.goto(`${base}/guess`, { waitUntil: 'load' }); await view(foreign, 'pick'); await shot(foreign, '32-russian');

await browser.close();
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log(`ok: a link, an answer, no network${keeps ? ' (opened again without it)' : ''}, the chat and the list`);
