 claude/seo-f03-idiomas
import { publicMetadata } from '@/lib/seo/metadata';

import type { Metadata } from 'next';
import { shareable } from '@/lib/seo/metadata';
 main
import { Everything } from '@/components/landing/site/Everything';

/** /everything (28 Dec 2026): what Ledger Chat does, thing by thing (lib/landing/capabilities.ts). Rendered per request for the CSP nonce, like the landing (app/page.tsx). */
export const dynamic = 'force-dynamic';

const DESCRIPTION =
  'Everything you can do with Ledger Chat: messages, group calls, large files, private payments, communities and more. Each one with its state today, where it works and the file that shows it.';

const TITLE = 'Everything you can do with Ledger Chat';
 claude/seo-f03-idiomas
export const generateMetadata = () => publicMetadata({ path: '/everything', title: TITLE, description: DESCRIPTION, type: 'article' });

export const metadata: Metadata = { title: TITLE, description: DESCRIPTION, ...shareable({ path: '/everything', title: TITLE, description: DESCRIPTION, type: 'article' }) };
 main

export default function EverythingPage() {
  return <Everything />;
}
