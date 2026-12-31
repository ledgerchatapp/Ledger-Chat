import type { Metadata } from 'next';
import { getT } from '@/lib/i18n/server';
import type { Locale } from '@/lib/i18n/locales';
import { getReading } from './reading';
import type { Said } from './pages/types';
import { inLanguage, languagesFor } from './languages';
import { urlLanguage } from './url-language';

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

/** The address of the page itself, and the same page in each language. Never in the root layout: every page below would inherit it (test/unit/seo/routes.test.ts). */
export const alternatesFor = (path: string, locale: Locale | null = null): NonNullable<Metadata['alternates']> => ({ canonical: inLanguage(locale, path), languages: languagesFor(path) });

export interface PublicPage {
  /** With no language: '/trust'. */
  path: string;
  /** In English, with its translations in the dictionaries (test/unit/seo/languages.test.ts asks for them); or in both languages of a page of lib/seo/pages. */
  title: string | Said;
  description: string | Said;
  type?: 'website' | 'article';
  /** The title as it is, without the name of the site after it. */
  whole?: boolean;
  /** A page with a picture of its own (opengraph-image.tsx beside it) says so, and Next.js gives it. */
  ownPicture?: boolean;
  /** Where /feed.xml tells of what is new, for the pages it lists. */
  feed?: boolean;
}

/** Title, description, canonical address, languages, Open Graph and X card of a public page, in the language it is asked for in. */
export async function publicMetadata(o: PublicPage): Promise<Metadata> {
  const [t, locale, reading] = [await getT(), await urlLanguage(), await getReading()];
  const text = (v: string | Said) => (typeof v === 'string' ? t(v) : v[reading]);
  const title = text(o.title), description = text(o.description), picture = o.ownPicture ? {} : { images: [SHARE_IMAGE] };
  return {
    title: o.whole ? { absolute: title } : title,
    description,
    alternates: { ...alternatesFor(o.path, locale), ...(o.feed ? { types: { 'application/rss+xml': '/feed.xml' } } : {}) },
    openGraph: { title, description, url: inLanguage(locale, o.path), siteName: 'Ledger Chat', type: o.type ?? 'website', ...picture },
    twitter: { card: 'summary_large_image', title, description, site: '@ledgerchatapp', creator: '@ledgerchatapp', ...picture },
  };
}
