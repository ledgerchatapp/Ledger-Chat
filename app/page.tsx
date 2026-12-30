 claude/seo-f03-idiomas
import { publicMetadata } from '@/lib/seo/metadata';

import type { Metadata } from 'next';
import { SHARE_IMAGE } from '@/lib/seo/metadata';
 main
import { AppHome } from '@/components/edition/AppHome';
import { HomeLanding } from '@/components/landing/site/HomeLanding';

/**
 * Rendered per request because the site's CSP gives every response its own script nonce
 * (middleware.ts): a page generated at build time carries no nonce and its scripts would be
 * refused. The render touches no database.
 *
 * One tree for every screen (components/landing/site/HomeLanding.tsx), drawn on the server. Phones get the light document shell
 * from app/layout.tsx (the middleware marks the request), which this page does not need anything from.
 */
export const dynamic = 'force-dynamic';

// Status from docs/audit/START_HERE.md (21 Dec 2026): cUSDC payments run on Aztec Alpha in a closed beta with a cap
// per payment, and no external audit exists. The chat itself is open to everyone, so "closed alpha" alone misstated it.
// What it is, first, and within what a search result shows (30 Dec 2026). It does not name the network of the messages, which changes (lib/i18n/network.ts).
 claude/seo-f03-idiomas
const TITLE = 'Ledger Chat: private messenger with no phone number';
const DESCRIPTION =
  'Private messenger with no phone number: encrypted direct messages, calls and files. Payments are in a closed beta on Aztec Alpha, with no external audit yet.';

export const generateMetadata = () => publicMetadata({ path: '/', title: TITLE, description: DESCRIPTION, whole: true });

const DESCRIPTION =
  'Private messenger with no phone number: encrypted direct messages, calls and files. Payments are in a closed beta on Aztec Alpha, with no external audit yet.';

export const metadata: Metadata = {
  title: { absolute: 'Ledger Chat: private messenger with no phone number' },
  description: DESCRIPTION,
  alternates: { canonical: '/' },
  openGraph: { title: 'Ledger Chat', description: DESCRIPTION, type: 'website', url: 'https://ledgerchat.org/', siteName: 'Ledger Chat', images: [SHARE_IMAGE] },
  twitter: { card: 'summary_large_image', title: 'Ledger Chat', description: DESCRIPTION, images: [SHARE_IMAGE] },
};
 main

const JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  // The same thing that app/layout.tsx describes on every page: one application, not two.
  '@id': 'https://ledgerchat.org/#app',
  name: 'Ledger Chat',
  applicationCategory: 'CommunicationApplication',
  // A web app: no store app is published (APP_STORES is null).
  operatingSystem: 'Web',
  description: DESCRIPTION,
  url: 'https://ledgerchat.org',
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' },
};

export default function Home() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }} />
      <AppHome />
      <HomeLanding />
    </>
  );
}
