#!/usr/bin/env node
/**
 * How a server of one's own does, in numbers that can be compared before and after a change (docs/plan/PROMPT_SERVIDOR_PROPIO_OPTIMO.md).
 *
 *   node scripts/selfhost/measure.mjs <https://chat.example.test> [--gap '<order that starts the app again>']
 *
 * It measures from this same computer, so it says how much work the server does, and not how far away it is. NODE_EXTRA_CA_CERTS for a
 * certificate of its own authority. With --gap it runs the order while somebody keeps asking, and counts who was turned away.
 */
import { spawn } from 'node:child_process';
import https from 'node:https';

const base = process.argv[2], gap = process.argv.indexOf('--gap') > 0 ? process.argv[process.argv.indexOf('--gap') + 1] : null;
const agent = new https.Agent({ keepAlive: true, maxSockets: 64 });
/** What a browser asks, and how many bytes come, as they travel. */
const get = (path, headers = {}) => new Promise((ok) => {
  const t = performance.now();
  const r = https.get(new URL(path, base), { agent, headers: { 'accept-encoding': 'gzip, deflate, br, zstd', 'sec-fetch-dest': 'document', accept: 'text/html,*/*', ...headers } }, (res) => {
    const first = performance.now() - t; let bytes = 0; const chunks = [];
    res.on('data', (d) => { bytes += d.length; chunks.push(d); });
    res.on('end', () => ok({ status: res.statusCode, first, total: performance.now() - t, bytes, how: res.headers['content-encoding'] ?? '-', headers: res.headers, body: Buffer.concat(chunks) }));
    res.on('error', () => ok({ status: 0, total: performance.now() - t, bytes }));
  });
  r.setTimeout(60_000, () => r.destroy()); r.on('error', () => ok({ status: 0, total: performance.now() - t, bytes: 0 }));
});
const at = (l, p) => l.sort((a, b) => a - b)[Math.min(l.length - 1, Math.floor(l.length * p))];
/** The same many times, so many at once. */
async function many(path, times, at_once) {
  const took = []; let bad = 0, n = 0; const t = performance.now();
  await Promise.all(Array.from({ length: at_once }, async () => { while (n++ < times) { const r = await get(path); took.push(r.total); if (r.status !== 200) { bad++; many.why = r.status; } } }));
  const s = (performance.now() - t) / 1000;
  return { each_second: Math.round(took.length / s), half: Math.round(at(took, 0.5)), slowest_5: Math.round(at(took, 0.95)), bad };
}
const out = {};
for (const page of ['/connect', '/chat']) {
  await get(page);
  const doc = await get(page, { 'accept-encoding': 'identity' });
  const files = [...new Set([...doc.body.toString().matchAll(/\/_next\/static\/[\w./%[\]()@~-]+\.(?:js|css|woff2)/g)].map((m) => m[0]))];
  let bytes = (await get(page)).bytes; const how = {};
  for (const f of files) { const r = await get(f); bytes += r.bytes; how[r.how] = (how[r.how] ?? 0) + 1; }
  out[page] = { files: files.length, KB: Math.round(bytes / 1024), how, page: await many(page, 200, 8) };
  if (page === '/chat') {
    const sizes = await Promise.all(files.map(async (f) => [f, (await get(f)).bytes])); const big = sizes.sort((a, b) => b[1] - a[1])[0][0];
    out.largest_file = { KB: Math.round(sizes[0][1] / 1024), ...(await many(big, 1500, 32)) };
  }
}
out.health = await many('/api/health', 300, 8);
if (gap) {
  let on = true, asked = 0, turned = 0, longest = 0, down = 0, since = 0;
  const ask = (async () => { while (on) { const r = await get('/api/health'); asked++; longest = Math.max(longest, r.total);
    if (r.status !== 200) { turned++; since ||= performance.now(); } else if (since) { down += performance.now() - since; since = 0; }
    await new Promise((x) => setTimeout(x, 50)); } })();
  const t = performance.now();
  const code = await new Promise((ok) => spawn('bash', ['-c', gap], { stdio: ['ignore', 'ignore', 'inherit'] }).on('exit', ok));
  const seconds = (performance.now() - t) / 1000; await new Promise((x) => setTimeout(x, 1500)); on = false; await ask;
  out.gap = { order: gap, code, seconds: +seconds.toFixed(1), asked, turned_away: turned, seconds_down: +(down / 1000).toFixed(1), longest_wait_ms: Math.round(longest) };
}
console.log(JSON.stringify(out, null, 1)); agent.destroy();
