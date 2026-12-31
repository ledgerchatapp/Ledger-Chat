#!/usr/bin/env node
/**
 * scripts/seo/indexnow.mjs: tells Bing, Yandex, Naver, Seznam and Yep which pages of ours changed (31 Dec 2026, www.indexnow.org).
 *
 *   node scripts/seo/indexnow.mjs https://ledgerchat.org            # what the sitemap says changed in the last 3 days
 *   node scripts/seo/indexnow.mjs https://ledgerchat.org --all      # everything, by hand and once
 *   … --dry                                                         # only says what it would send
 *
 * It sends addresses that are already in the sitemap, and nothing else. The key (lib/seo/indexnow.ts) is public by design. It runs after
 * each deployment (.github/workflows/post-deploy.yml) and a failure there does not turn the deployment red: a search engine that does not
 * answer is not a fault of ours.
 */
import { readFileSync } from 'node:fs';

const [site = 'https://ledgerchat.org', ...flags] = process.argv.slice(2);
const DAYS = 3;
const key = /INDEXNOW_KEY = '([0-9a-f]{32})'/.exec(readFileSync(new URL('../../lib/seo/indexnow.ts', import.meta.url), 'utf8'))?.[1];
if (!key) { console.error('There is no key in lib/seo/indexnow.ts'); process.exit(1); }

const read = async (path) => { const r = await fetch(site + path, { signal: AbortSignal.timeout(30_000) }); if (!r.ok) throw new Error(`${path}: ${r.status}`); return r.text(); };
if ((await read(`/${key}.txt`)).trim() !== key) { console.error('The site does not show the key yet: nothing is sent.'); process.exit(1); }

const since = new Date(Date.now() - DAYS * 86_400_000).toISOString().slice(0, 10);
const pages = [...(await read('/sitemap.xml')).matchAll(/<url>([\s\S]*?)<\/url>/g)].map((m) => ({ url: /<loc>([^<]+)</.exec(m[1])[1], day: /<lastmod>([^<]+)</.exec(m[1])?.[1] ?? '' }));
const urlList = pages.filter((p) => flags.includes('--all') || p.day.slice(0, 10) >= since).map((p) => p.url);
if (!urlList.length) { console.log(`No page changed since ${since}.`); process.exit(0); }
if (flags.includes('--dry')) { console.log(`${urlList.length} addresses:\n${urlList.join('\n')}`); process.exit(0); }

const res = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8' }, signal: AbortSignal.timeout(30_000),
  body: JSON.stringify({ host: new URL(site).host, key, keyLocation: `${site}/${key}.txt`, urlList }),
});
console.log(`${urlList.length} addresses sent: ${res.status}`);
if (![200, 202].includes(res.status)) process.exit(1);
