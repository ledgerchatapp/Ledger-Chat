import type { Metadata } from 'next';
import { DirectScreen } from '@/components/direct/DirectScreen';

/** /direct: messages, voice and video between two devices of the same network, with no internet (docs/protocol/DIRECT_SPEC.md). */
export const metadata: Metadata = {
  title: 'Direct link · Ledger Chat',
  robots: { index: false, follow: false },
};

export default function DirectPage() {
  return <DirectScreen />;
}
