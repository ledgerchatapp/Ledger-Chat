// @vitest-environment jsdom
/**
 * The wallet window asks for a sign-in only on /connect, and X and Cancel always close it (30 Dec 2026, lib/wallet/signInWindow.ts).
 * With the library's own code for the sign-in, X and Cancel (@reown/appkit-controllers), and a wallet that never answers.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChainController, ConnectionController, ModalController, ModalUtil, OptionsController, RouterController, SIWXUtil } from '@reown/appkit-controllers';
import { createSIWEConfig } from '@reown/appkit-siwe';
import { letWalletGo, serverOnlyWhile, signInOnlyWhereAsked, staysClosed, walletSignsInHere } from '@/lib/wallet/signInWindow';

const A = '0x1111111111111111111111111111111111111111';
const calls = { session: vi.fn(), signOut: vi.fn(async () => true), verify: vi.fn(async () => true), leave: vi.fn() };
let passkey: string | null = null;
const signingIn = () => walletSignsInHere(passkey);
const install = () => {
  const siwe = createSIWEConfig({
    signOutOnNetworkChange: false, getMessageParams: async () => ({ domain: 'x', uri: 'https://x', chains: [1], statement: '' }), createMessage: () => 'm', getNonce: async () => 'n',
    ...serverOnlyWhile(signingIn, { getSession: calls.session, verifyMessage: calls.verify, signOut: calls.signOut }),
  });
  OptionsController.setSIWX(signInOnlyWhereAsked(siwe.mapToSIWX(), signingIn, calls.leave));
};
const at = (path: string) => window.history.replaceState(null, '', path);
const asks = async (chain: number) => {
  const open = vi.spyOn(ModalController, 'open').mockResolvedValue(undefined as never);
  await SIWXUtil.initializeIfEnabled(`eip155:${chain}:${A}`); return open.mock.calls.some(([o]) => o?.view === 'SIWXSignMessage');
};

beforeEach(() => { passkey = null; Object.values(calls).forEach((f) => f.mockClear()); calls.session.mockReset(); vi.spyOn(ChainController, 'checkIfSupportedNetwork').mockReturnValue(true); install(); });
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); at('/'); });

describe('where it asks', () => {
  it.each(['/chat', '/wallet', '/dashboard', '/'])('not on %s: whatever the network of the wallet, and without asking the server', async (path) => {
    at(path); expect(await asks(8453)).toBe(false); expect(calls.session).not.toHaveBeenCalled(); expect(calls.signOut).not.toHaveBeenCalled();
  });
  it('on /connect, when this account has no session', async () => {
    at('/connect?wallet=1'); calls.session.mockResolvedValue(null); expect(await asks(1)).toBe(true);
  });
  it('on /connect not again for a session made on another network, but yes for the session of another account', async () => {
    at('/connect'); calls.session.mockResolvedValue({ address: A, chainId: 1 }); expect(await asks(8453)).toBe(false);
    calls.session.mockResolvedValue({ address: `0x${'2'.repeat(40)}`, chainId: 1 }); expect(await asks(1)).toBe(true);
  });
  it('never to a passkey account, whose wallet only adds funds', async () => {
    at('/connect'); passkey = `0x${'3'.repeat(40)}`; expect(await asks(1)).toBe(false);
  });
  it('a wallet that disconnects in the chat signs nobody out, and one that connects there with a signature opens no session', async () => {
    const siwx = OptionsController.state.siwx!; const signed = { data: { accountAddress: A, chainId: 'eip155:1' }, message: 'm', signature: '0x' } as never;
    at('/chat'); await SIWXUtil.clearSessions(); await siwx.setSessions([signed]); expect(calls.signOut).not.toHaveBeenCalled(); expect(calls.verify).not.toHaveBeenCalled();
    at('/connect'); await siwx.setSessions([signed]); expect(calls.verify).toHaveBeenCalledTimes(1); await SIWXUtil.clearSessions(); expect(calls.signOut).toHaveBeenCalledTimes(1);
  });
});

describe('it can always be closed', () => {
  beforeEach(() => { at('/connect'); calls.session.mockResolvedValue(null); RouterController.reset('SIWXSignMessage'); vi.spyOn(ConnectionController, 'disconnect').mockReturnValue(new Promise(() => {}) as never); });
  it('with the X', async () => {
    const close = vi.spyOn(ModalController, 'close'); const shake = vi.spyOn(ModalController, 'shake');
    await ModalUtil.safeClose(); expect(close).toHaveBeenCalled(); expect(shake).not.toHaveBeenCalled(); expect(calls.leave).toHaveBeenCalledTimes(1);
  });
  it('with Cancel, although the wallet never answers that it has disconnected', async () => {
    const close = vi.spyOn(ModalController, 'close'); await SIWXUtil.cancelSignMessage(); expect(close).toHaveBeenCalled(); expect(calls.leave).toHaveBeenCalledTimes(1);
  });
  it('and it does not come back by itself, only when somebody asks for it', async () => {
    let tell!: (s: { open: boolean }) => void; const kit = { open: vi.fn(async () => undefined), close: vi.fn(async () => undefined), subscribeState: (f: typeof tell) => { tell = f; } };
    const w = staysClosed(kit); tell({ open: true }); expect(kit.close).not.toHaveBeenCalled();
    w.left(); tell({ open: false }); expect(kit.close).not.toHaveBeenCalled(); tell({ open: true }); expect(kit.close).toHaveBeenCalledTimes(1);
    await w.open(); tell({ open: true }); expect(kit.close).toHaveBeenCalledTimes(1); expect(kit.open).toHaveBeenCalledTimes(1);
  });
  it('and the wallet is let go also when it does not answer, or answers with a failure', async () => {
    vi.useFakeTimers(); const forget = vi.fn(); const done = letWalletGo(() => new Promise(() => {}), forget); await vi.advanceTimersByTimeAsync(1_400); expect(forget).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200); await done; expect(forget).toHaveBeenCalledTimes(1);
    await letWalletGo(() => Promise.reject(new Error('no')), forget); expect(forget).toHaveBeenCalledTimes(2);
  });
});
