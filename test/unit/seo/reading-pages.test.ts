/** The pages that answer a search, /compare and /guides (31 Dec 2026): what a machine can check of what they say. */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { middleware } from '@/middleware';
import sitemap from '@/app/sitemap';
import { GET as csv } from '@/app/compare/data.csv/route';
import { GET as json } from '@/app/compare/data.json/route';
import { GET as feed } from '@/app/feed.xml/route';
import { rank } from '@/components/read/Chooser';
import { W } from '@/components/read/words';
import { NAV } from '@/lib/docs/registry';
import { BANNED } from '@/lib/landing/claims';
import { LANDING_TREE_HEADER } from '@/lib/landing/device';
import { APPS, BEHIND, OTHERS, TOPICS } from '@/lib/seo/compare';
import { INDEXNOW_KEY, INDEXNOW_KEY_PATH } from '@/lib/seo/indexnow';
import { COMPARE_PAGES, GUIDES, READING_PAGES, type Said } from '@/lib/seo/pages';
import { pageKind, SITE } from '@/lib/seo/routes';
import { graph } from '@/lib/seo/structured';

const go = (path: string, headers: Record<string, string> = {}) => middleware(new NextRequest(`${SITE}${path}`, { headers: { accept: 'text/html', ...headers } }));
beforeEach(() => { vi.stubEnv('JWT_SECRET', 'test_secret_key_minimum_32_characters_long_for_ci'); vi.stubEnv('GEOBLOCK_RESTRICTED_COUNTRIES', ''); });
afterEach(() => vi.unstubAllEnvs());

/** Every {en, es} inside a value. */
const texts = (v: unknown): Said[] => (!v || typeof v !== 'object' ? [] : 'en' in v && 'es' in v ? [v as Said] : Object.values(v).flatMap(texts));
const ALL = [...texts(READING_PAGES), ...texts(APPS), ...texts(TOPICS), ...texts(BEHIND), ...texts(W)];
const links = (s: string) => [...s.matchAll(/\]\(([^)\s]+)\)/g)].map((m) => m[1]);
const TODAY = new Date().toISOString().slice(0, 10);

