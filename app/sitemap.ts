import type { MetadataRoute } from "next";
import { NAV } from "@/lib/docs/registry";
import { BLOG_POSTS } from "@/lib/docs/pages/company";
import { LOCALES } from "@/lib/i18n/locales";
import { inLanguage, languagesFor } from "@/lib/seo/languages";

/**
 * The sitemap lists only pages that exist and that describe the product as it
 * is today: the landing page, the pages that lib/seo/routes.ts marks "index"
 * (test/unit/seo/routes.test.ts compares the two) and every page in the
 * documentation registry. Not the sign in page: it is not something to find. It is generated from lib/docs/registry.ts so a page
 * added there appears here without anyone having to remember.
 *
 * The previous version listed routes that never existed (/qd-token,
 * /sovereign-identity, /aztec-sequencer) and superseded legal pages.
 */

const BASE = "https://ledgerchat.org";

export default function sitemap(): MetadataRoute.Sitemap {
  const docs = NAV.flatMap((group) =>
    group.pages.map((page) => ({
      url: `${BASE}${page.href}`,
      lastModified: page.updated,
      changeFrequency: "monthly" as const,
      priority: group.title === "Legal" ? 0.5 : 0.7,
    })),
  );

  const posts = BLOG_POSTS.map((post) => ({
    url: `${BASE}${post.page.href}`,
    lastModified: post.date,
    changeFrequency: "yearly" as const,
    priority: 0.5,
  }));

  const pages: MetadataRoute.Sitemap = [
    { url: `${BASE}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${BASE}/everything`, changeFrequency: "weekly", priority: 0.9 },
    { url: `${BASE}/how-it-works`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${BASE}/play`, changeFrequency: "daily", priority: 0.8 },
    { url: `${BASE}/guess`, changeFrequency: "daily", priority: 0.8 },
    { url: `${BASE}/security`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${BASE}/trust`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${BASE}/record`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${BASE}/status`, changeFrequency: "daily", priority: 0.4 },
    { url: `${BASE}/protocol`, changeFrequency: "daily", priority: 0.4 },
    { url: `${BASE}/brief`, changeFrequency: "monthly", priority: 0.4 },
    { url: `${BASE}/child-safety`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${BASE}/account/delete`, changeFrequency: "yearly", priority: 0.3 },
    ...docs,
    ...posts,
  ];

  // Each page at its address in each language, and each of them names all the others (lib/seo/languages.ts).
  return pages.flatMap((entry) => {
    const path = entry.url.slice(BASE.length), languages = languagesFor(path);
    if (!languages) return [entry];
    const alternates = { languages: Object.fromEntries(Object.entries(languages).map(([l, p]) => [l, BASE + p])) };
    return LOCALES.map((l) => ({ ...entry, url: BASE + inLanguage(l, path), alternates }));
  });
}
