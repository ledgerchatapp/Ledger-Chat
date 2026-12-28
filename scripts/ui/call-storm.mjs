// scripts/ui/call-storm.mjs: two people do anything, in any order, with any network, and after each thing the two
// screens must tell the same call (scripts/ui/calls-two-person.mjs with STORM). 26 Dec 2026.
//
//   STORM=40 SEED=1 node scripts/ui/calls-two-person.mjs http://localhost:3100 <outDir>
//   STORM=1 SEED=17 ...      the same story again: the seed is the story (the moments of the browser are its own)
//
// The situations of the bench are the ones somebody thought of. Here nobody chooses: STEPS things picked by the seed
// among those that a person could do with what is on the screen, and what a network does by itself. Then, always:
//   - both are in the call, or neither is (a recovery has its 25 s);
//   - in a call, each hears the other;
//   - out of it, no microphone, camera or connection is left open;
//   - and at the end a new call can be placed and answered.
import fs from 'node:fs';
import path from 'node:path';

const STEPS = Number(process.env.STEPS || 12);
/** mulberry32 */
const dice = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

const IN = /<call-screen>.*TIME/; const RINGS = /<incoming>/; const CALLS = /<outgoing>/;
const stateOf = (words) => (IN.test(words) ? 'talking' : RINGS.test(words) ? 'ringing' : CALLS.test(words) ? 'calling' : /<call-screen>/.test(words) ? 'joining' : 'free');

const held = (p) => p.evaluate(() => ({ tracks: window.__tracks.filter((t) => t.readyState === 'live').map((t) => t.kind), links: window.__pcs.filter((x) => x.connectionState === 'connected' || x.connectionState === 'connecting').length }));

