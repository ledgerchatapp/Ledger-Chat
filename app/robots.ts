import { MetadataRoute } from 'next'
import { testCopy } from '@/lib/site/test-copy'

export default function robots(): MetadataRoute.Robots {
  if (testCopy()) return { rules: { userAgent: '*', disallow: '/' } };
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/admin/', '/api/', '/chat/', '/settings/', '/scan/'],
      },
      {
        userAgent: ['GPTBot', 'ChatGPT-User', 'Google-Extended', 'Anthropic-ai', 'PerplexityBot', 'CCBot', 'grok', 'Grok'],
        allow: ['/llms.txt', '/'],
        disallow: ['/admin/', '/api/', '/chat/', '/settings/', '/scan/'],
      }
    ],
    sitemap: 'https://ledgerchat.org/sitemap.xml',
  }
}
