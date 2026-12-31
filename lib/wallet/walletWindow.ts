/**
 * lib/wallet/walletWindow.ts: when the wallet library (Reown AppKit) starts, and the one way to open its window.
 *
 * Starting it tells Reown that somebody is here, and it used to start in every chat, also for an account that opens with a passkey and
 * has no Ethereum wallet (25 Dec 2026). Now it starts for whoever has a wallet: an account opened with one is signed in, or one was used
 * in this browser. Not for somebody who is not signed in: until 31 Dec 2026 Reown heard of everybody who opened /scan, /beta or a page that
 * does not exist. Nor in the edition without money (lib/edition/play.ts).
 * For everybody else it starts the moment they ask for the window, so nothing that connects a wallet is lost.
 *
 * config/appkit.tsx holds the library and registers here how to start it: this file has no dependency on it, so that a component that
 * only opens the window does not bring it.
 */
import { moneyInApp } from '@/lib/edition/play';
import { isPageWithoutWallet } from '@/lib/routing/publicPages';

export type WalletWindow = { open: (options?: never) => Promise<unknown> };
let start: (() => Promise<WalletWindow | null>) | null = null;
export const registerWalletLibrary = (f: () => Promise<WalletWindow | null>): void => { start = f; };

/** A wallet connected in this browser: wagmi keeps which one in a cookie (config/appkit.tsx), and only the library can bring it back. */
const walletUsedHere = (): boolean => /(?:^|;\s*)wagmi\.recentConnectorId="?[^";]/.test(document.cookie);

/**
 * A wallet connected here through the library, or a person on the way back from the wallet's own app, which the page may not have survived.
 * Not any trace of the library: it writes some as soon as it starts, also for somebody who has no wallet.
 */
const walletOnItsWay = (): boolean => {
  try { return localStorage.getItem('@appkit/connection_status') === 'connected' || localStorage.getItem('WALLETCONNECT_DEEPLINK_CHOICE') !== null; } catch { return false; }
};

/** An account opened with a wallet is signed in here: its signatures and payments ask that wallet. */
const walletAccountOpen = (): boolean => {
  try {
    const s = JSON.parse(localStorage.getItem('system_session_v2') || 'null') as { source?: unknown; exp?: unknown } | null;
    return !!s && s.source !== 'passkey' && Number(s.exp) > Date.now();
  } catch { return false; }
};

/** Whether this page starts the library by itself. Never on the server: it draws nothing with it. */
export function walletLibraryNeeded(pathname: string | null | undefined): boolean {
  if (typeof window === 'undefined' || isPageWithoutWallet(pathname) || !moneyInApp()) return false;
  // Who opens the sign-in has not said that they have a wallet: Reown hears of them when they ask for its window (26 Dec 2026), or when
  // they came to sign in with one (?wallet=1, components/landing/ConnectPage.tsx).
  if (pathname === '/connect') return new URLSearchParams(window.location.search).get('wallet') === '1' || walletUsedHere() || walletOnItsWay();
  return walletUsedHere() || walletOnItsWay() || walletAccountOpen();
}

/** Tells a person who asked for the window that it is coming, or that it did not come (components/providers/WalletWindowNotice.tsx). */
export type WindowWait = 'coming' | 'here' | 'failed';
let tell: (now: WindowWait) => void = () => {};
export const onWalletWindowWait = (f: (now: WindowWait) => void): (() => void) => { tell = f; return () => { if (tell === f) tell = () => {}; }; };
const SAY_AFTER_MS = 600;

/** Opens the wallet window, starting the library first if nothing has. */
export async function openWalletWindow(options?: { view: string }): Promise<void> {
  if (!start) return;
  const slow = setTimeout(() => tell('coming'), SAY_AFTER_MS);
  try {
    const w = await start();
    if (!w) throw new Error('the wallet window did not start');
    await w.open(options as never);
    tell('here');
  } catch (e) { tell('failed'); console.warn('[AppKit]', e); } finally { clearTimeout(slow); }
}
const api = { open: openWalletWindow };
export const useWalletWindow = (): typeof api => api;
