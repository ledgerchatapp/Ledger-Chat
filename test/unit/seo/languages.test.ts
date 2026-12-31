/** The public pages at an address of their own in each language (30 Dec 2026, lib/seo/languages.ts). */
import { readFileSync } from 'node:fs';
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { middleware } from '@/middleware';
import sitemap from '@/app/sitemap';
import { READING_PAGES } from '@/lib/seo/pages';
import { ENGLISH_ONLY_SLUGS } from '@/lib/docs/i18n';
import { FIXED_LOCALE_HEADER } from '@/lib/i18n/locales';
import { readDictionary } from '@/lib/i18n/fragments';
import { inLanguage, isTranslated, languagesFor, linksInLanguage, PAGE_HEADER, pageInLanguage, URL_LANGUAGE_HEADER, withoutLanguage } from '@/lib/seo/languages';
import { alternatesFor } from '@/lib/seo/metadata';
import { INDEXED_PAGES, pageKind, PAGES, pageWithoutLanguage, SITE } from '@/lib/seo/routes';
import { isGeoExemptPath } from '@/lib/security/geoPolicy';

const go = (path: string, headers: Record<string, string> = {}) => middleware(new NextRequest(`${SITE}${path}`, { headers: { accept: 'text/html', ...headers } }));
const passed = (res: Response, name: string) => res.headers.get(`x-middleware-request-${name}`);
beforeEach(() => { vi.stubEnv('JWT_SECRET', 'test_secret_key_minimum_32_characters_long_for_ci'); vi.stubEnv('GEOBLOCK_RESTRICTED_COUNTRIES', ''); });
afterEach(() => vi.unstubAllEnvs());

describe('an address in a language', () => {
  it('is a page of ours, translated', () => {
    expect(pageInLanguage('/es/docs/overview')).toEqual({ locale: 'es', path: '/docs/overview' });
    expect(pageInLanguage('/de')).toEqual({ locale: 'de', path: '/' });
    expect(pageInLanguage('/zh/')).toEqual({ locale: 'zh', path: '/' });
    for (const p of ['/', '/docs/overview', '/en/trust', '/pt/trust', '/es/chat', '/es/docs/terms', '/es/nothing', '/essays', '/es/api/health']) expect(pageInLanguage(p), p).toBeNull();
    expect([withoutLanguage('/es/trust'), withoutLanguage('/es'), withoutLanguage('/chat'), withoutLanguage('/es/chat')]).toEqual(['/trust', '/', '/chat', '/es/chat']);
  });
  it('the texts that bind are in English only, as the documentation says', () => {
    for (const slug of ENGLISH_ONLY_SLUGS) expect(isTranslated(`/docs/${slug}`), slug).toBe(false);
    expect(isTranslated('/docs/community-guidelines')).toBe(true);
  });
  it('the pattern and the list of pages say the same', () => {
    const inEnglishOnly = ['/play', '/brief', '/child-safety', '/account/delete'];
    for (const [page, kind] of Object.entries(PAGES)) { const p = page.replace(/\[\w+\]/, 'overview'); expect(isTranslated(p), p).toBe(kind === 'index' && !inEnglishOnly.includes(p)); }
    for (const p of ['/docs', '/docs/', '/docs/a/b', '/trust/x', '/trustx', '', '/compare/a/b', '/compare/data.json', '/guidesx']) expect(isTranslated(p), p).toBe(false);
    for (const p of INDEXED_PAGES.filter((x) => isTranslated(x))) expect(pageKind(p), p).toBe('index');
  });
  it('a page written in two languages has an address in those two and in no other', () => {
    for (const p of ['/compare', '/guides', ...READING_PAGES.map((x) => x.path)]) {
      expect((['en', 'es', 'de', 'ru', 'zh'] as const).map((l) => isTranslated(p, l)), p).toEqual([true, true, false, false, false]);
      expect(languagesFor(p)).toEqual({ en: p, es: `/es${p}`, 'x-default': p });
    }
    expect([pageInLanguage('/es/compare/signal')?.path, pageInLanguage('/de/compare/signal'), pageWithoutLanguage('/de/compare/signal')]).toEqual(['/compare/signal', null, '/compare/signal']);
    expect([inLanguage('es', '/guides#a'), inLanguage('de', '/guides#a'), inLanguage('es', '/compare/data.csv')]).toEqual(['/es/guides#a', '/guides#a', '/compare/data.csv']);
  });
  it('links stay in the language, except to the app, to other sites and to what is in English only', () => {
    const to = (h: string) => inLanguage('es', h);
    expect(['/', '/#payments', '/docs/pin', '/docs/pin?x=1#y', '/chat', '/docs/terms', '/api/x', 'https://x.com/a', '//evil.example', '#here', 'mailto:a@b.c'].map(to))
      .toEqual(['/es', '/es#payments', '/es/docs/pin', '/es/docs/pin?x=1#y', '/chat', '/docs/terms', '/api/x', 'https://x.com/a', '//evil.example', '#here', 'mailto:a@b.c']);
    expect([inLanguage(null, '/trust'), inLanguage('en', '/trust')]).toEqual(['/trust', '/trust']);
    expect(linksInLanguage({ slug: 'x', items: [{ title: '/trust', href: '/trust', text: 'See [it](/docs/pin) or [this](https://a.b)' }] }, 'de')).toEqual({ slug: 'x', items: [{ title: '/trust', href: '/de/trust', text: 'See [it](/de/docs/pin) or [this](https://a.b)' }] });
  });
});

