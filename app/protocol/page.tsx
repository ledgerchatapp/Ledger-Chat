import { publicMetadata } from '@/lib/seo/metadata';
import { ProtocolDashboard } from '@/components/protocol/ProtocolDashboard';

const TITLE = 'Protocol metrics';
const DESCRIPTION = 'Aggregate figures for Ledger Chat on Aztec Alpha, read from the network when the page loads. Nothing is estimated.';
export const generateMetadata = () => publicMetadata({ path: '/protocol', title: TITLE, description: DESCRIPTION });

/** /protocol — public protocol dashboard. Figures come from GET /api/protocol/metrics. */
export default function ProtocolPage() {
  return <ProtocolDashboard />;
}
