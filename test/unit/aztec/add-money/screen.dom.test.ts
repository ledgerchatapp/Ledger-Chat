// @vitest-environment jsdom
/**
 * The Add money screen (components/zk/wallet/add-money/AddMoney.tsx): the button opens only when everything it needs is
 * there, the person sees what arrives before signing, and the last step runs once by itself and then only when asked.
 */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const ADDRESS = '0x70997970C51812dc3A010C7d01b50e0d17dc79C8';
const h = vi.hoisted(() => ({
  money: { takesDeposits: true, quote: vi.fn(), held: vi.fn(), canPayClaim: vi.fn(), deposits: vi.fn(), deposit: vi.fn(), finish: vi.fn() } as Record<string, any>,
  account: { address: undefined as string | undefined, isConnected: false }, chain: { id: 1 }, usdc: { v: 0n }, eth: { v: 0n }, host: { v: {} as object | null }, open: vi.fn(),
  wallet: { v: { account: { address: '0x70997970C51812dc3A010C7d01b50e0d17dc79C8' }, chain: { id: 1 }, writeContract: async () => '0x', signMessage: async () => '0x' } as object | undefined },
  l1: {} as any,
}));
h.l1.readContract = async () => h.usdc.v;
h.l1.getBalance = async () => h.eth.v;
h.l1.estimateFeesPerGas = async () => ({ maxFeePerGas: 10n ** 9n });
vi.mock('wagmi', () => ({ useAccount: () => h.account, useChainId: () => h.chain.id, usePublicClient: () => h.l1, useSwitchChain: () => ({ switchChainAsync: vi.fn() }), useWalletClient: () => ({ data: h.wallet.v }) }));
vi.mock('@/lib/aztec/wallet/client', () => ({ getPrivateWallet: () => ({ addMoneyHost: () => h.host.v }), humanError: (e: Error) => `words: ${e.message}` }));
vi.mock('@/lib/aztec/wallet/useAztecWallet', () => ({ useAztecWallet: () => ({ state: { phase: 'ready', aztecAddress: '0x1c' } }) }));
vi.mock('@/lib/aztec/add-money/wallet', () => ({ AddMoneyWallet: class { constructor() { return h.money; } } }));
import { AddMoney } from '@/components/zk/wallet/add-money/AddMoney';
import { registerWalletLibrary } from '@/lib/wallet/walletWindow';
import { AddMoneyError } from '@/lib/aztec/add-money/errors';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true, React }); // BrandedQr is compiled with the classic runtime here
let root: Root | null = null;
const onAddFeeJuice = vi.fn();
const settle = (ms = 0) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const show = async () => { const box = document.createElement('div'); document.body.append(box); root = createRoot(box); act(() => root!.render(React.createElement(AddMoney, { onAddFeeJuice }))); await settle(); };
const text = () => document.body.textContent ?? '';
const button = (name: string) => [...document.querySelectorAll('button')].find((b) => b.textContent?.includes(name));
const type = async (v: string) => {
  const i = document.querySelector<HTMLInputElement>('input:not([type="checkbox"])')!;
  act(() => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(i, v); i.dispatchEvent(new Event('input', { bubbles: true })); });
  await settle(400);
};
const agree = () => act(() => document.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click());
const deposit = (phase: string, id = 'd1') => ({ id, index: 0, amount: '10000000', net: '9950000', state: phase === 'done' ? 'claimed' : 'mined', phase, l1TxHash: `0x${'a'.repeat(64)}`, updatedAt: 1 });

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  Object.assign(h.account, { address: ADDRESS, isConnected: true });
  h.chain.id = 1; h.usdc.v = 25_000_000n; h.eth.v = 10n ** 16n; h.host.v = {};
  h.money.takesDeposits = true;
  for (const f of Object.values(h.money)) if (f !== true) f.mockReset();
  h.money.quote.mockImplementation(async (amount: bigint) => ({ amount, fee: amount / 200n, net: amount - amount / 200n }));
  h.money.held.mockResolvedValue(0n); h.money.canPayClaim.mockResolvedValue(true); h.money.deposits.mockResolvedValue([]);
});
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ''; vi.useRealTimers(); vi.restoreAllMocks(); });
const ready = () => button('Add to my private wallet')?.disabled === false;

describe('before there is money', () => {
  it('without an Ethereum wallet it asks for one, also when the wallet library has not started, and shows no address', async () => {
    const start = vi.fn(async () => ({ open: h.open }));
    registerWalletLibrary(start);
    Object.assign(h.account, { address: undefined, isConnected: false });
    await show();
    expect(start).not.toHaveBeenCalled();
    await act(async () => { button('Connect your Ethereum wallet')!.click(); });
    expect(h.open).toHaveBeenCalledExactlyOnceWith({ view: 'Connect' });
    expect(text()).not.toContain('In Revolut');
  });
  it('shows the way from Revolut, the whole address and its code, and notices the money by itself', async () => {
    h.usdc.v = 0n;
    await show();
    expect(text()).toContain('choose the network Ethereum');
    expect(text().replace(/\s/g, '').toLowerCase()).toContain(ADDRESS.toLowerCase().slice(2));
    act(() => button('Show QR code')!.click());
    expect(document.querySelector('svg[role="img"] title')?.textContent).toBe('QR code of your Ethereum address');
    expect(text()).toContain('0 USDC');
    h.usdc.v = 25_000_000n;
    await settle(15_100);
    expect(text()).toContain('25 USDC');
    expect(text()).not.toContain('In Revolut'); // the address folds away, and stays one tap from here
    expect(button('Show my address')).toBeTruthy();
  });
  it('says when cUSDC is not in this wallet', async () => { h.host.v = null; await show(); expect(text()).toContain('open only to members of the closed beta'); });
});