export async function storm(h, seed, { ana, bruno }) {
  const random = dice(seed); const pick = (list) => list[Math.floor(random() * list.length)]; const people = { ana, bruno }; const story = [];
  const other = (n) => (n === 'ana' ? 'bruno' : 'ana'); const now = async () => ({ ana: stateOf(await h.last(ana)), bruno: stateOf(await h.last(bruno)) });
  let rough = false; // the network was touched: more time to agree
  const quiet = () => { for (const n of ['ana', 'bruno']) h.road[n].use(null); };

  /** Both tell the same call. Null when they do, or what is wrong. */
  const wrong = async () => {
    const s = await now();
    if (s.ana === 'talking' && s.bruno === 'talking') {
      for (const n of ['ana', 'bruno']) { const got = await h.arrives(people[n], 900); if (got.packets < 8) return `${n} is in the call and hears nothing`; }
      return null;
    }
    if (s.ana === 'free' && s.bruno === 'free') {
      for (const n of ['ana', 'bruno']) { const x = await held(people[n]); if (x.tracks.length || x.links) return `${n} is out of the call with ${x.tracks.join(' and ') || 'nothing'} open and ${x.links} connections`; }
      return null;
    }
    if ((s.ana === 'calling' && s.bruno === 'ringing') || (s.bruno === 'calling' && s.ana === 'ringing')) return null;
    return `ana ${s.ana}, bruno ${s.bruno}`;
  };
  const agree = async (ms) => {
    let why = await wrong(); const from = Date.now();
    while (why && Date.now() - from < ms) { await ana.waitForTimeout(250); why = await wrong(); }
    return why && `${why} (${await h.last(ana).then((x) => x.slice(0, 80))} | ${await h.last(bruno).then((x) => x.slice(0, 80))})`;
  };

  const tapAnswer = (n) => people[n].locator('[data-kind="incoming"]').getByRole('button', { name: /Answer/ }).first().click({ timeout: 1500 }).catch(() => {});
  const tapDecline = (n) => people[n].locator('[data-kind="incoming"]').getByRole('button', { name: 'Decline', exact: true }).first().click({ timeout: 1500 }).catch(() => {});
  const tapCancel = (n) => people[n].locator('[data-kind="outgoing"]').getByRole('button', { name: /Cancel/ }).click({ timeout: 1500 }).catch(() => {});
  const hang = (n) => h.press(people[n], 'End call').catch(() => {});
  const net = {
    'loses every path': async () => { await h.losePath(); },
    'loses the server': async (n) => { await h.dropLine(n); },
    'has a server that does not hear': async (n) => { h.deafen(n); },
    'goes to a bad road': async (n) => { h.road[n].use(h.PROFILES[pick(['P5', 'P6', 'P4'])]); },
    'comes back to a good road': async (n) => { h.road[n].use(null); },
    'loses the server and every path': async (n) => { await h.dropLine(n); await h.losePath(); },
  };
  const can = (s) => {
    const list = [];
    if (s.ana === 'free' && s.bruno === 'free') for (const n of ['ana', 'bruno']) list.push([`${n} calls`, async () => { await h.clean(people); await h.dial(people[n], pick(['audio', 'video'])); }], [`${n} calls`, async () => { await h.clean(people); await h.dial(people[n], 'audio'); }]);
    if (s.ana === 'free' && s.bruno === 'free') list.push(['both call', async () => { await h.clean(people); const k = pick(['audio', 'video']); const apart = Math.floor(random() * 900); await Promise.all([h.dial(ana, k), bruno.waitForTimeout(apart).then(() => h.dial(bruno, k).catch(() => {}))]); }]);
    for (const n of ['ana', 'bruno']) {
      const o = other(n);
      if (s[n] === 'ringing') list.push([`${n} answers`, () => tapAnswer(n)], [`${n} answers`, () => tapAnswer(n)], [`${n} answers`, () => tapAnswer(n)], [`${n} declines`, () => tapDecline(n)], [`${n} answers while ${o} cancels`, () => Promise.all([tapAnswer(n), tapCancel(o)])]);
      if (s[n] === 'calling') list.push([`${n} cancels`, () => tapCancel(n)]);
      if (s[n] === 'talking' || s[n] === 'joining') list.push([`${n} hangs up`, () => hang(n)]);
      if (s[n] === 'talking') list.push([`${n} touches the microphone`, async () => { const b = people[n].locator('[data-testid="call-screen"] button[aria-label="Mute"], [data-testid="call-screen"] button[aria-label="Unmute"]').first(); await h.showControls(people[n]); await b.tap({ timeout: 1500 }).catch(() => {}); }],
        [`${n} touches the camera`, async () => { const b = people[n].locator('[data-testid="call-screen"] button[aria-label="Turn camera on"], [data-testid="call-screen"] button[aria-label="Turn camera off"]').first(); await h.showControls(people[n]); await b.tap({ timeout: 1500 }).catch(() => {}); }]);
      if (s[n] !== 'free') for (const k of Object.keys(net)) list.push([`${n} ${k}`, async () => { rough = true; await net[k](n); }]);
    }
    if (s.ana === 'talking' && s.bruno === 'talking') list.push(['both hang up', () => Promise.all([hang('ana'), hang('bruno')])]);
    return list;
  };

  const at = Date.now(); let fault = null;
  for (let i = 0; i < STEPS && !fault; i++) {
    const list = can(await now()); if (!list.length) { await ana.waitForTimeout(500); continue; }
    const [name, act] = pick(list); story.push(`${((Date.now() - at) / 1000).toFixed(1)}s ${name}`);
    // The screen can change under the finger: a call that comes in covers the button somebody was about to press.
    for (const p of [ana, bruno]) p.setDefaultTimeout(4000);
    const missed = await act().then(() => null, (e) => (/<[^\n]*(?:intercepts pointer events|not (?:visible|enabled|stable))[^\n]*/.exec(String(e))?.[0] ?? String(e).split('\n')[0]).slice(0, 300));
    for (const p of [ana, bruno]) p.setDefaultTimeout(30_000);
    if (missed) {
      const s = await now();
      if (s.ana === 'free' && s.bruno === 'free') { fault = `the button does not take the press: ${missed}`; story.push(`   ${fault}`); for (const n of ['ana', 'bruno']) await people[n].screenshot({ path: path.join(process.argv[3] || '.', `storm-${seed}-${n}.png`) }).catch(() => {}); break; }
      story.push('   (something else was on the screen by then)');
    }
    // Often the next thing comes before the last one has ended.
    if (random() < 0.45) { await ana.waitForTimeout(Math.floor(random() * 1500)); continue; }
    fault = await agree(rough ? 45_000 : 12_000); if (!rough) await ana.waitForTimeout(Math.floor(random() * 1200));
    if (fault) story.push(`   ${fault}`);
  }
  if (!fault) { quiet(); fault = await agree(45_000); if (fault) story.push(`   at the end: ${fault}`); }
  if (!fault) {
    for (const n of ['ana', 'bruno']) if ((await now())[n] !== 'free') await (['ringing'].includes((await now())[n]) ? tapDecline(n) : (await now())[n] === 'calling' ? tapCancel(n) : hang(n));
    fault = await agree(12_000);
    if (!fault) { await h.clean(people); fault = await h.connected(ana, bruno, 'audio').then(() => agree(12_000), (e) => `a new call does not go through: ${String(e).split('\n')[0].slice(0, 200)}`); }
    if (fault) story.push(`   afterwards: ${fault}`);
  }
  quiet();
  return { ok: !fault, seed, at, why: fault ?? `${story.length} things in ${Math.round((Date.now() - at) / 1000)} s`, story };
}
export const keep = (dir, all) => fs.writeFileSync(path.join(dir, 'storm.json'), JSON.stringify(all, null, 1));
