/**
 * lib/seo/routes.ts: every page of the site, once, and what a search engine does with it (30 Dec 2026).
 *
 * Until that day the root layout gave every page the canonical address of the landing, so the documentation told Google that it was
 * a copy of the home page; /chat could be indexed, because robots.txt named "/chat/" and not "/chat"; and an address that did not
 * exist answered with the sign-in page and a 200. Nothing failed: there was no list to compare the site with. This is the list.
 *
 *  - index:  anybody can open it and it belongs in a search engine. In the sitemap, with its own canonical address.
 *  - app:    it exists and it is not for a search engine. X-Robots-Tag says so (middleware.ts), and robots.txt must NOT forbid
 *            reading it: a crawler that cannot read a page never learns that it says "noindex".
 *  - moved:  it only sends somewhere else.
 *  - file:   an answer that is not a page.
 *
 * test/unit/seo/routes.test.ts walks app/ and fails when a page is missing here. Pure and small: middleware.ts imports it.
 */
import { pageInLanguage, splitLanguage } from './languages';

export const SITE = 'https://ledgerchat.org';

export type PageKind = 'index' | 'app' | 'moved' | 'file';

/** The folder of each page under app/, as Next.js names it. */
export const PAGES: Readonly<Record<string, PageKind>> = {
  '/': 'index',
  '/everything': 'index',
  '/how-it-works': 'index',
  '/security': 'index',
  '/trust': 'index',
  '/play': 'index',
  '/guess': 'index',
  '/record': 'index',
  '/protocol': 'index',
  '/status': 'index',
  '/brief': 'index',
  '/compare': 'index',
  '/compare/[app]': 'index',
  '/guides': 'index',
  '/guides/[slug]': 'index',
  '/docs/[slug]': 'index',
  '/docs/whitepaper': 'index',
  '/docs/audits': 'index',
  '/child-safety': 'index',
  '/account/delete': 'index',

  '/chat': 'app',
  '/connect': 'app',
  '/server': 'app',
  '/join/[code]': 'app',
  '/u': 'app',
  '/communities': 'app',
  '/communities/[slug]': 'app',
  '/settings/notifications': 'app',
  '/scan': 'app',
  '/support': 'app',
  '/wallet': 'app',
  '/dashboard': 'app',
  '/fees': 'app',
  '/alpha': 'app',
  '/beta': 'app',
  '/agent': 'app',
  '/agent/chat': 'app',
  '/agent/computer': 'app',
  '/operator': 'app',
  '/open-elsewhere': 'app',
  // In testing until somebody proves them with two real phones (lib/landing/claims.ts); then they become 'index'.
  '/direct': 'app',
  '/nearby': 'app',
  '/lab': 'app',

  '/docs': 'moved',
  '/settings': 'moved',
  '/verify': 'moved',
  '/privacy': 'moved',
  '/terms': 'moved',
  '/legal/cookies': 'moved',
  '/legal/dmca': 'moved',
  '/legal/ownership': 'moved',
  '/legal/privacy': 'moved',
  '/legal/retention': 'moved',
  '/legal/terms': 'moved',

  '/share-target': 'file',
  '/i18n/[file]': 'file',
  '/feed.xml': 'file',
  '/compare/data.json': 'file',
  '/compare/data.csv': 'file',
  '/.well-known/assetlinks.json': 'file',
};

const RULES = Object.entries(PAGES).map(([page, kind]) => ({
  kind, re: new RegExp(`^${page.split('/').map((s) => (/^\[.+\]$/.test(s) ? '[^/]+' : s.replace(/[.]/g, '\\.'))).join('/')}/?$`),
}));

/** What this address is, or null when the site has no such page. A folder with its own name wins over a [slug]. */
export function pageKind(pathname: string): PageKind | null {
  if (Object.prototype.hasOwnProperty.call(PAGES, pathname)) return PAGES[pathname];
  return RULES.find((r) => r.re.test(pathname))?.kind ?? null;
}

/**
 * An address with no page behind it. Next.js answers 404 to it, in the server and for whoever has no session: until 30 December 2026
 * the sign-in page answered instead, so a mistyped link looked like a page that exists. The images and downloads that live beside a
 * page (…/opengraph-image, /agent/install.sh) are not pages and are not said to be missing.
 */
const BESIDE_A_PAGE = /\/(opengraph-image|twitter-image|icon|apple-icon)(-[a-z0-9]+)?$|\.[a-z0-9]{2,12}$/i;
export function isMissingPage(pathname: string): boolean {
  return !pathname.startsWith('/api/') && pathname !== '/api' && !pathname.startsWith('/.well-known') && !BESIDE_A_PAGE.test(pathname) && pageKind(pathname) === null;
}

/** Pages that exist and stay out of search engines, and the addresses that are not pages. */
export const NOINDEX = 'noindex, nofollow';
export const keepOutOfSearch = (pathname: string): boolean => pageKind(pathname) === 'app';

/** The pages of the sitemap with a folder of their own: neither those of the registry of the documentation nor those of lib/seo/pages. */
export const INDEXED_PAGES: readonly string[] = Object.entries(PAGES).filter(([p, k]) => k === 'index' && !p.startsWith('/docs/') && !p.includes('[')).map(([p]) => p);

/** /es/chat, /es/docs/terms, /en/trust: the page exists, and not at an address with a language. Where it is, or null. */
export function pageWithoutLanguage(pathname: string): string | null {
  const at = splitLanguage(pathname);
  return at && !pageInLanguage(pathname) && pageKind(at.path) !== null ? at.path : null;
}
