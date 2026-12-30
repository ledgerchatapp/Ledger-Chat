/**
 * What a search engine and the preview of a link get from each page (30 Dec 2026). Each check is a fault that was in production that day
 * with every test green: 46 addresses of the sitemap said that they were a copy of the landing, /chat could be indexed, an address that did
 * not exist answered with the sign-in page, and an invitation opened the sign-in page.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { middleware } from '@/middleware';
import { generateMetadata as joinMetadata } from '@/app/join/[code]/page';
import robots from '@/app/robots';
import sitemap from '@/app/sitemap';
import { isPublicPath as appLets } from '@/components/layout/TitaniumGate';
import { metadataFor } from '@/components/docs/v2/route';
import { NAV } from '@/lib/docs/registry';
import { isPublicContentPage } from '@/lib/routing/publicPages';
 claude/seo-f03-idiomas
import { pageInLanguage } from '@/lib/seo/languages';

 main
import { INDEXED_PAGES, isMissingPage, NOINDEX, pageKind, PAGES, SITE } from '@/lib/seo/routes';

vi.mock('wagmi', () => ({ useAccount: () => ({}) }));
const db = vi.hoisted(() => ({ community: null as Record<string, unknown> | null }));
vi.mock('@/lib/prisma', () => ({ prisma: { community: { findUnique: async () => db.community } } }));

const read = (p: string) => readFileSync(p, 'utf8');
const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', 'app'], { encoding: 'utf8' }).split('\n')
  .filter((f) => /\/(page\.tsx|route\.ts)$/.test(f) || f === 'app/page.tsx').filter((f) => !f.startsWith('app/api/'));
const folder = (f: string) => f.replace(/^app/, '').replace(/\/(page\.tsx|route\.ts)$/, '') || '/';
const fill = (p: string) => p.replace('[slug]', 'overview').replace(/\[\w+\]/g, 'ABC123');
const go = (path: string, headers: Record<string, string> = {}) => middleware(new NextRequest(`${SITE}${path}`, { headers: { accept: 'text/html', ...headers } }));

beforeEach(() => { vi.stubEnv('JWT_SECRET', 'test_secret_key_minimum_32_characters_long_for_ci'); vi.stubEnv('GEOBLOCK_RESTRICTED_COUNTRIES', ''); });
afterEach(() => vi.unstubAllEnvs());

describe('the list of pages', () => {
  it('has every page of app/, and nothing that is gone', () => {
    expect(files.length).toBeGreaterThan(45);
    expect(files.map(folder).filter((p) => !(p in PAGES))).toEqual([]);
    const there = new Set(files.map(folder));
    expect(Object.keys(PAGES).filter((p) => !there.has(p))).toEqual([]);
  });
  it('tells a page from an address that is none', () => {
    expect([pageKind('/join/ABC'), pageKind('/docs/overview'), pageKind('/chat/'), pageKind('/chat/x'), pageKind('/joinx')]).toEqual(['app', 'index', 'app', null, null]);
    for (const p of ['/compare/whatsapp', '/wp-admin', '/chatt']) expect(isMissingPage(p), p).toBe(true);
    for (const p of ['/api', '/api/x', '/.well-known/x', '/guess/opengraph-image', '/opengraph-image', '/agent/install.sh', '/chat', '/settings']) expect(isMissingPage(p), p).toBe(false);
  });
});

describe('the canonical address', () => {
  it('is never given by the root layout: every page below would inherit it', () => {
    expect(read('app/layout.tsx')).not.toMatch(/^\s*(canonical|alternates):/m);
    expect(read('app/layout.tsx')).not.toMatch(/^\s*index: true/m);
  });
  it.each(INDEXED_PAGES)('%s gives its own', (p) => {
    const src = read(p === '/' ? 'app/page.tsx' : `app${p}/page.tsx`);
 claude/seo-f03-idiomas
    expect(src.includes(`generateMetadata = () => publicMetadata({ path: '${p}'`), p).toBe(true);

    expect(src.includes(`canonical: '${p}'`) || src.includes(`shareable({ path: '${p}'`), p).toBe(true);
 main
  });
  it('is its own in each page of the documentation, with a picture for whoever shares it', () => {
    for (const { pages } of NAV) for (const page of pages) {
      const m = metadataFor(page);
      expect(m.alternates?.canonical, page.href).toBe(page.href);
      expect((m.openGraph as { images?: unknown[] }).images?.length, page.href).toBe(1);
    }
  });
});

describe('what a crawler gets', () => {
  // The crawlers of Google, X, Meta and OpenAI read from the United States, which is on the default list of closed countries.
  const CRAWLERS = [{ 'user-agent': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)', 'cf-ipcountry': 'US' }, { 'user-agent': 'OAI-SearchBot/1.4', 'cf-ipcountry': 'US' }, { 'user-agent': 'Twitterbot/1.0' }];
  it('every address of the sitemap: the page, and no word against indexing it', async () => {
    const all = sitemap().map((e) => new URL(e.url).pathname);
    expect(new Set(all).size).toBe(all.length);
    for (const p of INDEXED_PAGES) expect(all, p).toContain(p);
    for (const path of all) {
 claude/seo-f03-idiomas
      expect(pageKind(pageInLanguage(path)?.path ?? path), path).toBe('index');

      expect(pageKind(path), path).toBe('index');
 main
      for (const h of CRAWLERS) {
        const res = await go(path, h);
        expect([path, res.status, res.headers.get('location'), res.headers.get('x-robots-tag')]).toEqual([path, 200, null, null]);
      }
    }
  });
  it('the app: it may be read, and it says that it is not to be indexed', async () => {
    for (const path of ['/chat', '/connect', '/u', '/join/ABC123', '/dashboard', '/direct', '/fees', '/beta']) {
      const res = await go(path);
      expect([path, res.status, res.headers.get('x-robots-tag')]).toEqual([path, 200, NOINDEX]);
    }
    const rules = [robots().rules].flat();
    for (const r of rules) for (const d of [r.disallow ?? []].flat()) for (const [p, kind] of Object.entries(PAGES)) if (kind !== 'file') expect(fill(p).startsWith(d), `${d} hides ${p}`).toBe(false);
  });
  it('an address that does not exist is not the sign-in page, in the server and in the app; one that asks for a session still does', async () => {
    for (const p of ['/compare/nothing', '/wp-login', '/chatt']) {
      const res = await go(p);
      expect([p, res.status, res.headers.get('location')]).toEqual([p, 200, null]); // Next.js writes the 404: scripts/seo/crawl.mjs reads it
      expect(res.headers.get('content-security-policy'), p).toMatch(/nonce-/);
    }
    for (const p of ['/settings', '/communities', '/agent', '/operator']) {
      const res = await go(p);
      expect([p, res.status, new URL(res.headers.get('location')!).pathname]).toEqual([p, 303, '/connect']);
    }
    for (const f of ['components/layout/TitaniumGate.tsx', 'components/layout/ClientLayout.tsx']) expect(read(f), f).toContain('isMissingPage(pathname)');
  });
  it('the headers that could pass for an identity are taken from whoever writes them, also on the way to a 404', async () => {
    const res = await go('/compare/nothing', { 'x-verified-session-address': '0x1', 'x-wallet-address': '0x1' });
    const passed = res.headers.get('x-middleware-override-headers') ?? '';
    expect(passed).not.toMatch(/x-verified-session-address|x-wallet-address/);
  });
});

describe('an invitation', () => {
  const page = read('app/join/[code]/page.tsx');
  it('opens with no account, through the three doors', async () => {
    expect((await go('/join/ABC123')).headers.get('location')).toBeNull();
    expect([appLets('/join/ABC123'), isPublicContentPage('/join/ABC123')]).toEqual([true, true]);
  });
  it('its preview says of a private community that it is one, and nothing of it', async () => {
    const secret = { name: 'Friday plan', description: 'where and when', _count: { members: 7 } };
    db.community = { ...secret, isPrivate: true, communityMls: true };
    const hidden = JSON.stringify(await joinMetadata({ params: Promise.resolve({ code: 'abc123' }) }));
    expect(hidden).toContain('You are invited to a private group');
    expect(hidden).not.toMatch(/Friday plan|where and when|\b7\b|ABC123/i);
    db.community = { ...secret, isPrivate: false, openPosts: true };
    expect(JSON.stringify(await joinMetadata({ params: Promise.resolve({ code: 'abc123' }) }))).toMatch(/Friday plan.*7 members/);
    db.community = null;
    expect(JSON.stringify(await joinMetadata({ params: Promise.resolve({ code: 'abc123' }) }))).toContain('This invitation has expired');
  });
  it('the page asks who it is before it says the name of a private one', () => {
    const body = page.slice(page.indexOf('export default async function'));
    const gate = body.indexOf('if (community.isPrivate && !(await getSession().catch(() => null)))');
    expect(gate).toBeGreaterThan(0);
    for (const word of ['community.name', 'community.description', '_count']) expect(body.indexOf(word), word).toBeGreaterThan(gate);
    expect(page).not.toContain('og-community.png');
  });
});