describe('what the pages say', () => {
  it('is written in both languages, with the same links and the same numbers in each', () => {
    expect(ALL.length).toBeGreaterThan(300);
    for (const { en, es } of ALL) {
      expect(en.trim() && es.trim(), en || es).toBeTruthy();
      expect(links(es), en).toEqual(links(en));
      const size = (s: string) => (s.match(/\d+ (?:GB|MB|MiB|Mbps)/g) ?? []).sort();
      expect(size(es), en).toEqual(size(en));
    }
  });
  it('has none of the words that the claims register forbids, nor a cure-all', () => {
    const NOT_EITHER = [/\bauditad[oa]\b/i, /\ban[oó]nim/i, /\b100 ?%/, /\bimposible de hackear\b/i, /\bunbreakable\b/i, /\bthe (most secure|safest)\b/i, /\bla m[aá]s segura\b/i, /\bnobody can ever\b/i, /\bXMTP\b/];
    for (const { en, es } of ALL) for (const re of [...BANNED, ...NOT_EITHER]) for (const s of [en, es]) expect(re.test(s), `${re} in: ${s}`).toBe(false);
  });
  it('admits on every page when something else is better, and on every comparison what Ledger Chat lacks', () => {
    for (const p of READING_PAGES) expect(p.notFor.items.length, p.path).toBeGreaterThanOrEqual(3);
    const lacks = BEHIND.map((b) => b.en).join(' ');
    for (const word of ['external audit', 'app stores', 'new', 'server knows more']) expect(lacks).toContain(word);
    for (const f of ['app/compare/page.tsx', 'components/read/ReadPage.tsx']) expect(readFileSync(f, 'utf8'), f).toContain('BEHIND.map');
    // While there is no report signed by somebody else, no page may stop saying so (CLAUDE.md §1).
    expect(JSON.parse(readFileSync('deployments/aztec-mainnet.json', 'utf8')).audit).toBeNull();
  });
  it('every fact has its source and the day it was read', () => {
    for (const a of APPS) for (const t of TOPICS) {
      const f = a.facts[t.id];
      expect(f.source, `${a.id} ${t.id}`).toMatch(/^https:\/\/[a-z0-9.-]+\//);
      expect(f.asOf, `${a.id} ${t.id}`).toMatch(/^20\d\d-\d\d-\d\d$/);
      expect(f.asOf <= TODAY || f.asOf <= '2026-12-31', `${a.id} ${t.id}`).toBe(true);
      if (a.id === 'ledger-chat') expect(f.source.startsWith(`${SITE}/docs/`)).toBe(true); else expect(f.source).not.toContain('ledgerchat.org');
    }
  });
  it('our own numbers are those of the code', async () => {
    const { MAX_LARGE_FILE_BYTES } = await import('@/lib/chat/large-file');
    expect(APPS[0].facts.files.text.en).toBe(`${MAX_LARGE_FILE_BYTES / 2 ** 30} GB`);
  });
});

describe('the pages', () => {
  it('one for each app, with a title and a description that a result shows whole and no other page has', () => {
    expect(COMPARE_PAGES.map((p) => p.against).sort()).toEqual(OTHERS.map((o) => o.id).sort());
    for (const p of COMPARE_PAGES) expect(p.path).toBe(`/compare/${p.against}`);
    for (const l of ['en', 'es'] as const) {
      for (const p of READING_PAGES) {
        expect(p.title[l].length, `${p.path} ${l}: ${p.title[l]}`).toBeLessThanOrEqual(52); // the site's name goes after it
        expect(p.description[l].length, `${p.path} ${l}`).toBeGreaterThan(100);
        expect(p.description[l].length, `${p.path} ${l}: ${p.description[l]}`).toBeLessThanOrEqual(165);
      }
      for (const k of ['title', 'description', 'h1'] as const) expect(new Set(READING_PAGES.map((p) => p[k][l])).size, `${k} ${l}`).toBe(READING_PAGES.length);
    }
  });
  it('are not the same page with another name: what two of them share is less than what each has', () => {
    const words = (p: (typeof READING_PAGES)[number]) => { const w = texts([p.answer, p.sections, p.notFor, p.faq]).map((x) => x.en).join(' ').toLowerCase().match(/[a-z0-9]+/g) ?? []; return new Set(w.slice(4).map((_, i) => w.slice(i, i + 5).join(' '))); };
    const each = READING_PAGES.map((p) => [p.path, words(p)] as const);
    for (const [a, x] of each) { expect(x.size, a).toBeGreaterThan(280); for (const [b, y] of each) if (a < b) expect([...x].filter((w) => y.has(w)).length / Math.min(x.size, y.size), `${a} and ${b}`).toBeLessThan(0.15); }
  });
  it('lead to pages that exist, and each one is reached from another', () => {
    const docs = new Set(NAV.flatMap((g) => g.pages.map((p) => p.href)));
    const known = (path: string) => (path.startsWith('/docs/') ? docs.has(path) || pageKind(path) === 'index' && existsSync(`app${path}/page.tsx`) : /^\/(compare|guides)\/[^.]+$/.test(path) ? READING_PAGES.some((p) => p.path === path) : pageKind(path) !== null);
    for (const { en } of ALL) for (const to of links(en)) if (to.startsWith('/')) expect(known(to), to).toBe(true);
    for (const p of READING_PAGES) for (const to of p.related) expect(known(to) && to !== p.path, `${p.path} → ${to}`).toBe(true);
    for (const p of READING_PAGES) expect(READING_PAGES.some((q) => q.related.includes(p.path)), p.path).toBe(true);
  });
  it('are in the sitemap with the day they were last read, in llms.txt and in the feed', async () => {
    const map = new Map(sitemap().map((e) => [e.url, e]));
    const llms = readFileSync('public/llms.txt', 'utf8'), rss = await feed().text();
    for (const p of READING_PAGES) {
      for (const at of [p.path, `/es${p.path}`]) expect(map.get(SITE + at)?.lastModified, at).toBe(p.updated);
      expect(map.has(`${SITE}/de${p.path}`)).toBe(false);
      expect(llms, p.path).toContain(`(${SITE}${p.path})`);
      expect(rss, p.path).toContain(`<link>${SITE}${p.path}</link>`);
    }
    expect(rss.match(/<item>/g)!.length).toBe(rss.match(/<\/item>/g)!.length);
  });
});

describe('what the server does with them', () => {
  it('opens them to everybody, from every country, without the shell of the app', async () => {
    for (const p of ['/compare', '/guides', '/compare/signal', '/es/compare/signal', '/es/guides']) {
      const res = await go(p, { 'cf-ipcountry': 'US', [LANDING_TREE_HEADER]: 'desktop' });
      expect([p, res.status, res.headers.get('location'), res.headers.get('x-robots-tag'), res.headers.get(`x-middleware-request-${LANDING_TREE_HEADER}`)]).toEqual([p, 200, null, null, 'read']);
    }
    for (const p of ['/compare/data.json', '/compare/data.csv', '/feed.xml', INDEXNOW_KEY_PATH]) expect([p, (await go(p, { 'cf-ipcountry': 'US' })).status, (await go(p)).headers.get('location')]).toEqual([p, 200, null]);
    expect(new URL((await go('/de/compare/signal')).headers.get('location')!).pathname).toBe('/compare/signal');
  });
  it('the key for the search engines is the file that they ask for', () => {
    expect(readFileSync(`public${INDEXNOW_KEY_PATH}`, 'utf8')).toBe(INDEXNOW_KEY);
    expect(readFileSync('.github/workflows/post-deploy.yml', 'utf8')).toContain('scripts/seo/indexnow.mjs');
    execFileSync('node', ['--check', 'scripts/seo/indexnow.mjs']); execFileSync('node', ['--check', 'scripts/seo/facts-age.mjs']);
  });
  it('gives the same table as data', async () => {
    const lines = (await csv().text()).trim().split('\n'), data = await json().json();
    expect(lines.length).toBe(APPS.length * TOPICS.length + 1);
    expect(data.rows).toHaveLength(APPS.length * TOPICS.length);
    expect(data.what_ledger_chat_lacks).toHaveLength(BEHIND.length);
    expect(JSON.stringify(data)).not.toMatch(/\*\*|\]\(/);
  });
  it('no text can close the tag of the structured data', () => expect(graph({ name: '</script><b>' })).not.toContain('</'));
});

describe('«which one fits me»', () => {
  const apps = APPS.map((a) => ({ id: a.id, name: a.name, meets: Object.fromEntries(TOPICS.map((t) => [t.id, a.facts[t.id].is])) }));
  it('orders by what was marked, and does not favour the one that asks', () => {
    expect(rank(apps, ['calls', 'private'])[0].a.id).not.toBe('ledger-chat');
    expect(rank(apps, ['calls', 'private']).findIndex((x) => x.a.id === 'ledger-chat')).toBeGreaterThan(2);
    expect(rank(apps, ['signup', 'browser', 'files'])[0].a.id).toBe('ledger-chat');
  });
});
