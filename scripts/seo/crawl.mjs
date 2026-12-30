#!/usr/bin/env node
/**
 * scripts/seo/crawl.mjs: reads the site as a crawler does, without a script and without a cookie, and says what is wrong (30 Dec 2026).
 *
 *   node scripts/seo/crawl.mjs http://localhost:3100       # the app as it was built: in GitHub, .github/workflows/lighthouse.yml
 *   node scripts/seo/crawl.mjs https://ledgerchat.org      # what is published. It only reads.
 *
 claude/seo-f03-idiomas
 * Every address of the sitemap: 200, its own canonical address, the language that its address says, the same page in the others (hreflang),
 * nothing against indexing it, one title and one description that no other page

 * Every address of the sitemap: 200, its own canonical address, nothing against indexing it, one title and one description that no other page
 main
 * has, one h1, words to read, a picture that opens, and JSON-LD that can be read. Every link of ours in those pages leads to a page. Then
 * the pages of the app, which must say "noindex", and an address that does not exist, which must be a 404.
 * Lighthouse gave 100 in SEO to the landing on the day that 46 of 51 pages said that they were a copy of it.
 */
const base = new URL(process.argv[2] ?? 'http://localhost:3100').origin;
const SITE = 'https://ledgerchat.org';
const UA = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html) ledgerchat-crawl/1';
const bad = []; const say = (path, what) => bad.push(`${path}: ${what}`);
const get = async (path) => {
  for (let n = 0; ; n++) {
    try { const r = await fetch(base + path, { headers: { 'user-agent': UA, accept: 'text/html' }, redirect: 'manual', signal: AbortSignal.timeout(45_000) }); return { status: r.status, headers: r.headers, text: /text|xml|json/.test(r.headers.get('content-type') ?? '') ? await r.text() : (await r.arrayBuffer(), '') }; } catch (e) { if (n >= 2) return { status: 0, headers: new Headers(), text: String(e?.name ?? e) }; await new Promise((ok) => setTimeout(ok, 2_000)); }
  }
};
const plain = (s) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();
const attr = (tag, name) => { const m = new RegExp(`\\b${name}="([^"]*)"`, 'i').exec(tag); return m ? plain(m[1]) : null; };
const tags = (html, name) => html.match(new RegExp(`<${name}\\b[^>]*>`, 'gi')) ?? [];
const meta = (html, key) => { const t = tags(html, 'meta').find((x) => attr(x, 'name') === key || attr(x, 'property') === key); return t ? attr(t, 'content') : null; };
const local = (url) => url.replace(SITE, '').replace(base, '') || '/';

const map = await get('/sitemap.xml');
const paths = [...map.text.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => local(m[1]));
if (map.status !== 200 || paths.length < 40) say('/sitemap.xml', `${map.status}, ${paths.length} addresses`);

const titles = new Map(), descriptions = new Map(), pictures = new Set(), links = new Map();
 claude/seo-f03-idiomas
const named = new Map();
/** One title is of one page in each language: «Whitepaper» may be said the same way in two of them. */
const one = (seen, of, value, path, what) => { if (!value) return say(path, `no ${what}`); const k = of + value; if (seen.has(k)) say(path, `the same ${what} as ${seen.get(k)}`); else seen.set(k, path); };

const one = (seen, value, path, what) => { if (!value) return say(path, `no ${what}`); if (seen.has(value)) say(path, `the same ${what} as ${seen.get(value)}`); else seen.set(value, path); };
 main
