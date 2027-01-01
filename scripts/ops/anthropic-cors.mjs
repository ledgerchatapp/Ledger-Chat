#!/usr/bin/env node
/**
 * Can a browser ask Anthropic for a work in the cloud by itself? On 1 January 2027 it cannot: the question a browser asks first (OPTIONS)
 * is refused for /v1/sessions and /v1/agents, and that is why Living chats needs the person's own agent (docs/design/LIVING_CHATS.md §2).
 * The day this changes, a phone could start a work with no computer at all. `.github/workflows/anthropic-cors.yml` asks every week.
 *
 *   node scripts/ops/anthropic-cors.mjs     0: as written there · 1: something changed, read what it says · 2: no answer
 *
 * It sends no key and nothing of anybody's.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const EXPECTED = { '/v1/messages': true, '/v1/sessions': false, '/v1/agents': false, '/v1/environments': false, '/v1/files': false };

export async function opens(route, fetchImpl = fetch) {
  const r = await fetchImpl(`https://api.anthropic.com${route}`, {
    method: 'OPTIONS',
    headers: { origin: 'https://ledgerchat.org', 'access-control-request-method': 'POST', 'access-control-request-headers': 'x-api-key,anthropic-version,anthropic-beta,content-type,anthropic-dangerous-direct-browser-access' },
    signal: AbortSignal.timeout(20_000),
  });
  // A browser goes on only with a 2xx that names the origin; a 400 with the same headers is a refusal too.
  return r.ok && ['*', 'https://ledgerchat.org'].includes(r.headers.get('access-control-allow-origin') ?? '');
}

export async function check(fetchImpl = fetch) {
  const changed = [];
  for (const [route, expected] of Object.entries(EXPECTED)) if ((await opens(route, fetchImpl)) !== expected) changed.push(`${route}: a browser ${expected ? 'can no longer' : 'can now'} ask for it`);
  return changed;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const changed = await check();
    console.log(changed.length ? `${changed.join('\n')}\nRead docs/design/LIVING_CHATS.md §2 and decide.` : 'As on 1 January 2027: a browser cannot start a work by itself.');
    process.exitCode = changed.length ? 1 : 0;
  } catch (e) { console.error(`No answer: ${e.message}`); process.exitCode = 2; }
}
