 claude/seo-f03-idiomas
import { publicMetadata } from '@/lib/seo/metadata';

import type { Metadata } from 'next';
import { shareable } from '@/lib/seo/metadata';
 main
import { ProtocolDashboard } from '@/components/protocol/ProtocolDashboard';

const TITLE = 'Protocol metrics';
const DESCRIPTION = 'Aggregate figures for Ledger Chat on Aztec Alpha, read from the network when the page loads. Nothing is estimated.';
 claude/seo-f03-idiomas
export const generateMetadata = () => publicMetadata({ path: '/protocol', title: TITLE, description: DESCRIPTION });

export const metadata: Metadata = { title: TITLE, description: DESCRIPTION, ...shareable({ path: '/protocol', title: TITLE, description: DESCRIPTION }) };
 main

/** /protocol — public protocol dashboard. Figures come from GET /api/protocol/metrics. */
export default function ProtocolPage() {
  return <ProtocolDashboard />;
}
