import { MetadataRoute } from 'next'
import { selfHost } from '@/lib/site/self-host'
import { testCopy } from '@/lib/site/test-copy'
import { SITE } from '@/lib/seo/routes'

/**
 * Only what is not a page is forbidden. /chat, /connect and the rest of the app say "noindex" themselves (X-Robots-Tag, middleware.ts),
 * and a crawler has to be let in to read it. Until 30 December 2026 this file forbade "/chat/", which is not "/chat".
 *
 * The programs of the AI services are named so that nobody wonders whether they may read the public pages: they may, to search and to
 * learn. Names, from what each company publishes (30 Dec 2026): OpenAI, Anthropic, Perplexity, Google, Apple, Common Crawl.
 */
const NOT_PAGES = ['/api/']
const AI = ['OAI-SearchBot', 'ChatGPT-User', 'GPTBot', 'Claude-SearchBot', 'Claude-User', 'ClaudeBot', 'PerplexityBot', 'Perplexity-User', 'Google-Extended', 'Applebot-Extended', 'CCBot']

export default function robots(): MetadataRoute.Robots {
  if (testCopy() || selfHost()) return { rules: { userAgent: '*', disallow: '/' } };
  return {
    rules: [
      { userAgent: '*', allow: '/', disallow: NOT_PAGES },
      { userAgent: AI, allow: '/', disallow: NOT_PAGES },
    ],
    sitemap: `${SITE}/sitemap.xml`,
  }
}