const read = async (path) => {
  const r = await get(path);
  if (r.status !== 200) return say(path, `${r.status}${r.headers.get('location') ? ` to ${r.headers.get('location')}` : ''}`);
  const html = r.text, canonical = tags(html, 'link').filter((t) => attr(t, 'rel') === 'canonical').map((t) => attr(t, 'href'));
  if (canonical.length !== 1 || local(canonical[0]).replace(/(.)\/$/, '$1') !== path) say(path, `canonical ${canonical.join(', ') || 'missing'}`);
  if (/noindex/i.test(`${r.headers.get('x-robots-tag')} ${meta(html, 'robots')} ${meta(html, 'googlebot')}`)) say(path, 'says noindex');
 claude/seo-f03-idiomas
  const lang = /<html[^>]*\blang="([^"]+)"/i.exec(html)?.[1] ?? '', first = path.split('/')[1], wanted = { es: 'es', de: 'de', ru: 'ru', zh: 'zh-Hans' }[first] ?? 'en';
  if (lang !== wanted) say(path, `written in ${lang || 'no language'}, not in ${wanted}`);
  const others = Object.fromEntries(tags(html, 'link').filter((t) => attr(t, 'rel') === 'alternate' && attr(t, 'hreflang')).map((t) => [attr(t, 'hreflang'), local(attr(t, 'href'))]));
  named.set(path, others);
  one(titles, `${lang}|`, plain(/<title>([^<]*)<\/title>/i.exec(html)?.[1] ?? ''), path, 'title');
  one(descriptions, `${lang}|`, meta(html, 'description'), path, 'description');
  const h1 = tags(html, 'h1').length; if (h1 !== 1) say(path, `${h1} h1`);
  const words = html.replace(/<(script|style|template|noscript)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').split(/\s+/).filter((w) => /\p{L}/u.test(w)).length;
  if (words < (first === 'zh' ? 20 : 60)) say(path, `${words} words to read without a script`);

  one(titles, plain(/<title>([^<]*)<\/title>/i.exec(html)?.[1] ?? ''), path, 'title');
  one(descriptions, meta(html, 'description'), path, 'description');
  const h1 = tags(html, 'h1').length; if (h1 !== 1) say(path, `${h1} h1`);
  if (!/<html[^>]*\blang="[a-z]/i.test(html)) say(path, 'no language');
  const words = html.replace(/<(script|style|template|noscript)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').split(/\s+/).filter((w) => /\p{L}/u.test(w)).length;
  if (words < 60) say(path, `${words} words to read without a script`);
 main
  const picture = meta(html, 'og:image'); if (!picture) say(path, 'no og:image'); else pictures.add(local(picture));
  for (const m of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) try { JSON.parse(m[1]); } catch { say(path, 'JSON-LD that cannot be read'); }
  for (const t of tags(html, 'a')) { const h = attr(t, 'href'); if (h && (/^\/(?!\/)/.test(h) || h.startsWith(SITE))) { const to = local(h).replace(/[?#].*$/, ''); if (to && !to.startsWith('/cdn-cgi/') && !links.has(to)) links.set(to, path); } }
};
const each = async (list, f, at = 4) => { const q = [...list]; await Promise.all(Array.from({ length: at }, async () => { for (let x; (x = q.shift()) !== undefined;) await f(x); })); };

await each(paths, read);
 claude/seo-f03-idiomas
// hreflang only counts when each page names the others and is named by them.
for (const [path, others] of named) for (const [l, to] of Object.entries(others)) {
  if (!named.has(to)) say(path, `hreflang ${l} names ${to}, which is not in the sitemap`);
  else if (JSON.stringify(named.get(to)) !== JSON.stringify(others)) say(path, `hreflang ${l} names ${to}, which does not name the same pages`);
}
if (named.size && ![...named.values()].some((o) => o.es)) say('/', 'no page names its languages');

 main
await each(pictures, async (p) => { const r = await get(p); if (r.status !== 200 || !/^image\//.test(r.headers.get('content-type') ?? '')) say(p, `og:image answers ${r.status}`); });
await each([...links].filter(([to]) => !paths.includes(to)), async ([to, from]) => { const r = await get(to); if (r.status === 404 || r.status >= 500 || r.status === 0) say(from, `links to ${to}, which answers ${r.status}`); });
for (const p of ['/chat', '/connect', '/join/ABC123']) { const r = await get(p); if (r.status === 451) continue; if (r.status !== 200 || !/noindex/.test(r.headers.get('x-robots-tag') ?? '')) say(p, `${r.status}, x-robots-tag ${r.headers.get('x-robots-tag')}`); }
const none = await get('/this-page-does-not-exist'); if (none.status !== 404) say('/this-page-does-not-exist', `${none.status}, and it has to be 404`);

console.log(`${paths.length} pages, ${links.size} addresses linked, ${pictures.size} pictures`);
for (const b of bad.sort()) console.log(`FAIL ${b}`);
console.log(bad.length ? `${bad.length} things to fix` : 'all well');
process.exit(bad.length ? 1 : 0);
