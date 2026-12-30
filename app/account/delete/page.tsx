 claude/seo-f03-idiomas
import { publicMetadata } from '@/lib/seo/metadata';

import type { Metadata } from 'next';
import { shareable } from '@/lib/seo/metadata';
 main
import { DeleteAccountPage } from '@/components/settings/DeleteAccountPage';

/**
 * /account/delete — delete a Ledger Chat account from the web (design 020). Google Play requires a
 * web page where anyone can ask for their account to be deleted without the app; App Store asks for
 * the same inside the app (Settings › Profile and devices › Delete account). Both use DELETE /api/user/account.
 */
const TITLE = 'Delete your account';
const DESCRIPTION = 'Delete your Ledger Chat account and the data our servers hold for it.';
 claude/seo-f03-idiomas
export const generateMetadata = () => publicMetadata({ path: '/account/delete', title: TITLE, description: DESCRIPTION });

export const metadata: Metadata = { title: TITLE, description: DESCRIPTION, ...shareable({ path: '/account/delete', title: TITLE, description: DESCRIPTION }) };
 main

export default function Page() {
  return <DeleteAccountPage />;
}
