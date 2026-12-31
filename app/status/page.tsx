/**
 * /status — live status of Ledger Chat and of the Aztec network it uses (5 Dec 2026), drawn on the
 * landing's field. Every bar comes from a measurement (lib/status/summary.ts); the raw data is public
 * at /api/status/summary.
 */
import { publicMetadata } from '@/lib/seo/metadata';
import { AmbientField } from '@/components/landing/site/AmbientField';
import { SiteFooter, SiteHeader } from '@/components/landing/site/Chrome';
import { StatusBoard } from '@/components/status/StatusBoard';
import { statusSummary, type StatusSummary } from '@/lib/status/summary';
import site from '@/components/landing/site/site.module.css';

const TITLE = 'Status';
const DESCRIPTION = 'Live status of Ledger Chat and of the Aztec network it uses, measured every few seconds.';
export const generateMetadata = () => publicMetadata({ path: '/status', title: TITLE, description: DESCRIPTION });

export const dynamic = 'force-dynamic';

/** The page already says how things are when it arrives, if it is known soon (it is kept for 20 s). If not, the browser asks: a part that does not answer never holds this page back. */
const SOON_MS = 1_200;
const soon = (): Promise<StatusSummary | null> => Promise.race([
  statusSummary().catch(() => null),
  new Promise<null>((ok) => { setTimeout(() => ok(null), SOON_MS); }),
]);

export default async function StatusPage() {
  const initial = await soon();
  return (
    <div className={site.site} data-site="public">
      <AmbientField />
      <SiteHeader home={false} />
      <main id="main-content" style={{ position: 'relative', zIndex: 1 }}>
        <StatusBoard initial={initial} />
      </main>
      <SiteFooter />
    </div>
  );
}
