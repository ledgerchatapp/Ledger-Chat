/**
 * scripts/perf/chat-speed.mjs: how fast the real chat feels, to the person (31 Dec 2026, VEL-01 of PROMPT_2_UNIFICADO.md).
 *
 * The harnesses draw pieces of the chat and none draws the chat (LedgerChatV2), so what perf-baseline.yml counted «while typing» was never the
 * chat. Here two people are already in it, on a server of one's own, with its database and its engine: scripts/selfhost/two-people.mjs calls
 * this with SPEED=1. Ben is on a phone: his processor goes four times slower while he is measured. Ana is on a computer.
 *
 * Everything is what a person would time with a clock: from the touch to what they see. The goals are in Part 6.6 of the prompt; what fails a
 * change is perf/chat-budgets.json, which is what was measured on GitHub and a margin, and only goes down.
 */
import fs from 'node:fs';

const quantile = (xs, q) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.ceil(q * s.length) - 1)] : null; };
const round = (n) => (n === null ? null : Math.round(n * 10) / 10);

/** In the page: what the browser itself says about each key, each long stop and each jump. */
const watch = () => {
  window.__speed = { keys: [], stops: [], jumps: 0 };
  const on = (type, f, more = {}) => { try { new PerformanceObserver((l) => l.getEntries().forEach(f)).observe({ type, ...more }); } catch { /* not in this browser */ } };
  on('event', (e) => { if (/^(keydown|input|beforeinput)$/.test(e.name)) window.__speed.keys.push(e.duration); }, { durationThreshold: 16 });
  on('longtask', (e) => window.__speed.stops.push(e.duration));
  on('layout-shift', (e) => { if (!e.hadRecentInput) window.__speed.jumps += e.value; });
};
const reset = (p) => p.page.evaluate(() => { window.__speed.keys = []; window.__speed.stops = []; window.__speed.jumps = 0; });
const said = (p) => p.page.evaluate(() => window.__speed);

/** Milliseconds from `act` until something that matches is painted. The clock is the page's, so what the driver takes does not count. */
async function untilSeen(p, act, selector, text) {
  await p.page.evaluate(([sel, words]) => {
    window.__seen = new Promise((ok) => {
      const there = () => [...document.querySelectorAll(sel)].some((e) => (!words || e.textContent.includes(words)) && e.checkVisibility());
      const from = { at: 0 }; const start = () => { from.at ||= performance.now(); };
      for (const t of ['pointerdown', 'keydown']) window.addEventListener(t, start, { capture: true, once: true });
      const look = () => (from.at && there() ? requestAnimationFrame(() => ok(performance.now() - from.at)) : requestAnimationFrame(look));
      look();
    });
  }, [selector, text ?? null]);
  await act();
  return p.page.evaluate(() => Promise.race([window.__seen, new Promise((ok) => setTimeout(() => ok(null), 20_000))]));
}

/** Frames while the list goes up and down, as a finger or a wheel does it. */
const scroll = (p) => p.page.evaluate(async () => {
  const list = [...document.querySelectorAll('*')].filter((e) => /(auto|scroll)/.test(getComputedStyle(e).overflowY) && e.querySelector('[id^="msg-"]')).at(-1);
  if (!list) return null;
  const frames = []; let last = performance.now();
  for (let i = 0; i < 120; i++) {
    list.scrollTop += i % 60 < 30 ? -90 : 90;
    await new Promise((ok) => requestAnimationFrame(ok));
    const now = performance.now(); frames.push(now - last); last = now;
  }
  return Math.max(...frames.slice(2));
});

