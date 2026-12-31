"use client";

import { State } from "wagmi";
import ClientWeb3Provider from '@/components/ClientWeb3Provider';

import { WalletConnectionBridge } from "@/components/providers/WalletConnectionBridge";
import { WalletWindowNotice } from "@/components/providers/WalletWindowNotice";
import { MotionConfig } from "framer-motion";

export default function Providers({ children, initialState, cookies }: { children: React.ReactNode, initialState?: State, cookies?: string | null }) {
    return (
        <ClientWeb3Provider cookies={cookies || null}>
            {/* 31 Dec 2026: no session of NextAuth either. Nothing read it, and it asked for it at each load. The session is a cookie that the
                server reads (lib/security/requireWallet.ts). Only Ledger Chat ships: no market websocket (it opened a Binance stream for every visitor), World ID or BSV
                providers. 29 Dec 2026: nor three of an earlier product (settings, language, currency) that no screen read. */}
            <WalletConnectionBridge />
            <WalletWindowNotice />
            {/* Every framer-motion animation follows the system's Reduce Motion setting:
                movement (transform, layout) is skipped and fades stay. */}
            <MotionConfig reducedMotion="user">{children}</MotionConfig>
        </ClientWeb3Provider>
    );
}
