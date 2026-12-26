// scripts/calls/check-signalling.mjs: can two people find each other through this signalling server? (26 Dec 2026)
//   node scripts/calls/check-signalling.mjs https://relay.ledgerchat.org
//   ORIGIN=https://ledgerchat.org KEY=peerjs SITE=https://ledgerchat.org node scripts/calls/check-signalling.mjs https://relay.ledgerchat.org
//
// Two made-up people connect as the app does (PeerJS protocol), one offers a call to the other and the other answers. No
// account, no microphone, nothing is left behind. SITE: also reads the page of the chat and says which server it was built with.
import { randomBytes } from 'node:crypto';
import { WebSocket } from 'ws';

const base = new URL(process.argv[2] ?? ''); const key = process.env.KEY || 'peerjs'; const origin = process.env.ORIGIN || 'https://ledgerchat.org';
let bad = 0; const say = (ok, words) => { if (!ok) bad += 1; console.log(`${ok ? 'ok  ' : 'FAIL'} ${words}`); };
const within = (p, ms, what) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error(`${what}: nothing in ${ms} ms`)), ms).unref())]);

try {
  const t = Date.now(); const r = await within(fetch(new URL('/health', base)), 8000, '/health'); const body = await r.json().catch(() => null);
  say(r.ok && body?.ok === true, `/health answers ${r.status} ${body ? JSON.stringify(body).slice(0, 80) : 'with something that is not ours'} in ${Date.now() - t} ms`);
} catch (e) { say(false, `/health: ${e.message}`); }

const person = (name) => {
  const id = `check${randomBytes(8).toString('hex')}`; const heard = []; let wake = () => {};
  const url = new URL(`/peerjs/peerjs?key=${key}&id=${id}&token=${randomBytes(8).toString('hex')}&version=1.5.5`, base); url.protocol = base.protocol === 'http:' ? 'ws:' : 'wss:';
  const ws = new WebSocket(url, { origin }); ws.on('message', (d) => { heard.push(JSON.parse(String(d))); wake(); });
  const failed = new Promise((_, no) => { ws.on('error', no); ws.on('close', (c) => no(new Error(`closed (${c})`))); }); failed.catch(() => {});
  const hear = async (type) => { for (;;) { const m = heard.find((x) => x.type === type); if (m) return m; await Promise.race([new Promise((ok) => { wake = ok; }), failed]); } };
  return { name, id, ws, hear: (type) => within(hear(type), 8000, `${name} waits for ${type}`), say: (m) => ws.send(JSON.stringify(m)) };
};
const [a, b] = [person('the one who calls'), person('the one who answers')];
try {
  await Promise.all([a.hear('OPEN'), b.hear('OPEN')]); say(true, 'two people are in');
  const t = Date.now(); a.say({ type: 'OFFER', dst: b.id, payload: { type: 'media', connectionId: 'mc_check', sdp: { type: 'offer', sdp: 'v=0' } } });
  const offer = await b.hear('OFFER'); say(offer.src === a.id && offer.payload?.connectionId === 'mc_check', `the offer arrives, signed by the server with who sent it, in ${Date.now() - t} ms`);
  b.say({ type: 'ANSWER', dst: a.id, payload: { type: 'media', connectionId: 'mc_check', sdp: { type: 'answer', sdp: 'v=0' } } }); await a.hear('ANSWER'); say(true, `and the answer, ${Date.now() - t} ms after the offer`);
  // The words of lib/calls/repath.ts travel inside a candidate: a server that opens the payload would lose them.
  a.say({ type: 'CANDIDATE', dst: b.id, payload: { type: 'media', connectionId: 'mc_check', candidate: { candidate: '' }, hl: { t: 'path' } } }); const c = await b.hear('CANDIDATE'); say(c.payload?.hl?.t === 'path', 'what an app adds to a candidate arrives with it');
} catch (e) { say(false, e.message); }
a.ws.terminate(); b.ws.terminate();

if (process.env.SITE) {
  try {
    const html = await (await within(fetch(new URL('/chat', process.env.SITE)), 15000, 'the site')).text(); const files = [...new Set(html.match(/\/_next\/static\/[^"'\\ ]+\.js/g) ?? [])]; let own = false; let read = 0;
    for (const f of files) { const js = await (await fetch(new URL(f, process.env.SITE))).text().catch(() => ''); read += 1; if (js.includes(base.hostname)) own = true; }
    say(own, own ? `the site names ${base.hostname}: it was built with it` : `${read} files of the site read, and none names ${base.hostname}: the variables are missing, or it was not deployed again after setting them`);
  } catch (e) { say(false, `the site: ${e.message}`); }
}
process.exit(bad ? 1 : 0);
