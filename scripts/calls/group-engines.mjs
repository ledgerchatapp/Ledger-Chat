// scripts/calls/group-engines.mjs: a group call between several people, in a real browser, through a real relay (27 Dec 2026)
//   npm install --no-save playwright; sudo apt-get install -y --no-install-recommends coturn
//   PEOPLE=4 node scripts/calls/group-engines.mjs            a call with picture, a shared screen, and a person who leaves
//   PEOPLE=6 ONLY=measure SECONDS=20 node scripts/calls/group-engines.mjs    only what it costs
//   ROAD=P5 PEOPLE=3 ...                                     the first person is on that network (scripts/ui/slow-link.mjs)
//   OLD=/another/checkout PEOPLE=3 ...                       the last person has the app of that folder
//   BROWSER_PATH=/usr/bin/google-chrome ...                  that browser and not the one of playwright
//
// Real: the session of the app (lib/calls/group-call-session.ts), WebRTC, the relay (coturn on this machine).
// Played: the group's messages, which this program hands from one to the others, DELAY ms later.
// Not covered: a phone, a network, the screens, Safari. Everybody shares this machine's processor, so frames per second
// say less than bitrates and sizes do.
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn, execSync } from 'node:child_process';
import { build } from 'esbuild';
import { stories, withAnOlderApp, onAWeakRoad } from './group-stories.mjs';
import { PROFILES, slowLink } from '../ui/slow-link.mjs';
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');

const PEOPLE = Number(process.env.PEOPLE || 4); const DELAY = Number(process.env.DELAY || 60); const SECONDS = Number(process.env.SECONDS || 8);
const only = (process.env.ONLY || '').split(','); const MEDIA = process.env.MEDIA || 'video';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0; const say = (ok, words) => { if (!ok) bad += 1; console.log(`${ok ? 'ok  ' : 'FAIL'} ${words}`); };

const ip = Object.values(os.networkInterfaces()).flat().find((i) => i && i.family === 'IPv4' && !i.internal)?.address || '127.0.0.1';
const PORT = 3689;
const relay = spawn('turnserver', ['-n', `--listening-port=${PORT}`, `--listening-ip=${ip}`, `--relay-ip=${ip}`, '--user=u:p', '--realm=ledger', '--lt-cred-mech', '--no-tls', '--no-dtls', '--no-cli', '--allow-loopback-peers', '--log-file=stdout', '--simple-log', `--pidfile=${path.join(os.tmpdir(), 'group-turn.pid')}`, `--userdb=${path.join(os.tmpdir(), 'group-turn.db')}`], { stdio: 'ignore' });
relay.on('error', () => { console.error('The relay did not start. Install coturn.'); process.exit(1); });
process.on('exit', () => relay.kill());

const root = path.resolve(import.meta.dirname, '../..');
/** The same page, with the calls of this folder or of another one. */
const bundle = async (from) => (await build({ entryPoints: [path.join(root, 'scripts/calls/group-page.ts')], bundle: true, write: false, format: 'iife', target: 'es2022', alias: { '@': from }, define: { 'process.env.NODE_ENV': '"production"' }, logLevel: 'error' })).outputFiles[0].text;
const pages = { '/': await bundle(root), '/old': process.env.OLD ? await bundle(path.resolve(process.env.OLD)) : '' };
const server = http.createServer((q, r) => { const [url, js] = q.url.split('?'); r.writeHead(200, { 'content-type': js ? 'text/javascript' : 'text/html' }); r.end(js ? pages[url] : `<!doctype html><meta charset=utf-8><body><script src="${url}?js"></script>`); });
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));

const browser = await chromium.launch({ executablePath: process.env.BROWSER_PATH || undefined, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream=fps=30,display-media-type=monitor', '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--disable-gpu', '--mute-audio'] });
const people = Array.from({ length: PEOPLE }, (_, i) => ({ n: i, inbox: (i + 1).toString(16).padStart(2, '0').repeat(32), page: null, in: false }));
const post = (from, content) => { for (const p of people) if (p.in && p.inbox !== from) setTimeout(() => p.page.evaluate(([f, c]) => window.person.hear(f, c), [from, content]).catch(() => {}), DELAY); };
for (const p of people) {
  const ctx = await browser.newContext(); p.page = await ctx.newPage();
  p.page.on('pageerror', (e) => { bad += 1; console.log(`FAIL page error (person ${p.n}):`, String(e).slice(0, 200)); });
  await p.page.exposeFunction('postOut', post);
  await p.page.goto(`http://localhost:${server.address().port}/${process.env.OLD && p.n === PEOPLE - 1 ? 'old' : ''}`);
}
const road = await slowLink({ host: ip, port: PORT + 1, to: PORT });
const ice = (p) => [{ urls: [`turn:${ip}:${process.env.ROAD && p.n === 0 ? PORT + 1 : PORT}?transport=udp`], username: 'u', credential: 'p' }];
const join = async (p, call = '0123456789abcdef') => { p.in = true; await p.page.evaluate((o) => window.person.start(o), { inbox: p.inbox, everyone: people.map((x) => x.inbox), media: MEDIA, ice: ice(p), call }); };
const viewOf = (p) => p.page.evaluate(() => window.person.view());
const until = async (test, ms = 20_000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await test()) return true; await wait(150); } return false; };
const inCall = () => people.filter((p) => p.in);
const allConnected = async () => { const vs = await Promise.all(inCall().map(viewOf)); return vs.every((v) => v.peers.length === inCall().length - 1 && v.peers.every((x) => x.link === 'connected')); };
const cpu = () => Number(execSync("ps -eo cputimes,args | grep -E 'chrom' | grep -v grep | awk '{s+=$1} END {print s}'").toString().trim() || 0);

