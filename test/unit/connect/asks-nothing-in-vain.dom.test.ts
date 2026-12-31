// @vitest-environment jsdom
/**
 * 31 Dec 2026: each open tab asked /api/auth/session every 15 seconds, signed in or not, for a mark that no screen read, and each answer cost
 * three queries. An app left open for five minutes asks nothing now to know whose account it is.
 */
import { readFileSync } from 'node:fs';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const ME = `0x${'ab'.repeat(20)}`;
const wagmi = { address: undefined as string | undefined, isConnected: false, isConnecting: false, isReconnecting: false, isDisconnected: true, status: 'disconnected' };
vi.mock('wagmi', () => ({ useAccount: () => wagmi }));
vi.mock('@/lib/store/wallet-store', () => ({ useWalletStore: (pick: (s: object) => unknown) => pick({ autoUnlockVault: async () => false }) }));
vi.mock('@/lib/link/channel', () => ({ getSelfLink: () => null }));
vi.mock('@/lib/g8/passkeySession', () => ({ activePasskeyAccount: () => null, isFundingWallet: () => false }));
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true, React });

const asked = vi.fn(async () => new Response('{"authenticated":false,"user":null}'));
// The module is new each time: the old one asked once per page, so a second try of the same test (retry in vitest.config.ts) saw nothing and passed.
beforeEach(() => { vi.resetModules(); vi.useFakeTimers(); vi.stubGlobal('fetch', asked); asked.mockClear(); sessionStorage.clear(); localStorage.clear(); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); Object.assign(wagmi, { address: undefined, isConnected: false }); });

async function fiveMinutes() {
  const { useSystemAccount } = await import('@/hooks/useSystemAccount');
  let seen: ReturnType<typeof useSystemAccount> | undefined;
  const App = () => { seen = useSystemAccount(); return null; };
  const root = createRoot(document.body.appendChild(document.createElement('div')));
  await act(async () => { root.render(React.createElement(App)); });
  await act(async () => { await vi.advanceTimersByTimeAsync(5 * 60_000); });
  const last = seen!;
  await act(async () => root.unmount());
  return last;
}

describe('an open app does not ask the server whose account it is', () => {
  it('with nobody signed in', async () => {
    expect((await fiveMinutes()).isConnected).toBe(false);
    expect(asked).not.toHaveBeenCalled();
  });

  it('with a wallet connected', async () => {
    Object.assign(wagmi, { address: ME, isConnected: true });
    expect((await fiveMinutes()).address).toBe(ME);
    expect(asked).not.toHaveBeenCalled();
  });

  it('with an account kept by this tab', async () => {
    sessionStorage.setItem('system_wallet_addr', ME); sessionStorage.setItem('portfolio_unlocked', 'true');
    expect((await fiveMinutes()).address).toBe(ME);
    expect(asked).not.toHaveBeenCalled();
  });

  it('nor through NextAuth, whose session no screen reads', () => {
    expect(readFileSync('components/Providers.tsx', 'utf8')).not.toMatch(/SessionProvider/);
  });
});
