import type { Metadata } from 'next';
import { shareable } from '@/lib/seo/metadata';
import { SiteLanding } from '@/components/landing/site/SiteLanding';

/**
 * /how-it-works (11 Dec 2026): the explanations that made the landing long, moved here unchanged
 * (components/landing/site/SiteLanding.tsx). Rendered per request for the CSP nonce,
 * like the landing (app/page.tsx).
 */
export const dynamic = 'force-dynamic';

const DESCRIPTION =
  'What is encrypted and who can see what: messages encrypted on your device with MLS, private payments proved on your device with Aztec Network, what our server can see, and how to check it.';

const TITLE = 'How Ledger Chat protects a conversation';
export const metadata: Metadata = { title: TITLE, description: DESCRIPTION, ...shareable({ path: '/how-it-works', title: TITLE, description: DESCRIPTION, type: 'article' }) };

export default function HowItWorks() {
  return <SiteLanding />;
}
