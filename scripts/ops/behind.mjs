#!/usr/bin/env node
/**
 * scripts/ops/behind.mjs: does the site run what is on main? Public data only, nothing is written.
 *
 *   node scripts/ops/behind.mjs https://ledgerchat.org ledgerchatapp/Ledger-Chat
 *   RELAY=<url> or RELAY=off: which relay is asked whether it is well (relay.ledgerchat.org).
 *
 * On 25 December 2026 the GitHub organization changed its name and Railway stopped deploying. Five merges never reached the site and
 * nothing said so: every other check looks at a deployment, and there was none. Run by .github/workflows/site-follows-main.yml; when it
 * fails, the server tells the operator once (lib/ops/github.ts). What to do: docs/runbooks/rollback.md, «The site does not follow main».
 */
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** A build, its checks and the change of version take about a quarter of an hour. */
export const LATE_MS = 2 * 3_600_000;

/** The oldest change of main that is not published: from its last commit, back by first parents, to the one that the site runs. */
export function oldestMissing(commits, head) {
  const by = new Map(commits.map((c) => [c.sha, c]));
  let at = by.get(head), last = null;
  while (at) { last = at; at = by.get(at.parents?.[0]?.sha); }
  return last;
}

/** `compare`: what GitHub says of <served>...main. */
export function verdict({ served, compare, now = Date.now() }) {
  if (!served) return { ok: false, line: 'the site does not say which version it runs' };
  if (compare?.unanswered) return { ok: false, line: `the site runs ${served}, and GitHub did not say whether that is main (${compare.unanswered})` };
  if (!compare || typeof compare.ahead_by !== 'number') return { ok: false, line: `the site runs ${served}, and GitHub does not know it` };
  if (compare.ahead_by === 0) return { ok: true, line: `the site runs main (${served})` };
  const commits = compare.commits ?? [], oldest = oldestMissing(commits, commits.at(-1)?.sha);
  const since = oldest ? Date.parse(oldest.commit.committer.date) : NaN;
  const waits = Number.isFinite(since) ? Math.round((now - since) / 60_000) : Infinity;
  const what = `the site runs ${served}, ${compare.ahead_by} commits behind main; the oldest one waits since ${Number.isFinite(since) ? `${new Date(since).toISOString().slice(0, 16)}Z` : 'an unknown time'}`;
  return { ok: waits * 60_000 < LATE_MS, line: what };
}

/**
 * The relay is another service, with its own source and its own settings: it stood five days on the version of 25 December, looking at
 * a repository that has no relay, and nothing said so (C2-012). `info`: its /v0/info. `wanted`: the version in relay/package.json.
 */
export function relayVerdict({ info, wanted }) {
  if (!info || info.unanswered) return { ok: false, line: `the relay does not answer${info?.unanswered ? ` (${info.unanswered})` : ''}: no calls and no alerts` };
  if (info.capabilities?.push !== true) return { ok: false, line: `the relay (${info.version}) wakes nobody${info.pushNeeds ? `: ${info.pushNeeds}` : ''}: with Ledger Chat closed nothing rings (docs/runbooks/avisos-app-cerrada.md)` };
  if (info.capabilities?.signalling !== true) return { ok: false, line: `the relay (${info.version}) sets no calls up` };
  if (info.version !== wanted) return { ok: false, line: `the relay runs ${info.version} and main has ${wanted}: look at its last deployment in Railway` };
  return { ok: true, line: `the relay runs ${info.version}, and wakes devices` };
}

/** 404 is an answer (null). Anything else that is not a 2xx (a limit, a bad minute of GitHub) is asked again, and then said as it is. */
export async function json(url, headers = {}, waits = [5_000, 30_000]) {
  for (let n = 0; ; n++) {
    try {
      const r = await fetch(url, { headers: { 'user-agent': 'ledgerchat-behind/1 (+https://ledgerchat.org)', ...headers }, signal: AbortSignal.timeout(20_000) });
      if (r.status === 404) return null;
      const body = await r.json().catch(() => null);
      if (body && (r.ok || body.version)) return body; // a site in trouble still says its version
      throw new Error(`answer ${r.status}`);
    } catch (e) { const why = e?.name === 'Error' ? e.message : `${e?.name ?? e}`; if (n >= waits.length) return { unanswered: why }; await new Promise((ok) => setTimeout(ok, waits[n])); }
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [site = 'https://ledgerchat.org', repo = process.env.GITHUB_REPOSITORY ?? 'ledgerchatapp/Ledger-Chat'] = process.argv.slice(2);
  const served = (await json(`${new URL(site).origin}/api/health`))?.version?.commit ?? null;
  const token = process.env.GITHUB_TOKEN;
  // One page: 250 commits, the newest last. More than that is late whatever their dates are.
  const compare = /^[0-9a-f]{7,40}$/.test(served ?? '') ? await json(`https://api.github.com/repos/${repo}/compare/${served}...main`, { accept: 'application/vnd.github+json', ...(token ? { authorization: `Bearer ${token}` } : {}) }) : null;
  const v = verdict({ served, compare });
  console.log(`${v.ok ? 'ok  ' : 'FAIL'} ${v.line}`);
  // A change of version takes a while to be built there too: asked when the site is not in the middle of one.
  const relay = process.env.RELAY ?? 'https://relay.ledgerchat.org', fresh = compare?.ahead_by === 0;
  const r = relay === 'off' ? { ok: true, line: 'the relay is not asked' } : relayVerdict({ info: await json(`${new URL(relay).origin}/v0/info`), wanted: JSON.parse(readFileSync(new URL('../../relay/package.json', import.meta.url), 'utf8')).version });
  console.log(`${r.ok ? 'ok  ' : fresh ? 'FAIL' : 'wait'} ${r.line}`);
  process.exit(v.ok && (r.ok || !fresh) ? 0 : 1);
}
