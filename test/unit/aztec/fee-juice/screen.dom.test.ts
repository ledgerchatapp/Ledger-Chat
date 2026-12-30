// @vitest-environment jsdom
/**
 * The two screens where AZTEC leaves an Ethereum wallet for Fee Juice: the person's own (components/zk/ZkBridgePortal.tsx) and the one
 * that a contact opens from a link (components/zk/FeeSponsor.tsx). What is on its way is on the screen, a closed button says why, and
 * there is always a way on. What happens under them is in deposit.test.ts, with a real portal.
 */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const ADDRESS = '0x70997970C51812dc3A010C7d01b50e0d17dc79C8';
const ME = `0x${'1c'.repeat(32)}`;
const SECRET_HASH = `0x${'0c'.repeat(32)}`;
const AZTEC = 10n ** 18n;
const h = vi.hoisted(() => ({
  account: { address: undefined as string | undefined, isConnected: true }, chain: { id: 1 }, held: { v: 0n as bigint | undefined }, l1: {} as any, switchTo: { fn: null as any },
  signer: { v: undefined as object | undefined }, state: { v: {} as any }, wallet: {} as Record<string, any>, run: { fn: null as any }, look: { fn: null as any },
}));
vi.mock('wagmi', () => ({
  useAccount: () => h.account, useChainId: () => h.chain.id, usePublicClient: () => h.l1, useWalletClient: () => ({ data: h.signer.v }), useDisconnect: () => ({ disconnect: () => {} }),
  useSwitchChain: () => ({ switchChainAsync: h.switchTo.fn, isPending: false }), useBalance: () => ({ data: { formatted: '0.01' } }),
  useReadContract: ({ functionName }: any) => ({ data: functionName === 'decimals' ? 18 : h.held.v, refetch: () => {} }),
}));
vi.mock('@/lib/aztec/wallet/config', async (real) => ({ ...(await real<typeof import('@/lib/aztec/wallet/config')>()), AZTEC_WALLET_CONFIG: { network: 'mainnet' }, networkLabel: () => 'Aztec Alpha' }));
vi.mock('@/lib/aztec/wallet/client', () => ({ getPrivateWallet: () => h.wallet, humanError: (e: Error) => e.message, fmtAztecExact: (v: bigint) => String(v) }));
vi.mock('@/lib/aztec/wallet/useAztecWallet', () => ({ useAztecWallet: () => ({ state: h.state.v, open: vi.fn(), walletConnected: true, sameAccount: true, linkedComputer: false }) }));
vi.mock('@/lib/aztec/fee-juice-deposits', async (real) => ({ ...(await real<typeof import('@/lib/aztec/fee-juice-deposits')>()), runFeeDeposit: (...a: any[]) => h.run.fn(...a), lookForFees: (...a: any[]) => h.look.fn(...a) }));
import { FeeJuiceStation } from '@/components/zk/ZkBridgePortal';
import { FeeSponsor } from '@/components/zk/FeeSponsor';
import { FEE_DEPOSIT_MESSAGES, FeeDepositError, paidFeesStore, type FeeDeposit } from '@/lib/aztec/fee-juice-deposits';
import { ADD_MONEY_TEXT as SAID } from '@/lib/aztec/add-money/texts';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true, React });
let root: Root | null = null;
const settle = (ms = 0) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const show = async (what: any) => { const box = document.createElement('div'); document.body.append(box); root = createRoot(box); act(() => root!.render(what)); await settle(); };
const text = () => document.body.textContent ?? '';
const button = (name: string) => [...document.querySelectorAll('button')].find((b) => b.textContent?.includes(name));
const press = (name: string) => act(async () => { button(name)!.click(); });
const type = (v: string) => act(() => { const i = document.querySelector<HTMLInputElement>('input[inputmode="decimal"]')!; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(i, v); i.dispatchEvent(new Event('input', { bubbles: true })); });
const agree = () => act(() => document.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click());
const one = (over: Partial<FeeDeposit> = {}): FeeDeposit => ({ id: 'd1', recipient: ME, secretHash: SECRET_HASH, index: 0, amount: String(5n * AZTEC), state: 'sent', l1TxHash: `0x${'ab'.repeat(32)}`, updatedAt: Date.now(), ...over });

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  Object.assign(h.account, { address: ADDRESS, isConnected: true });
  h.chain.id = 1; h.held.v = 100n * AZTEC; h.switchTo.fn = vi.fn(async () => {});
  h.signer.v = { account: { address: ADDRESS }, chain: { id: 1 }, writeContract: async () => '0x' };
  h.run.fn = vi.fn(async () => one({ state: 'mined' })); h.look.fn = vi.fn(async () => 0);
  h.state.v = { phase: 'ready', aztecAddress: ME, feeJuice: { balance: 0n, claims: [], plan: 'none', minForTx: 0n, unsettled: [] } };
  Object.assign(h.wallet, { privateFeesAvailable: () => false, refreshFeeJuice: vi.fn(async () => ({})), recoverFeeJuiceClaims: vi.fn(async () => 0), bridgeFeeJuice: vi.fn(async () => {}), rebuildFeeDeposits: vi.fn(async () => {}) });
});
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ''; vi.useRealTimers(); vi.restoreAllMocks(); });

