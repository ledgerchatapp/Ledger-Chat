'use client';
/**
 * /scan. The scanner lives in components/scan/ScanScreen.tsx, in a piece of its own (31 Dec 2026): the reader of codes and the wallet
 * libraries do not hold the page back any more. It is drawn on the server as before, so the browser asks for that piece at once.
 */
import dynamic from 'next/dynamic';

const ScanScreen = dynamic(() => import('@/components/scan/ScanScreen'));

export default function ScanPage() {
  return <ScanScreen />;
}
