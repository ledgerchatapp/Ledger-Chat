#!/usr/bin/env node
/**
 * How many messages were said to be sent, day by day. The server keeps those counts 48 hours; the check that reads them several times
 * a day (.github/workflows/alpha-alerts.yml) prints them, and GitHub keeps what it printed for 90 days. This puts it together.
 * Reads GitHub and changes nothing. Needs `gh`.
 *
 *   node scripts/audit/envios.mjs [days, 30] [repository]
 *
 * A page reports at most one sent message a minute, and only in private chats: groups say only what fails. So these are not messages,
 * and they do not tell the operator's own tests from other people. They say how much life there is, and what part of it fails.
 * For docs/audit/MARCADOR.md, M-08.
 */
import { execFileSync } from 'node:child_process';

const days = Number(process.argv[2] ?? 30);
const R = `repos/${process.argv[3] ?? 'ledgerchatapp/Ledger-Chat'}`;
const text = (path) => execFileSync('gh', ['api', path], { encoding: 'utf8', maxBuffer: 1 << 28 });
const since = new Date(Date.now() - days * 86_400_000).toISOString();
const last = new Map();
for (let page = 1; page < 10; page++) {
  const runs = JSON.parse(text(`${R}/actions/workflows/alpha-alerts.yml/runs?per_page=100&page=${page}`)).workflow_runs;
  for (const r of runs) if (r.conclusion && r.created_at >= since && !(last.get(r.created_at.slice(0, 10))?.created_at > r.created_at)) last.set(r.created_at.slice(0, 10), r);
  if (!runs.length || runs.at(-1).created_at < since) break;
}
let sent = 0, failed = 0, read = 0;
for (const [day, run] of [...last].sort()) {
  const job = JSON.parse(text(`${R}/actions/runs/${run.id}/jobs`)).jobs[0];
  const log = text(`${R}/actions/jobs/${job.id}/logs`).split('\n').map((l) => l.replace(/^\S+Z /, '')).join('\n');
  const said = /\{\s*"measuredAt"[\s\S]*?\n\}/.exec(log);
  if (!said) { console.log(`${day}  no figures`); continue; }
  const d = JSON.parse(said[0]).delivery ?? {}, s = d.send_published ?? 0, f = (d.send_failed ?? 0) + (d.publish_gave_up ?? 0);
  sent += s; failed += f; read++;
  console.log(`${day}  sent ${String(s).padStart(4)}  failed ${String(f).padStart(3)}`);
}
console.log(`\n${read} days: ${sent} reports of a sent message (${(sent / read).toFixed(1)} a day) and ${failed} of a failed one.`);