describe('the person\'s own', () => {
  const open = () => show(React.createElement(FeeJuiceStation, { userAddress: ADDRESS }));
  const closed = () => button('Add Fee Juice')!.disabled;

  it('opens with an amount and the consent, and says which of them is missing', async () => {
    await open();
    expect(closed()).toBe(true);
    type('5');
    expect([closed(), text().includes(SAID.tick)]).toEqual([true, true]);
    agree();
    expect([closed(), text().includes(SAID.tick)]).toEqual([false, false]);
    await press('Add Fee Juice');
    expect(h.wallet.bridgeFeeJuice).toHaveBeenCalledOnce();
    expect(h.wallet.bridgeFeeJuice.mock.calls[0][2]).toBe(5n * AZTEC);
  });

  it('looks on Ethereum by itself when it opens, and every half a minute only while one is not confirmed', async () => {
    await open();
    expect(h.wallet.recoverFeeJuiceClaims).toHaveBeenCalledOnce();
    await settle(120_000);
    expect(h.wallet.recoverFeeJuiceClaims).toHaveBeenCalledOnce();
    act(() => root!.unmount());
    h.state.v = { ...h.state.v, feeJuice: { ...h.state.v.feeJuice, unsettled: [one()] } };
    await open();
    await settle(61_000);
    expect(h.wallet.recoverFeeJuiceClaims.mock.calls.length).toBe(4);
  });

  it('one on its way is there with its amount and its link, and holds the button, which says why', async () => {
    h.state.v = { ...h.state.v, feeJuice: { ...h.state.v.feeJuice, unsettled: [one()] } };
    await open();
    type('5'); agree();
    const row = document.querySelector('[data-testid="fee-deposit"]')!;
    expect(row.textContent).toContain('5 AZTEC');
    expect(row.textContent).toContain(SAID.waiting);
    expect(row.querySelector('a')!.href).toBe(`https://etherscan.io/tx/0x${'ab'.repeat(32)}`);
    expect(closed()).toBe(true);
    expect(text()).toContain(FEE_DEPOSIT_MESSAGES.open);
  });

  it.each([['refused', 'Ethereum refused it.'], ['cancelled', SAID.cancelled], ['unknown', SAID.unknown]] as const)('one that was not made (%s) says why, and holds nothing', async (why, words) => {
    h.state.v = { ...h.state.v, feeJuice: { ...h.state.v.feeJuice, unsettled: [one({ state: 'failed', why })] } };
    await open();
    type('5'); agree();
    expect(text()).toContain(SAID.notMade);
    expect(text()).toContain(words);
    expect(closed()).toBe(false);
  });

  it('a list that cannot be read: no new one, and one button that makes it again', async () => {
    h.state.v = { ...h.state.v, feeJuice: { ...h.state.v.feeJuice, unsettled: null } };
    await open();
    type('5'); agree();
    expect(closed()).toBe(true);
    expect(text()).toContain(FEE_DEPOSIT_MESSAGES.unreadable);
    await press(SAID.rebuild);
    expect(h.wallet.rebuildFeeDeposits).toHaveBeenCalledExactlyOnceWith(h.l1);
  });

  it('a wallet that this page cannot reach is said, and not only a grey button', async () => {
    h.signer.v = undefined;
    await open();
    expect(text()).toContain(SAID.noSigner);
  });

  it('a search that fails is said only when somebody is waiting for it', async () => {
    h.wallet.recoverFeeJuiceClaims.mockRejectedValue(new FeeDepositError('search'));
    await open();
    expect(text()).not.toContain(FEE_DEPOSIT_MESSAGES.search);
    act(() => root!.unmount());
    h.state.v = { ...h.state.v, feeJuice: { ...h.state.v.feeJuice, unsettled: [one()] } };
    await open();
    expect(text()).toContain(FEE_DEPOSIT_MESSAGES.search);
  });

  it('after a failure the words are the ones of the deposit, and the list is read again', async () => {
    h.wallet.bridgeFeeJuice.mockRejectedValue(new FeeDepositError('unclear'));
    await open();
    type('5'); agree();
    const before = h.wallet.refreshFeeJuice.mock.calls.length;
    await press('Add Fee Juice');
    expect(document.querySelector('[role="alert"]')!.textContent).toContain(FEE_DEPOSIT_MESSAGES.unclear);
    expect(h.wallet.refreshFeeJuice.mock.calls.length).toBe(before + 1);
  });
});

