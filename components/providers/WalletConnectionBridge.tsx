"use client";

import { useEffect } from 'react';
import { useSystemAccount } from '@/hooks/useSystemAccount';
import { useWalletStore } from '@/lib/store/wallet-store';
import { useAccount, useDisconnect } from 'wagmi';

/**
 * WalletConnectionBridge
 * 
 * Synchronizes the external Wagmi/RainbowKit connection with the internal 
 * System Wallet Store. This ensures that when a user connects their 
 * wallet via the UI, the entire portfolio system recognizes the identity.
 */
export function WalletConnectionBridge() {
    const { address, isConnected } = useSystemAccount();
    const syncAddress = useWalletStore(state => state.syncAddress);
    const wagmiAccount = useAccount();
    const { disconnect } = useDisconnect();

    // [REMOVED] 15s Force disconnect loop. It causes AppKit to freeze if the user takes longer than 15s to enter their password in MetaMask.

    useEffect(() => {
        // [REVIEWED] Extract handshake address from cookie with strict validation
        const cookies = document.cookie.split('; ');
        const handshakeCookie = cookies.find(row => row.trim().startsWith('system_handshake=0x'));
        const handshakeAddress = handshakeCookie ? handshakeCookie.split('=')[1]?.trim().toLowerCase() : null;
        
        if (isConnected && address) {
            // Priority 1: Direct Web3 Connection (MetaMask/Rainbow/AppKit)
            syncAddress(address.toLowerCase());
        } else if (handshakeAddress && handshakeAddress.startsWith('0x')) {
            // Priority 2: System Handshake (QR Link)
            syncAddress(handshakeAddress);
        } else {
            // State: Purged/Disconnected
            syncAddress(null);
        }
    }, [isConnected, address, syncAddress]);

    // This component is a pure logic bridge - it renders nothing.
    return null;
}
