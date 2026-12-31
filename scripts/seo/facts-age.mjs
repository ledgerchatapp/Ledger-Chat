#!/usr/bin/env node
/**
 * scripts/seo/facts-age.mjs: what the comparison says of other apps gets old (31 Dec 2026). It reads what is published at
 * /compare/data.json and fails when a fact has not been read again in 90 days, once a week (.github/workflows/expiries.yml), so that the
 * operator is told. Not in the tests of a pull request: a date must not stop somebody who is changing something else.
 */
const site = process.argv[2] ?? 'https://ledgerchat.org', DAYS = 90;
const r = await fetch(`${site}/compare/data.json`, { signal: AbortSignal.timeout(30_000) });
if (!r.ok) { console.error(`/compare/data.json: ${r.status}`); process.exit(1); }
const limit = new Date(Date.now() - DAYS * 86_400_000).toISOString().slice(0, 10);
const old = (await r.json()).rows.filter((x) => x.read_on < limit);
for (const x of old) console.log(`${x.app}, ${x.topic}: read on ${x.read_on}. ${x.source}`);
console.log(old.length ? `${old.length} facts to read again in lib/seo/compare.ts.` : `Every fact was read in the last ${DAYS} days.`);
process.exit(old.length ? 1 : 0);
