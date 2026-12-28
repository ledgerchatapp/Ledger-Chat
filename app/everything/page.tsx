import type { Metadata } from 'next';
import { Everything } from '@/components/landing/site/Everything';

/** /everything (28 Dec 2026): what Ledger Chat does, thing by thing (lib/landing/capabilities.ts). Rendered per request for the CSP nonce, like the landing (app/page.tsx). */
export const dynamic = 'force-dynamic';

const DESCRIPTION =
  'Everything you can do with Ledger Chat: messages, group calls, large files, private payments, communities and more. Each one with its state today, where it works and the file that shows it.';

export const metadata: Metadata = {
  title: 'Everything you can do with Ledger Chat',
  description: DESCRIPTION,
  alternates: { canonical: '/everything' },
  openGraph: { title: 'Everything you can do with Ledger Chat', description: DESCRIPTION, type: 'article', url: 'https://ledgerchat.org/everything' },
};

export default function EverythingPage() {
  return <Everything />;
}