describe('the one that a contact opens', () => {
  const open = async () => { window.history.replaceState(null, '', `/fees?to=${ME}&h=${SECRET_HASH}`); await show(React.createElement(FeeSponsor)); };
  const put = (e: FeeDeposit) => paidFeesStore(localStorage, ADDRESS).put(e);
  const pay = () => button('AZTEC of fees');

  it('pays the amount to that account once the box is ticked, and says that it is done', async () => {
    await open();
    type('7');
    expect([pay()!.disabled, text().includes(SAID.tick)]).toEqual([true, true]);
    agree();
    await press('Pay 7 AZTEC of fees');
    expect(h.run.fn).toHaveBeenCalledOnce();
    expect(h.run.fn.mock.calls[0][3]).toEqual({ recipient: ME, secretHash: SECRET_HASH, amount: 7n * AZTEC });
    act(() => h.run.fn.mock.calls[0][4]('deposited', `0x${'cd'.repeat(32)}`));
    expect(text()).toContain('Done. The Fee Juice reaches Aztec in a few minutes');
    expect(pay()).toBeUndefined();
  });

  it('the page was closed after the wallet sent it: it is shown when the link is opened again, and it is not paid twice', async () => {
    put(one());
    await open();
    type('5'); agree();
    expect(text()).toContain(FEE_DEPOSIT_MESSAGES.open);
    expect(pay()!.disabled).toBe(true);
    await settle(31_000);
    expect(h.look.fn.mock.calls.length).toBe(2);
  });

  it('what this device knows is there before Ethereum says anything', async () => {
    h.look.fn = vi.fn(() => new Promise(() => {}));
    put(one());
    await open();
    expect(text()).toContain(FEE_DEPOSIT_MESSAGES.open);
  });

  it('one that Ethereum confirmed is said with its amount, and another one can be paid if the person wants', async () => {
    put(one({ state: 'mined', leafIndex: '3', messageHash: `0x${'ee'.repeat(32)}` }));
    await open();
    type('5'); agree();
    expect(text()).toContain('You already sent 5 AZTEC to this account from this wallet. Ethereum confirmed it.');
    expect(pay()!.disabled).toBe(false);
  });

  it('one that Ethereum does not know any more: it never says that it did not leave, only that it was probably not made', async () => {
    put(one({ state: 'failed', why: 'unknown' }));
    await open();
    expect(text()).toContain(`5 AZTEC. ${SAID.notMade}. ${SAID.unknown}`);
    expect(text()).not.toMatch(/did not leave|still in your Ethereum/);
  });

  it('what was paid to somebody else is not said here', async () => {
    put(one({ recipient: `0x${'2d'.repeat(32)}` }));
    await open();
    expect(document.querySelector('[data-testid="fees-paid-before"]')).toBeNull();
  });

  it('on another network the button changes it, also when the wallet gives this page nothing to sign with', async () => {
    h.chain.id = 8453; h.signer.v = undefined;
    await open();
    expect(pay()).toBeUndefined();
    await press('Switch your wallet to Ethereum mainnet');
    expect(h.switchTo.fn).toHaveBeenCalledExactlyOnceWith({ chainId: 1 });
  });

  it('a wallet that this page cannot reach is said; and a list that cannot be read is made again by itself', async () => {
    h.signer.v = undefined;
    localStorage.setItem(`hl.aztec.feejuice.paid.${ADDRESS.toLowerCase()}`, '{broken');
    await open();
    expect(text()).toContain(SAID.noSigner);
    expect(paidFeesStore(localStorage, ADDRESS).list()).toEqual([]);
  });
});
