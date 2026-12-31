#!/usr/bin/env node
/**
 * Do two copies of the app answer the same? (1 Jan 2027) It asks both for every page, and for every route in each way, as somebody who is
 * not signed in, and compares what they answer with. .github/workflows/production-image.yml: the whole image and the slim one.
 *
 *   node scripts/deploy/same-answers.mjs <http://one> <http://other>      from the folder of a build: the list of pages is read from .next
 *
 * Never against ledgerchat.org: it knocks on every door, the ones that delete included.
 */
import { readFileSync } from 'node:fs';

const [one, other] = process.argv.slice(2);
if (!one || !other || [one, other].some((u) => /ledgerchat\.org/.test(u))) { console.error('same-answers.mjs <http://one> <http://other>, two copies made for this'); process.exit(2); }
const pages = [...new Set(Object.values(JSON.parse(readFileSync('.next/app-path-routes-manifest.json', 'utf8'))))].sort();
const at = (r) => r.replace(/\[\[?\.\.\.[^\]]+\]?\]/g, 'x').replace(/\[[^\]]+\]/g, 'abc');
const asks = pages.flatMap((r) => (r.startsWith('/api/') ? ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] : ['GET']).map((way) => [way, at(r)]));

let who = 0;
async function ask(base, way, path) {
  who++;
  // Each one comes from another address, so that the limit for each address does not answer instead of the route.
  const from = `100.64.${(who >> 8) & 255}.${who & 255}`;
  try {
    const r = await fetch(base + path, { method: way, redirect: 'manual', signal: AbortSignal.timeout(45_000), body: way === 'GET' ? undefined : '{}',
      headers: { 'content-type': 'application/json', 'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) Chrome/150.0', 'x-forwarded-for': from, 'x-real-ip': from } });
    await r.body?.cancel();
    return r.status;
  } catch (e) { return e?.name ?? 'Error'; }
}

const seen = {}, apart = [];
const queue = [...asks];
await Promise.all(Array.from({ length: 6 }, async () => {
  for (let next = queue.shift(); next; next = queue.shift()) {
    let a, b;
    // Three times: what depends on the second in which it is asked is not a difference.
    for (let n = 0; n < 3; n++) { [a, b] = await Promise.all([ask(one, ...next), ask(other, ...next)]); if (a === b) break; await new Promise((r) => setTimeout(r, 1500)); }
    seen[a] = (seen[a] ?? 0) + 1;
    if (a !== b) apart.push(`${next.join(' ')}: ${a} and ${b}`);
  }
}));
for (const x of apart) console.log(`FAIL ${x}`);
console.log(`[same-answers] ${asks.length - apart.length} of ${asks.length} the same. ${Object.entries(seen).map(([k, v]) => `${k}: ${v}`).join(', ')}`);
process.exit(apart.length ? 1 : 0);
