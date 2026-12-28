import type { Metadata, Viewport } from 'next';
import { GuessPage } from '@/components/guess/GuessPage';

/** /guess: Guess me, five picks a day that somebody else tries to guess (docs/product/guess.md). */
// Per request, like every public page: the script nonce of the security policy changes each time.
export const dynamic = 'force-dynamic';

const TITLE = 'Guess me: can you guess my five of today?';
const DESCRIPTION = 'Pick five things, send a link, and see who really knows you. One minute a day, five new questions every day, with no account and nothing to install.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/guess' },
  openGraph: { title: TITLE, description: DESCRIPTION, url: '/guess', type: 'website' },
  twitter: { card: 'summary_large_image', title: TITLE, description: DESCRIPTION },
};
export const viewport: Viewport = { themeColor: '#141900' };

export default function Page() {
  return <GuessPage />;
}
