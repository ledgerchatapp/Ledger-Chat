/**
 * Pages anyone can open without signing in: the documentation, company and
 * legal pages. The terms and the privacy policy in particular must be
 * readable before someone agrees to them.
 *
 * The client gates (TitaniumGate, and ClientLayout deciding whether to wrap a
 * page in LinkedGate) read this list. middleware.ts keeps its own copy in
 * PUBLIC_PATHS because it runs on the Edge runtime; keep the two in step.
 */
export const PUBLIC_CONTENT_PAGES = [
  '/docs',
  '/developers',
  '/blog',
  '/changelog',
  '/status',
  '/contact',
  '/company',
  '/privacy',
  '/terms',
  '/whitepaper',
  '/security/audits',
  '/network/status',
  '/record',
  '/brief',
  '/security',
  '/trust',
  '/everything', // all that the app does (app/everything)
  '/compare', // Ledger Chat next to other messengers (app/compare)
  '/guides', // answers to what people look for (app/guides)
  '/how-it-works', // the landing's explanations (app/how-it-works), public like the landing
  '/play', // Overlap, the game (app/play)
  '/guess', // Guess me (app/guess)
  '/lab', // the laboratory of the blind mailboxes (app/lab)
  '/child-safety', // published child safety standards (Google Play)
  '/account/delete', // how to delete an account; it asks for sign-in itself (Google Play)
  // middleware.ts and TitaniumGate already let anyone in; LinkedGate then sent signed-out visitors to /connect (23 Dec 2026).
  '/join', // an invitation to a community, opened by somebody who has no account yet (app/join)
  '/server', // who runs a server that is not ledgerchat.org, and the way in with an invitation (app/server)
  '/beta', '/alpha', '/fees', '/protocol', '/u',
  '/dashboard', // the page is public; every number on it is computed on the visitor's own device
] as const;

/** True for a public content page or anything beneath it. */
export function isPublicContentPage(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return PUBLIC_CONTENT_PAGES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/**
 * Pages that are only read: no part of them connects a wallet, so the wallet library, which contacts its maker when it starts, is not
 * started there (lib/wallet/walletWindow.ts). A page that comes to use `useWalletWindow` has to leave this list:
 * test/unit/privacy/wallet-library.test.ts follows its imports.
 */
export const PAGES_WITHOUT_WALLET = ['/docs', '/legal', '/status', '/protocol', '/how-it-works', '/everything', '/compare', '/guides', '/security', '/trust', '/brief', '/record', '/child-safety', '/privacy', '/terms', '/u', '/join', '/server'] as const;
export function isPageWithoutWallet(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  // /es/trust is /trust (30 Dec 2026). By hand and not with lib/seo/languages.ts, which the sign-in page would then download: the app has no address with a language.
  const page = pathname.replace(/^\/(es|de|ru|zh)(?=\/|$)/, '') || '/';
  return page === '/' || PAGES_WITHOUT_WALLET.some((p) => page === p || page.startsWith(`${p}/`));
}