/** What each person sends and gets in SECONDS. */
async function measure(name) {
  const before = await Promise.all(inCall().map((p) => p.page.evaluate(() => window.person.stats()))); const c0 = cpu(); await wait(SECONDS * 1000);
  const after = await Promise.all(inCall().map((p) => p.page.evaluate(() => window.person.stats()))); const c1 = cpu();
  const rows = after.map((a, i) => { const b = before[i]; const s = (a.at - b.at) / 1000;
    return { up: ((a.sent - b.sent) * 8) / s / 1000, size: a.links.map((l) => `${l.out.w}x${l.out.h}`), fps: a.links.map((l, k) => Math.round((l.out.frames - (b.links[k]?.out.frames ?? 0)) / s)), seen: a.links.map((l, k) => (l.in.frames - (b.links[k]?.in.frames ?? 0)) / s), seenSize: a.links.map((l) => `${l.in.w}x${l.in.h}`), voice: a.links.map((l, k) => (l.in.voice - (b.links[k]?.in.voice ?? 0)) / s), invented: a.links.map((l, k) => 100 * (l.in.invented - (b.links[k]?.in.invented ?? 0)) / Math.max(1, l.in.heard - (b.links[k]?.in.heard ?? 0))), limit: a.links.map((l) => l.out.limit), route: a.links.map((l) => l.route), codec: a.links.map((l) => l.out.codec) }; });
  const mean = (xs) => xs.reduce((x, y) => x + y, 0) / Math.max(1, xs.length);
  console.log(`     ${name}: each sends ${rows.map((r) => Math.round(r.up)).join(', ')} kbps; pictures sent ${rows.map((r) => r.size.map((z, k) => `${z}@${r.fps[k]}`).join(' ')).join(' | ')}; seen ${mean(rows.flatMap((r) => r.seen)).toFixed(1)} a second; voice invented ${mean(rows.flatMap((r) => r.invented)).toFixed(1)} %; held back by ${[...new Set(rows.flatMap((r) => r.limit))].join('/')}; ${rows[0].codec[0]}; processor ${((c1 - c0) / SECONDS * 100).toFixed(0)} %`);
  return rows;
}

for (const p of people) { void join(p); await wait(250); }
const joined = await until(allConnected, 30_000);
const posts = (await Promise.all(people.map((p) => p.page.evaluate(() => window.person.posts())))).flat();
const longest = Math.max(0, ...posts.filter((x) => x.t === 'offer' || x.t === 'answer').map((x) => x.length));
say(joined, `${PEOPLE} people, every pair connected; the longest offer or answer is ${longest} characters of 9500`);
if (!joined) console.log(JSON.stringify(await Promise.all(people.map(viewOf)), null, 1).slice(0, 3000), JSON.stringify(posts.slice(0, 20)));
if (process.env.WATCH) for (let i = 0; i < Number(process.env.WATCH); i++) { // what each road does, second by second
  await wait(1000); const st = await Promise.all(inCall().map((p) => p.page.evaluate(async () => ({ s: await window.person.stats(), v: window.person.levels() })))); 
  console.log(`     ${i + 1} s: ${st.map(({ s, v }) => s.links.map((l, k) => `${l.out.w}x${l.out.h} room ${l.room} ${l.out.limit} ${v[k]}`).join(', ')).join(' | ')}`);
}
await wait(Number(process.env.SETTLE || 6000));
const rows = await measure(`${PEOPLE} people`);
say(rows.every((r) => r.route.every((x) => x === 'relay')), 'every connection goes through the relay');
if (MEDIA === 'video') say(rows.every((r) => r.seen.every((f) => f > 1)), 'everybody sees everybody');
say(rows.every((r) => r.voice.every((v) => v > 10)), 'everybody hears everybody');
const play = process.env.OLD ? withAnOlderApp : process.env.ROAD ? onAWeakRoad : stories;
if (MEDIA === 'video' && joined && !only.includes('measure')) await play({ people, inCall, viewOf, until, measure, say, wait, join, allConnected, weaken: () => road.use(PROFILES[process.env.ROAD]), name: PROFILES[process.env.ROAD]?.name, heal: () => road.use(null) });
await browser.close(); server.close(); road.close(); relay.kill(); process.exit(bad ? 1 : 0);
