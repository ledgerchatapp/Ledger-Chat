import React from "react";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import type { DocPage } from "@/lib/docs/types";
import { LEGACY_SLUGS, findDocBySlug } from "@/lib/docs/registry";
import { DocsLayout } from "./DocsLayout";
import { translatePage } from "@/lib/docs/i18n";
import { docsTranslator } from "@/lib/docs/i18n-server";
 claude/seo-f03-idiomas
import type { Locale } from "@/lib/i18n/locales";
import { SHARE_IMAGE, alternatesFor } from "@/lib/seo/metadata";
import { inLanguage } from "@/lib/seo/languages";
import { urlLanguage } from "@/lib/seo/url-language";

import { SHARE_IMAGE, alternatesFor } from "@/lib/seo/metadata";
 main

/** Shared helpers for the routes that render documentation pages. */

export function metadataFor(page: DocPage, locale: Locale | null = null): Metadata {
  // The root layout adds the site name through its title template.
  const title = page.title ?? page.label;
  return {
    title,
    description: page.summary,
 claude/seo-f03-idiomas
    alternates: alternatesFor(page.href, locale),
    openGraph: { title, description: page.summary, url: inLanguage(locale, page.href), siteName: "Ledger Chat", type: "article", images: [SHARE_IMAGE] },

    alternates: alternatesFor(page.href),
    openGraph: { title, description: page.summary, url: page.href, siteName: "Ledger Chat", type: "article", images: [SHARE_IMAGE] },
 main
    twitter: {
      card: "summary_large_image",
      title,
      description: page.summary,
      site: "@ledgerchatapp",
      creator: "@ledgerchatapp",
      images: [SHARE_IMAGE],
    },
  };
}

/** Title and description in the reader's language (lib/docs/i18n.ts). */
export async function docMetadata(slug: string): Promise<Metadata> {
  const entry = findDocBySlug(slug);
  if (!entry) return { title: "Not found" };
  return metadataFor(translatePage(entry.page, await docsTranslator()), await urlLanguage());
}

export function renderDoc(slug: string) {
  const legacy = LEGACY_SLUGS[slug];
  if (legacy) redirect(legacy);
  const entry = findDocBySlug(slug);
  if (!entry) notFound();
  return <DocsLayout current={entry.page.href} page={entry.page} />;
}
