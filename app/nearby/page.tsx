import type { Metadata } from 'next';
import { Suspense } from 'react';
import { NearbyScreen } from '@/components/nearby/NearbyScreen';

/** /nearby: messages by Bluetooth, with no internet (docs/protocol/NEARBY_SPEC.md). Everything it shows is on the phone. */
export const metadata: Metadata = {
  title: 'Nearby · Ledger Chat',
  robots: { index: false, follow: false },
};

export default function NearbyPage() {
  return (
    <Suspense fallback={null}>
      <NearbyScreen />
    </Suspense>
  );
}