describe('the button', () => {
  it('opens with an amount, its price and the consent, and passes on what was shown', async () => {
    h.money.deposit.mockResolvedValue({ id: 'd1' });
    await show();
    expect(ready()).toBe(false);
    await type('10');
    expect(document.querySelector('[data-testid="add-money-net"]')?.textContent).toBe('9.95 cUSDC');
    expect(ready()).toBe(false);
    agree();
    expect(ready()).toBe(true);
    await act(async () => { button('Add to my private wallet')!.click(); });
    expect(h.money.deposit).toHaveBeenCalledOnce();
    expect(h.money.deposit.mock.calls[0][0]).toMatchObject({ amount: 10_000_000n, shown: 9_950_000n, origin: window.location.origin, wallet: { account: ADDRESS, chainId: 1 } });
    expect(text()).toContain('It reaches Aztec in 15 to 50 minutes');
    expect(document.querySelector<HTMLInputElement>('input[type="checkbox"]')!.checked).toBe(false); // consent is for one deposit
  });
  it.each<[string, string, () => void, string]>([
    ['less than 1 USDC', '0.5', () => {}, 'At least 1 USDC'],
    ['more than the wallet holds', '26', () => {}, 'does not hold that much USDC'],
    ['more than the test allows', '20', () => { h.money.held.mockResolvedValue(90_000_000n); }, 'At most 100 cUSDC'],
    ['no ETH for the fee', '10', () => { h.eth.v = 1n; }, 'a little more ETH'],
    ['no Fee Juice for the last step', '10', () => { h.money.canPayClaim.mockResolvedValue(false); }, 'does not hold enough'],
    ['a balance that cannot be read', '10', () => { h.money.held.mockRejectedValue(new Error('x')); }, ''],
    ['deposits that cannot be read', '10', () => { h.money.deposits.mockRejectedValue(new Error('x')); }, ''],
    ['Shield closed', '10', () => { h.money.quote.mockRejectedValue(new AddMoneyError('closed')); }, 'Shield is closed to new deposits'],
  ])('stays closed with %s', async (_n, amount, prepare, words) => {
    prepare();
    await show();
    await type(amount);
    agree();
    expect(ready()).toBe(false);
    expect(text()).toContain(words);
  });
  it('with a deposit on its way there is no form, and that deposit comes first', async () => {
    h.money.deposits.mockResolvedValue([deposit('crossing')]);
    await show();
    expect(button('Add to my private wallet')).toBeUndefined();
    expect(text()).toContain('A deposit is on its way');
    expect(text().indexOf('On its way to Aztec')).toBeLessThan(text().indexOf('Move it to this private wallet'));
  });
  it('with new deposits paused it says so, and offers no form', async () => { h.money.takesDeposits = false; await show(); expect(text()).toContain('Adding money is paused'); expect(button('Add to my private wallet')).toBeUndefined(); });
  it('says how much ETH is needed when there is not enough', async () => { h.eth.v = 0n; await show(); expect(text()).toContain('0.0004 ETH'); });
  it('on another network it offers only to change', async () => { h.chain.id = 8453; await show(); expect(button('Add to my private wallet')).toBeUndefined(); expect(button('Switch to Ethereum mainnet')).toBeTruthy(); });
  it('a refusal by Shield leads to Shield, and nothing says it is lost', async () => {
    h.money.deposit.mockRejectedValue(new AddMoneyError('passport'));
    await show(); await type('10'); agree();
    await act(async () => { button('Add to my private wallet')!.click(); });
    expect(text()).toContain('Your USDC is still in your Ethereum wallet.');
    const a = [...document.querySelectorAll('a')].find((x) => x.textContent === 'Open Shield')!;
    expect([a.href, a.rel]).toEqual(['https://shield.human.tech/', 'noopener noreferrer']);
  });
});

describe('the last step', () => {
  it('runs once by itself for a deposit made here; if it fails, only the button tries again', async () => {
    h.money.deposit.mockResolvedValue({ id: 'd1' });
    h.money.finish.mockRejectedValue(new AddMoneyError('claim'));
    await show(); await type('10'); agree();
    await act(async () => { button('Add to my private wallet')!.click(); });
    h.money.deposits.mockResolvedValue([deposit('ready')]);
    await settle(15_100);
    expect(h.money.finish).toHaveBeenCalledExactlyOnceWith('d1');
    await settle(60_000);
    expect(h.money.finish).toHaveBeenCalledOnce();
    expect(text()).toContain('Nothing is lost');
    h.money.finish.mockImplementation(async () => { h.money.deposits.mockResolvedValue([deposit('done')]); });
    await act(async () => { button('Finish the deposit')!.click(); });
    expect(h.money.finish).toHaveBeenCalledTimes(2);
    expect(text()).toContain('Done. The money is in your private balance.');
    expect(button('Finish the deposit')).toBeUndefined();
  });
  it('one found from before waits for the button', async () => {
    h.money.deposits.mockResolvedValue([deposit('ready')]);
    await show();
    await settle(30_000);
    expect(h.money.finish).not.toHaveBeenCalled();
    expect(button('Finish the deposit')!.disabled).toBe(false);
  });
});
