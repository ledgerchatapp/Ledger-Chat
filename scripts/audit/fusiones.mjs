#!/usr/bin/env node
/**
 * Did the changes reach main, and the site, before their checks had finished? Reads GitHub and changes nothing. Needs `gh`.
 *
 *   node scripts/audit/fusiones.mjs [how many PRs, 30] [repository]
 *
 * For docs/audit/MARCADOR.md, M-11 and M-12.
 */
import { execFileSync } from 'node:child_process';

const many = Number(process.argv[2] ?? 30);
const R = `repos/${process.argv[3] ?? 'ledgerchatapp/Ledger-Chat'}`;
const get = (path) => JSON.parse(execFileSync('gh', ['api', path], { encoding: 'utf8', maxBuffer: 1 << 28 }));
const at = (s) => (s ? Date.parse(s) : null);
const bad = (c) => ['failure', 'timed_out'].includes(c.conclusion);
const median = (n) => { const s = [...n].sort((a, b) => a - b); return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : null; };
const required = new Set(get(`${R}/rulesets`).filter((r) => r.enforcement === 'active')
  .flatMap((r) => get(`${R}/rulesets/${r.id}`).rules)
  .flatMap((r) => r.parameters?.required_status_checks ?? []).map((c) => c.context));

const merged = [1, 2, 3].flatMap((p) => get(`${R}/pulls?state=closed&per_page=100&sort=updated&direction=desc&page=${p}`))
  .filter((p) => p.merged_at).sort((a, b) => at(b.merged_at) - at(a.merged_at)).slice(0, many);
let early = 0, red = 0, requiredEarly = 0; const wait = [];
for (const p of merged) {
  const checks = get(`${R}/commits/${p.head.sha}/check-runs?per_page=100`).check_runs, t = at(p.merged_at);
  const open = checks.filter((c) => !c.completed_at || at(c.completed_at) > t), wasRed = checks.filter((c) => c.completed_at && at(c.completed_at) <= t && bad(c));
  const must = checks.filter((c) => required.has(c.name));
  const ready = must.length ? (Math.max(...must.map((c) => at(c.completed_at) ?? Infinity)) - Math.min(...checks.map((c) => at(c.started_at) ?? Infinity))) / 60_000 : null;
  if (Number.isFinite(ready)) wait.push(ready);
  early += open.length > 0; red += wasRed.length > 0; requiredEarly += open.some((c) => required.has(c.name));
  console.log(`#${p.number} ${p.merged_at.slice(0, 16)}  not finished ${String(open.length).padStart(2)}  red before ${wasRed.length}  red after ${open.filter(bad).length}`);
}
console.log(`\n${merged.length} PRs: ${early} merged with a check not finished, ${requiredEarly} with a required one not finished, ${red} with one already red.`);
console.log(`Minutes until the required checks end: median ${median(wait)?.toFixed(0)}, of ${wait.length} PRs.`);

let live = 0, before = 0, onRed = 0;
for (const d of get(`${R}/deployments?per_page=20`).filter((d) => /prod/i.test(d.environment))) {
  const up = get(d.statuses_url.replace('https://api.github.com/', '')).filter((s) => s.state === 'success').at(-1);
  const tests = get(`${R}/commits/${d.sha}/check-runs?per_page=100`).check_runs.filter((c) => required.has(c.name));
  if (!up || !tests.length) continue;
  live++;
  before += tests.some((c) => !c.completed_at || at(c.completed_at) > at(up.created_at));
  onRed += tests.some(bad);
}
console.log(`${live} production deployments: ${before} live before the required checks of main had ended, ${onRed} with one of them red.`);
