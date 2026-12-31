// scripts/calls/group-roads.mjs: joining a group call, and coming back to it after losing the network (28 Dec 2026)
//   npm install --no-save playwright; sudo apt-get install -y --no-install-recommends coturn
//   PEOPLE=6 node scripts/calls/group-roads.mjs                  the last one joins the others: time, posts and weight
//   PEOPLE=6 DEAD=1 DELAY=600 node scripts/calls/group-roads.mjs one address of the relay never answers, and slow messages
//   PEOPLE=8 QUOTA=12 node scripts/calls/group-roads.mjs         a relay that gives each person twelve places
//   WHAT=return PEOPLE=4 DELAY=300 node scripts/calls/group-roads.mjs   the road of one person dies without a word
//   BROWSER_PATH=/usr/bin/google-chrome ...                      that browser and not the one of playwright
//
// Real: the session of the app, WebRTC, the relay (coturn). Played: the group's messages, handed on DELAY ms later.
// Voice only, everybody on this machine. Not covered: a phone, a network.
import dgram from 'node:dgram';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawn } from 'node:child_process';
import { build } from 'esbuild';
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');

const PEOPLE = Number(process.env.PEOPLE || 6); const DELAY = Number(process.env.DELAY || 60); const RETURN = process.env.WHAT === 'return';
const wait = (ms) => new Promise((r) => setTimeout(r, ms)); const PORT = 3789;
const ip = Object.values(os.networkInterfaces()).flat().find((i) => i && i.family === 'IPv4' && !i.internal)?.address || '127.0.0.1';
const log = path.join(os.tmpdir(), 'group-roads-turn.log'); fs.rmSync(log, { force: true });
const relay = spawn('turnserver', ['-n', `--listening-port=${PORT}`, `--listening-ip=${ip}`, `--relay-ip=${ip}`, ...Array.from({ length: PEOPLE }, (_, i) => `--user=u${i}:p`), '--realm=ledger', '--lt-cred-mech', '--no-tls', '--no-dtls', '--no-cli', '--allow-loopback-peers', `--log-file=${log}`, '--simple-log', '--verbose', `--pidfile=${log}.pid`, `--userdb=${log}.db`, ...(process.env.QUOTA ? [`--user-quota=${process.env.QUOTA}`] : [])], { stdio: 'ignore' });
relay.on('error', () => { console.error('The relay did not start. Install coturn.'); process.exit(1); });
process.on('exit', () => relay.kill());

/** The road of the first person: `die` drops everything of the sockets it has, and new ones pass, as another network would. */
const road = await (async () => {
  let dead = new Set(); const ends = new Map(); const front = dgram.createSocket('udp4');
  front.on('message', (d, from) => {
    const k = `${from.address}:${from.port}`; if (dead.has(k)) return;
    let e = ends.get(k); if (!e) { e = dgram.createSocket('udp4'); e.on('message', (x) => { if (!dead.has(k)) front.send(x, from.port, from.address); }); ends.set(k, e); }
    e.send(d, PORT, ip);
  });
  await new Promise((ok) => front.bind(PORT + 7, ip, ok));
  return { die: () => { dead = new Set(ends.keys()); } };
})();

