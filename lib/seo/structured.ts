/** lib/seo/structured.ts: what a page says of itself in schema.org. Only what the page shows: a kind of result that Google no longer draws (FAQ, HowTo) is not worth its bytes. */
import { SITE } from './routes';

const ORGANIZATION = { '@id': `${SITE}/#organization` } as const;

export const breadcrumbs = (steps: readonly { name: string; path: string }[]) => ({
  '@type': 'BreadcrumbList',
  itemListElement: steps.map((s, i) => ({ '@type': 'ListItem', position: i + 1, name: s.name, item: SITE + s.path })),
});

export const article = (o: { headline: string; description: string; path: string; updated: string; language: string }) => ({
  '@type': 'Article',
  headline: o.headline, description: o.description, inLanguage: o.language,
  mainEntityOfPage: SITE + o.path, datePublished: o.updated, dateModified: o.updated,
  image: `${SITE}/opengraph-image`,
  author: ORGANIZATION, publisher: ORGANIZATION,
});

export const dataset = (o: { name: string; description: string; path: string; updated: string }) => ({
  '@type': 'Dataset',
  name: o.name, description: o.description, url: SITE + o.path, dateModified: o.updated, isAccessibleForFree: true,
  creator: ORGANIZATION, license: 'https://opensource.org/licenses/MIT',
  distribution: [['data.csv', 'text/csv'], ['data.json', 'application/json']].map(([f, encodingFormat]) => ({ '@type': 'DataDownload', encodingFormat, contentUrl: `${SITE}/compare/${f}` })),
});

/** `<` is escaped so that no text can close the tag it is written in. */
export const graph = (...parts: object[]): string => JSON.stringify({ '@context': 'https://schema.org', '@graph': parts }).replace(/</g, '\\u003c');
