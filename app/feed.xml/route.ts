import { BLOG_POSTS } from '@/lib/docs/pages/company';
import { READING_PAGES } from '@/lib/seo/pages';
import { SITE } from '@/lib/seo/routes';

/** /feed.xml: what is new in the blog, the guides and the comparisons, for a feed reader. In English, as the address with no language is for a machine. */
export const dynamic = 'force-static';
const safe = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toUTCString();

export function GET() {
  const items = [
    ...BLOG_POSTS.map((p) => ({ title: p.title, text: p.summary, path: p.page.href, date: p.date })),
    ...READING_PAGES.map((p) => ({ title: p.title.en, text: p.description.en, path: p.path, date: p.updated })),
  ].sort((a, b) => b.date.localeCompare(a.date));
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>
<title>Ledger Chat</title><link>${SITE}/</link><description>Guides, comparisons and posts about private messaging, by Ledger Chat.</description><language>en</language>
<atom:link href="${SITE}/feed.xml" rel="self" type="application/rss+xml"/><lastBuildDate>${day(items[0].date)}</lastBuildDate>
${items.map((i) => `<item><title>${safe(i.title)}</title><link>${SITE}${i.path}</link><guid isPermaLink="true">${SITE}${i.path}</guid><pubDate>${day(i.date)}</pubDate><description>${safe(i.text)}</description></item>`).join('\n')}
</channel></rss>
`;
  return new Response(xml, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
}
