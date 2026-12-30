/**
 * lib/seo/languages.ts: the public pages at an address of their own in each language (30 Dec 2026).
 *
 * The site has been written in five languages for weeks, and a search engine only knew one: the language came from a cookie or from the
 * browser, on the same address, and a crawler has neither. Now /es/docs/overview is the page in Spanish for everybody, and each page
 * names its others (hreflang). The address with no language stays as it was: it answers in the language of whoever asks, English for a
 * crawler, and nobody is ever sent from one to another.
 *
 * Only pages whose text is translated: not the binding legal texts, which are published in English, nor those with no translation yet.
 * Pure and small: middleware.ts and the browser import it.
 */
import { DEFAULT_LOCALE, HTML_LANG, isLocale, LOCALES, type Locale } from '@/lib/i18n/locales';
import { pageKind } from './routes';

/** Request header set by middleware.ts when the address itself names the language: the links of the page then stay in it. */
export const URL_LANGUAGE_HEADER = 'x-hl-url-language';
/** And the page itself, with no language: what the footer needs to name the others. */
export const PAGE_HEADER = 'x-hl-page';

const ENGLISH_ONLY = new Set([
  // Binding, published in English only: ENGLISH_ONLY_SLUGS of lib/docs/i18n.ts, which test/unit/seo/languages.test.ts compares.
  '/docs/legal-notice', '/docs/terms', '/docs/privacy', '/docs/cookies', '/docs/content-policy', '/docs/disclaimer',
  // Not translated yet.
  '/play', '/brief', '/child-safety', '/account/delete',
]);

/** Whether this page (its address with no language) is written in the five languages. */
export const isTranslated = (path: string): boolean => pageKind(path) === 'index' && !ENGLISH_ONLY.has(path);

const split = (pathname: string): { locale: Locale; path: string } | null => {
  const [, first = '', ...rest] = pathname.split('/');
  return isLocale(first) ? { locale: first, path: `/${rest.join('/')}`.replace(/(.)\/$/, '$1') } : null;
};

/** /es/docs/overview → { locale: 'es', path: '/docs/overview' }. Null for any address that is not a page in another language. */
export function pageInLanguage(pathname: string): { locale: Locale; path: string } | null {
  const at = split(pathname);
  return at && at.locale !== DEFAULT_LOCALE && isTranslated(at.path) ? at : null;
}

/** /es/chat, /es/docs/terms, /en/trust: the page exists, and not at an address with a language. Where it is. */
export function pageWithoutLanguage(pathname: string): string | null {
  const at = split(pathname);
  return at && !pageInLanguage(pathname) && pageKind(at.path) !== null ? at.path : null;
}

/** The address with no language: what the app compares with its lists. The browser says /es/trust where the server says /trust. */
export const withoutLanguage = (pathname: string): string => pageInLanguage(pathname)?.path ?? pathname;

/** The same link inside a language. Links to other sites, to the app and to pages in English only stay as they are. */
export function inLanguage(locale: Locale | null | undefined, href: string): string {
  if (!locale || locale === DEFAULT_LOCALE || !href.startsWith('/') || href.startsWith('//')) return href;
  const end = href.search(/[?#]/), path = end < 0 ? href : href.slice(0, end);
  return isTranslated(path) ? `/${locale}${path === '/' ? '' : path}${end < 0 ? '' : href.slice(end)}` : href;
}

/** Every address of a page, for hreflang and the sitemap. Undefined when it has only one. */
export function languagesFor(path: string): Record<string, string> | undefined {
  if (!isTranslated(path)) return undefined;
  return { ...Object.fromEntries(LOCALES.map((l) => [HTML_LANG[l], inLanguage(l, path)])), 'x-default': path };
}

/** The links of a page made of data: `href` values, and the ones written inside a text as [words](/address). */
export function linksInLanguage<T>(value: T, locale: Locale | null | undefined, key = ''): T {
  if (!locale || locale === DEFAULT_LOCALE) return value;
  if (typeof value === 'string') return (key === 'href' ? inLanguage(locale, value) : value.replace(/\]\((\/[^)\s]*)\)/g, (_m, to: string) => `](${inLanguage(locale, to)})`)) as T;
  if (Array.isArray(value)) return value.map((v) => linksInLanguage(v, locale, key)) as T;
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, linksInLanguage(v, locale, k)])) as T;
  return value;
}