export async function chatSpeed({ ana, ben, base, box, send, check, out }) {
  const rows = {};
  for (const p of [ana, ben]) {
    const me = p === ana ? 'computer' : 'phone', cdp = await p.page.context().newCDPSession(p.page), other = p === ana ? ben : ana;
    await p.page.context().addInitScript(watch);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: p === ben ? 4 : 1 });
    const it = {}, into = (k, xs) => { it[k] = { half: round(quantile(xs, 0.5)), slowest: round(quantile(xs, 0.95)), n: xs.length }; };

    // Opening the app of somebody who already has a chat: from the address to the row of the other person.
    const opens = [], jumps = [];
    for (let i = 0; i < 5; i++) {
      await p.page.goto(`${base}/chat`, { waitUntil: 'commit' });
      // Its own loop and not waitForFunction: some versions of Playwright make that one with eval, which the page does not allow.
      opens.push(await p.page.evaluate(() => new Promise((ok) => { const look = () => (document.querySelector('.hl-row') ? requestAnimationFrame(() => ok(performance.now())) : requestAnimationFrame(look)); look(); setTimeout(() => ok(null), 60_000); })));
      await p.page.waitForTimeout(3_000); jumps.push((await said(p)).jumps);
    }
    into('open the app and see the chats, ms', opens.filter((x) => x !== null)); into('what jumps while it opens', jumps.map((x) => x * 100));

    const talks = [];
    for (let i = 0; i < 5; i++) {
      talks.push(await untilSeen(p, () => p.page.locator('.hl-row').first().click(), '[id^="msg-"]'));
      if (i < 4) { await p.page.goto(`${base}/chat`, { waitUntil: 'commit' }); await p.page.locator('.hl-row').first().waitFor({ timeout: 60_000 }); await p.page.waitForTimeout(2_500); }
    }
    into('open a chat and see its messages, ms', talks.filter((x) => x !== null));

    await box(p).waitFor({ timeout: 60_000 }); await box(p).click(); await p.page.waitForTimeout(1_500); await reset(p);
    await box(p).pressSequentially('forty letters, one behind the other, ok.', { delay: 70 }); await p.page.waitForTimeout(800);
    const typed = await said(p);
    // The browser gives only what takes 16 ms or more: a key that is not there was faster than that.
    into('from the key to the letter, ms', [...typed.keys, ...Array(Math.max(0, 80 - typed.keys.length)).fill(8)]);
    it['longest stop while typing, ms'] = { slowest: round(Math.max(0, ...typed.stops)), n: typed.stops.length };
    await box(p).fill('');

    const mine = [], theirs = [];
    for (let i = 0; i < 6; i++) {
      const text = `${me} ${i} ${Date.now().toString(36)}`;
      await box(p).fill(text); await p.page.waitForTimeout(2_200); // the app holds back whoever sends more than five in ten seconds
      const seen = other.page.evaluate((w) => new Promise((ok) => { const look = () => ([...document.querySelectorAll('[id^="msg-"]')].some((e) => e.textContent.includes(w)) ? requestAnimationFrame(() => ok(Date.now())) : requestAnimationFrame(look)); look(); setTimeout(() => ok(null), 20_000); }), text);
      const at = Date.now(); mine.push(await untilSeen(p, () => send(p), '[id^="msg-"]', text));
      const there = await seen; if (there) theirs.push(there - at);
    }
    into('from «send» to one\'s own bubble, ms', mine.filter((x) => x !== null)); into('until the other person sees it, ms', theirs);
    it['longest frame while scrolling, ms'] = { slowest: round(await scroll(p)), n: 120 };
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 }); await cdp.detach();
    rows[me] = it;
  }
  fs.writeFileSync(`${out}/speed.json`, JSON.stringify(rows, null, 1));
  const table = ['', '| How fast it feels | Computer, half · slowest | Phone, half · slowest |', '|---|---:|---:|'];
  const cell = (x) => (x ? `${x.half !== undefined ? `${x.half} · ` : ''}${x.slowest}` : '');
  for (const k of Object.keys(rows.computer)) table.push(`| ${k} | ${cell(rows.computer[k])} | ${cell(rows.phone[k])} |`);
  console.log(table.join('\n') + '\n');

  const most = JSON.parse(fs.readFileSync(new URL('../../perf/chat-budgets.json', import.meta.url), 'utf8')).most;
  for (const [who, limits] of Object.entries(most)) for (const [k, limit] of Object.entries(limits)) {
    const got = rows[who]?.[k]?.slowest;
    check(`${who}: ${k}, ${limit} at most`, typeof got === 'number' && got <= limit, String(got));
  }
}