describe('what the server does with it', () => {
  it('draws the page in that language for everybody, whatever the cookie, the browser or a header made by hand', async () => {
    const res = await go('/es/docs/overview?x=1', { cookie: 'hl_locale=de', 'accept-language': 'ru', [URL_LANGUAGE_HEADER]: 'zh', [FIXED_LOCALE_HEADER]: 'zh', 'x-verified-session-address': '0x1' });
    expect(res.status).toBe(200);
    expect(new URL(res.headers.get('x-middleware-rewrite')!).pathname + new URL(res.headers.get('x-middleware-rewrite')!).search).toBe('/docs/overview?x=1');
    expect([passed(res, FIXED_LOCALE_HEADER), passed(res, URL_LANGUAGE_HEADER), passed(res, PAGE_HEADER)]).toEqual(['es', 'es', '/docs/overview']);
    expect(res.headers.get('content-security-policy')).toMatch(/nonce-/);
    expect(res.headers.get('x-robots-tag')).toBeNull();
    expect(passed(res, 'x-verified-session-address')).toBeNull();
  });
  it('the address with no language is the one it was, and a header made by hand does not change it', async () => {
    const res = await go('/docs/overview', { [URL_LANGUAGE_HEADER]: 'zh' });
    expect([res.headers.get('x-middleware-rewrite'), passed(res, URL_LANGUAGE_HEADER), passed(res, FIXED_LOCALE_HEADER)]).toEqual([null, null, null]);
  });
  it('a page that is not at an address with a language: one step to where it is; and nothing is a 404', async () => {
    for (const [from, to] of [['/es/chat?join=A', '/chat?join=A'], ['/es/docs/terms', '/docs/terms'], ['/en/trust', '/trust'], ['/en', '/']]) {
      const res = await go(from), at = new URL(res.headers.get('location')!);
      expect([from, res.status, at.origin, at.pathname + at.search]).toEqual([from, 308, SITE, to]);
    }
    expect(pageWithoutLanguage('/es/nothing')).toBeNull();
    expect((await go('/es/nothing')).headers.get('location')).toBeNull();
    expect((await go('/es//evil.example')).headers.get('location') ?? SITE).toMatch(/^https:\/\/ledgerchat\.org/);
  });
  it('opens nothing that was closed: each of these pages is open from every country at its own address', async () => {
    for (const p of INDEXED_PAGES.filter((x) => isTranslated(x))) expect(isGeoExemptPath(p), p).toBe(true);
    expect((await go('/es/trust', { 'cf-ipcountry': 'US' })).status).toBe(200);
    expect(new URL((await go('/es/chat', { 'cf-ipcountry': 'US' })).headers.get('location')!).pathname).toBe('/chat');
    expect((await go('/chat', { 'cf-ipcountry': 'US' })).status).toBe(451);
  });
});

describe('what a search engine is told', () => {
  it('each page names the same pages as the others, itself included', () => {
    expect(alternatesFor('/trust', 'es')).toEqual({ canonical: '/es/trust', languages: { en: '/trust', es: '/es/trust', ru: '/ru/trust', de: '/de/trust', 'zh-Hans': '/zh/trust', 'x-default': '/trust' } });
    expect(alternatesFor('/trust').canonical).toBe('/trust');
    expect(languagesFor('/docs/terms')).toBeUndefined();
    const map = sitemap(), urls = map.map((e) => e.url);
    expect(new Set(urls).size).toBe(urls.length);
    for (const u of ['/es', '/es/docs/overview', '/de/trust', '/docs/terms']) expect(urls).toContain(SITE + u);
    expect(urls).not.toContain(`${SITE}/es/docs/terms`);
    for (const e of map) for (const to of Object.values(e.alternates?.languages ?? {})) expect(urls, e.url).toContain(to);
  });
  it('the title and the description of each page are written in each language', () => {
    for (const p of INDEXED_PAGES.filter((x) => isTranslated(x, 'de'))) {
      const src = readFileSync(p === '/' ? 'app/page.tsx' : `app${p}/page.tsx`, 'utf8');
      for (const name of ['TITLE', 'DESCRIPTION']) {
        const text = new RegExp(`const ${name} =\\s*'((?:[^'\\\\]|\\\\.)+)'`).exec(src)?.[1].replace(/\\'/g, "'");
        expect(text, `${p} ${name}`).toBeTruthy();
        for (const l of ['es', 'de', 'ru', 'zh'] as const) expect(readDictionary(l)[text!], `${l}: ${text}`).toBeTruthy();
      }
    }
  });
});
