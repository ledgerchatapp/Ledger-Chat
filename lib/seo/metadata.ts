import type { Metadata } from 'next';

/**
 * lib/seo/metadata.ts: what every page for the public says of itself to a search engine and to whoever shares its link.
 *
 * Next.js replaces `openGraph` whole when a page gives its own, so a page that named a title and no picture lost the picture of the
 * site: the links to the documentation were shared bare. SHARE_IMAGE is given by hand wherever a page has no picture of its own.
 */
export const SHARE_IMAGE = {
  url: '/opengraph-image', width: 2400, height: 1260,
  alt: 'Ledger Chat: speak freely, pay privately.',
} as const;

/** The address of the page itself. Never in the root layout: every page below would inherit it (test/unit/seo/routes.test.ts). */
export const alternatesFor = (path: string): NonNullable<Metadata['alternates']> => ({ canonical: path });

/** Canonical address, Open Graph and X card for a page with one title and one description. */
export function shareable(o: { path: string; title: string; description: string; type?: 'website' | 'article' }): Pick<Metadata, 'alternates' | 'openGraph' | 'twitter'> {
  return {
    alternates: alternatesFor(o.path),
    openGraph: { title: o.title, description: o.description, url: o.path, siteName: 'Ledger Chat', type: o.type ?? 'website', images: [SHARE_IMAGE] },
    twitter: { card: 'summary_large_image', title: o.title, description: o.description, site: '@ledgerchatapp', creator: '@ledgerchatapp', images: [SHARE_IMAGE] },
  };
}