const root = path.resolve(import.meta.dirname, '../..');
const js = (await build({ entryPoints: [path.join(root, 'scripts/calls/group-page.ts')], bundle: true, write: false, format: 'iife', target: 'es2022', alias: { '@': root }, define: { 'process.env': '{}', 'process.env.NODE_ENV': '"production"' }, logLevel: 'error' })).outputFiles[0].text;
const server = http.createServer((q, r) => { const j = q.url === '/page.js'; r.writeHead(200, { 'content-type': j ? 'text/javascript' : 'text/html' }); r.end(j ? js : '<!doctype html><meta charset=utf-8><body><script src="/page.js"></script>'); });
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const browser = await chromium.launch({ executablePath: process.env.BROWSER_PATH || undefined, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-gpu', '--mute-audio'] });

const posts = []; const people = [];
for (let i = 0; i < PEOPLE; i++) {
  const page = await (await browser.newContext()).newPage(); const p = { page, inbox: (i + 1).toString(16).padStart(2, '0').repeat(32), in: false }; people.push(p);
  await page.exposeFunction('postOut', (from, content) => { posts.push(content); for (const o of people) if (o.in && o.inbox !== from) setTimeout(() => o.page.evaluate(([f, c]) => window.person.hear(f, c), [from, content]).catch(() => {}), DELAY); });
  await page.goto(`http://localhost:${server.address().port}/`);
}
const urls = (i) => [`turn:${ip}:${RETURN && i === 0 ? PORT + 7 : PORT}?transport=udp`, ...(process.env.DEAD ? ['turn:203.0.113.7:3478?transport=udp'] : [])];
const join = (i) => { people[i].in = true; void people[i].page.evaluate((o) => window.person.start(o), { inbox: people[i].inbox, everyone: people.map((x) => x.inbox), media: 'audio', ice: [{ urls: urls(i), username: `u${i}`, credential: 'p' }], call: '0123456789abcdef' }); };
const view = (p) => p.page.evaluate(() => window.person.view());
const connected = async (p) => (await view(p))?.peers.filter((x) => x.link === 'connected').length ?? 0;
const kB = (list) => (list.reduce((n, c) => n + c.length, 0) / 1000).toFixed(1);

for (let i = 0; i < PEOPLE - 1; i++) { join(i); await wait(300); }
await wait(Math.max(9_000, DELAY * 6)); const before = posts.length; const t0 = Date.now(); join(PEOPLE - 1);
let all = 0; while (!all && Date.now() - t0 < 25_000) { if (await connected(people.at(-1)) === PEOPLE - 1) all = Date.now() - t0; else await wait(50); }
await wait(2_000); const each = await Promise.all(people.map(connected));

if (!RETURN) {
  const refused = fs.readFileSync(log, 'utf8').split('\n').filter((l) => /ALLOCATE processed, error 486/.test(l)).length; const given = fs.readFileSync(log, 'utf8').split('\n').filter((l) => /ALLOCATE processed, success/.test(l)).length;
  const sdps = posts.map((c) => JSON.parse(c.slice(c.indexOf('{'))).sdp).filter(Boolean);
  console.log(`${all ? 'ok  ' : 'FAIL'} ${PEOPLE} people: the last is with everybody in ${all || '> 25000'} ms, with ${posts.length - before} posts and ${kB(posts.slice(before))} kB; the whole call, ${posts.length} posts and ${kB(posts)} kB`);
  console.log(`     connected to: ${each.join(', ')} of ${PEOPLE - 1}; places at the relay: ${given} given, ${refused} refused`);
  console.log(`     an offer: ${sdps[0]?.length} characters, ${zlib.deflateRawSync(sdps[0] ?? '').length} bytes compressed, ${zlib.deflateRawSync(sdps[0] ?? '', { dictionary: Buffer.from(sdps.at(-1) ?? 'v') }).length} against another one`);
} else {
  const [ana, bruno] = people;
  const heard = () => bruno.page.evaluate(async (inbox) => { const i = window.person.view().peers.findIndex((x) => x.inbox === inbox); return i < 0 ? -1 : (await window.person.from(i)).voice; }, ana.inbox);
  const joins = posts.length; const had = await heard(); const gone = Date.now(); road.die();
  let last = had; let back = 0;
  await wait(1_000); last = await heard();
  while (!back && Date.now() - gone < 60_000) { await wait(200); const n = await heard(); if (n > 0 && (n < had || n > last + 2) && n !== last) back = Date.now() - gone; last = n; }
  console.log(`${back ? 'ok  ' : 'FAIL'} ${PEOPLE} people: who lost the network is heard again in ${back || '> 60000'} ms, with ${posts.length - joins} posts`);
}
await browser.close(); server.close(); relay.kill(); process.exit(0);
