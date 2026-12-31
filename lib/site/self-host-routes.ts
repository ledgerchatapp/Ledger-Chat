/** lib/site/self-host-routes.ts: what a server that is not ledgerchat.org does with each address (lib/site/self-host.ts). For middleware.ts. */
import { isMoneyPath } from '../security/geoPolicy';
import { pageInLanguage } from '../seo/languages';
import { pageKind } from '../seo/routes';

/** The page that says who runs this server and what it can see (app/server). */
export const SERVER_PAGE = '/server';

/** Public pages that are of the app and not of ledgerchat.org: deleting one's account, and the two games. */
const STAYS = new Set(['/account/delete', '/play', '/guess']);
const under = (pathname: string, p: string) => pathname === p || pathname.startsWith(`${p}/`);

/**
 * `gone` answers 404, a path is where to go instead, and null leaves it as it is. Gifts stay: they are free and live on the server
 * itself.
 */
export function selfHostRoute(address: string): 'gone' | string | null {
  const pathname = pageInLanguage(address)?.path ?? address;
  const api = pathname.startsWith('/api/');
  if (isMoneyPath(pathname) && !under(pathname, '/api/gifts')) return api ? 'gone' : '/chat';
  if (api) return null;
  if (pathname === '/') return '/chat';
  if (STAYS.has(pathname)) return null;
  const ofTheSite = pageKind(pathname) === 'index' || ['/docs', '/legal', '/privacy', '/terms', '/compare', '/guides', '/feed.xml'].some((p) => under(pathname, p));
  return ofTheSite ? SERVER_PAGE : null;
}
