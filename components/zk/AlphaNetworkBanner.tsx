'use client';

/**
 * AlphaInfoBox: how the private wallet works on Aztec Alpha, inside the wallet. Nothing on the test network.
 *
 * The strip «Aztec Alpha · cUSDC, real value, capped» over the message field went away on 2 January 2027, asked by the operator. What it
 * said is here, and has to be accepted before each payment and agreement: components/chat/AlphaRiskAck.tsx.
 */

import { PRIVATE_ASSET } from '@/lib/payments/private-asset';
import React from 'react';
import { AlertTriangle, Coins, Cpu, Fuel, Undo2 } from 'lucide-react';
import { AZTEC_WALLET_CONFIG } from '@/lib/aztec/wallet/config';
import { useT } from '@/lib/i18n/client';

/** True at build time when Alpha is active. Zero cost when false. */
const ALPHA = AZTEC_WALLET_CONFIG.network === 'mainnet';

/**
 * How the private wallet works on Aztec Alpha, in five plain lines: rendered inside the
 * ZkWalletPanel overview. The token line follows the build (cUSDC for beta members, or for everyone).
 */
export function AlphaInfoBox({ className = '' }: { className?: string }) {
  const t = useT();
  if (!ALPHA) return null;
  const rows: { icon: React.ReactNode; text: string; warn?: boolean }[] = [
    { icon: <Coins size={15} strokeWidth={1.9} />, text: t("Private payments in {phrase}", { phrase: t(PRIVATE_ASSET.phrase) }) },
    { icon: <Cpu size={15} strokeWidth={1.9} />, text: t("Every transfer is proven on this device; amount and recipient stay private") },
    { icon: <Fuel size={15} strokeWidth={1.9} />, text: t("Network fees in Fee Juice, bridged from Ethereum, paid by your own account") },
    { icon: <AlertTriangle size={15} strokeWidth={1.8} />, text: t("No external audit yet. Each payment has a cap; keep amounts small"), warn: true },
    { icon: <Undo2 size={15} strokeWidth={1.9} />, text: t("Transactions cannot be reversed") },
  ];
  return (
    <section className={`lg-card rounded-[24px] border border-[#f2ede4] bg-white ${className}`} aria-label={t("How the private wallet works")}>
      <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-3">
        <p className="text-[16px] font-semibold tracking-[-0.01em] text-[#141900]">{t("How it works")}</p>
        <span className="rounded-full bg-[#F2EDE4] px-2.5 py-0.5 text-[12px] font-medium text-[#626554]">{t("Aztec Alpha")}</span>
      </div>
      <ul className="divide-y divide-[#F2EDE4] border-t border-[#F2EDE4]">
        {rows.map((r) => (
          <li key={r.text} className="flex items-start gap-3 px-5 py-3">
            <span className={`mt-[1px] shrink-0 ${r.warn ? 'text-[#8F5B00]' : 'text-[#626554]'}`} aria-hidden="true">{r.icon}</span>
            <span className={`text-[14px] leading-snug ${r.warn ? 'text-[#8F5B00] font-medium' : 'text-[#4b4f3b]'}`}>{r.text}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
