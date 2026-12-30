// @vitest-environment jsdom
/**
 * The Add money screen when things go wrong (docs/plan/PROMPT_ANADIR_DINERO.md): a connection that comes and goes, answers
 * that arrive late or for somebody else, and a button that must never stay closed without saying why.
 */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const [A, B] = ['0x70997970C51812dc3A010C7d01b50e0d17dc79C8', '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC'];
const h = vi.hoisted(() => ({
  money: {} as Record<string, any>, account: { address: undefined as string | undefined, isConnected: true }, aztec: { v: '0x1c' }, l1: {} as any, open: vi.fn(),
  wallet: { v: undefined as any }, reads: { balance: vi.fn() },
}));
h.l1.readContract = (a: any) => h.reads.balance(a.args[0]);
h.l1.getBalance = async () => 10n ** 16n;
h.l1.estimateFeesPerGas = async () => ({ maxFeePerGas: 10n ** 9n });
vi.mock('wagmi', () => ({ useAccount: () => ({ ...h.account }), useChainId: () => 1, usePublicClient: () => h.l1, useSwitchChain: () => ({ switchChainAsync: vi.fn() }), useWalletClient: () => ({ data: h.wallet.v }) }));
vi.mock('@/lib/aztec/wallet/client', () => ({ getPrivateWallet: () => ({ addMoneyHost: () => ({}) }), humanError: (e: Error) => `words: ${e.message}` }));
vi.mock('@/lib/aztec/wallet/useAztecWallet', () => ({ useAztecWallet: () => ({ state: { phase: 'ready', aztecAddress: h.aztec.v } }) }));
vi.mock('@/lib/aztec/add-money/wallet', () => ({ AddMoneyWallet: class { constructor() { return h.money[h.aztec.v]; } } }));
import { AddMoney } from '@/components/zk/wallet/add-money/AddMoney';
import { AddMoneyError } from '@/lib/aztec/add-money/errors';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true, React });
let root: Root | null = null;
const settle = (ms = 0) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const draw = () => act(() => root!.render(React.createElement(AddMoney, { onAddFeeJuice: vi.fn() })));
const show = async () => { const box = document.createElement('div'); document.body.append(box); root = createRoot(box); draw(); await settle(); };
const text = () => document.body.textContent ?? '';
const button = (name: string) => [...document.querySelectorAll('button')].find((b) => b.textContent?.includes(name));
const type = async (v: string) => {
  const i = document.querySelector<HTMLInputElement>('input:not([type="checkbox"])')!;
  act(() => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(i, v); i.dispatchEvent(new Event('input', { bubbles: true })); });
  await settle(400);
};
const agree = () => act(() => document.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click());
const press = (name: string) => act(async () => { button(name)!.click(); });
const ready = () => button('Add to my private wallet')?.disabled === false;
const deposit = (phase: string, id = 'd1', updatedAt = Date.now()) => ({ id, index: 0, amount: '10000000', net: '9950000', state: phase === 'done' ? 'claimed' : 'mined', phase, l1TxHash: `0x${'a'.repeat(64)}`, updatedAt });
const wallet = (address: string) => ({ account: { address }, chain: { id: 1 }, writeContract: async () => '0x', signMessage: async () => '0x' });
const account = () => ({
  takesDeposits: true, quote: vi.fn(async (amount: bigint) => ({ amount, fee: amount / 200n, net: amount - amount / 200n })), held: vi.fn(async () => 0n), canPayClaim: vi.fn(async () => true),
  deposits: vi.fn(async () => [] as any[]), deposit: vi.fn(), finish: vi.fn(), rebuild: vi.fn(async () => {}),
});
const lost = () => Promise.reject(new AddMoneyError('network'));
const line = (on: boolean) => act(() => { vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(on); window.dispatchEvent(new Event(on ? 'online' : 'offline')); });

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  h.aztec.v = '0x1c'; h.money = { '0x1c': account(), '0x2d': account() };
  h.account.address = A; h.wallet.v = wallet(A);
  h.reads.balance.mockReset().mockImplementation(async () => 25_000_000n);
});
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ''; vi.useRealTimers(); vi.restoreAllMocks(); });

describe('a closed button says why, and opens by itself', () => {
  it.each(['held', 'canPayClaim', 'deposits', 'quote'])('%s could not be read once: it says so, and it is read again', async (what) => {
    const m = h.money['0x1c'];
    const good = m[what].getMockImplementation();
    m[what].mockImplementation(lost);
    await show(); await type('10'); agree();
    expect(ready()).toBe(false);
    expect(text()).toContain('could not be read');
    m[what].mockImplementation(good);
    await settle(16_000);
    expect(ready()).toBe(true);
    expect(text()).not.toContain('could not be read');
  });
  it('without the wallet that signs, or with it on another account, it says so', async () => {
    h.wallet.v = undefined;
    await show(); await type('10'); agree();
    expect(ready()).toBe(false);
    expect(text()).toContain('cannot reach your Ethereum wallet');
    h.wallet.v = wallet(B); draw(); await settle();
    expect(ready()).toBe(false);
    h.wallet.v = wallet(A); draw(); await settle();
    expect(ready()).toBe(true);
  });
  it('Fee Juice that arrives while this is open is noticed', async () => {
    const m = h.money['0x1c'];
    m.canPayClaim.mockImplementation(async () => false);
    await show(); await type('10'); agree();
    expect(text()).toContain('does not hold enough');
    m.canPayClaim.mockImplementation(async () => true);
    await settle(16_000);
    expect(ready()).toBe(true);
  });
});

describe('the connection', () => {
  it('goes away and comes back: it says so, and reads at once when it is back', async () => {
    await show();
    line(false);
    expect(text()).toContain('No connection');
    h.reads.balance.mockImplementation(async () => 40_000_000n);
    line(true); await settle();
    expect(text()).not.toContain('No connection');
    expect(text()).toContain('40 USDC');
  });
  it('is slow: questions do not pile up', async () => {
    h.money['0x1c'].deposits.mockImplementation(() => new Promise(() => {}));
    await show();
    await settle(46_000);
    expect(h.money['0x1c'].deposits).toHaveBeenCalledTimes(1);
    await settle(60_000);
    expect(h.money['0x1c'].deposits.mock.calls.length).toBe(2); // and one that never ends is left behind
  });
  it('fails before sending: the reason is shown and another try is possible', async () => {
    const m = h.money['0x1c'];
    m.deposit.mockImplementation(lost);
    await show(); await type('10'); agree();
    await press('Add to my private wallet'); await settle(400);
    expect(text()).toContain('The connection failed before the deposit was sent. Your USDC is still in your Ethereum wallet.');
    expect(ready()).toBe(true);
  });
});

describe('an answer that comes late', () => {
  it('about another Ethereum account is not shown for this one', async () => {
    let late: (v: bigint) => void = () => {};
    h.reads.balance.mockImplementation((of: string) => (of === A ? new Promise((r) => { late = r; }) : Promise.resolve(3_000_000n)));
    await show();
    h.account.address = B; h.wallet.v = wallet(B); draw(); await settle();
    expect(text()).toContain('3 USDC');
    late(999_000_000n); await settle();
    expect(text()).toContain('3 USDC');
    expect(text()).not.toContain('999 USDC');
  });
  it('about another private account does not show its deposits here', async () => {
    let late: (v: any[]) => void = () => {};
    h.money['0x1c'].deposits.mockImplementation(() => new Promise((r) => { late = r; }));
    await show();
    h.aztec.v = '0x2d'; draw(); await settle();
    late([deposit('ready', 'of-the-other')]); await settle();
    expect(button('Finish the deposit')).toBeUndefined();
  });
});

describe('what is on the screen is true', () => {
  it('after "Shield changed its fee" the new amount is shown, and the next press uses it', async () => {
    const m = h.money['0x1c'];
    await show(); await type('10'); agree();
    m.quote.mockImplementation(async (amount: bigint) => ({ amount, fee: 100_000n, net: amount - 100_000n }));
    m.deposit.mockRejectedValueOnce(new AddMoneyError('fee'));
    await press('Add to my private wallet'); await settle(400);
    expect(document.querySelector('[data-testid="add-money-net"]')?.textContent).toBe('9.9 cUSDC');
    m.deposit.mockResolvedValue({ id: 'd1' });
    await press('Add to my private wallet');
    expect(m.deposit.mock.calls.at(-1)[0].shown).toBe(9_900_000n);
  });
  it('"not confirmed yet" goes away when Ethereum confirms it, and the last step still runs by itself', async () => {
    const m = h.money['0x1c'];
    m.deposit.mockImplementation(async (o: any) => { o.onStep('depositing', `0x${'a'.repeat(64)}`, 'd1'); throw new AddMoneyError('unconfirmed'); });
    m.finish.mockResolvedValue({});
    await show(); await type('10'); agree();
    m.deposits.mockImplementation(async () => [deposit('waiting')]);
    await press('Add to my private wallet');
    expect(text()).toContain('Ethereum has not confirmed it yet');
    m.deposits.mockImplementation(async () => [deposit('crossing')]);
    await settle(16_000);
    expect(text()).not.toContain('Ethereum has not confirmed it yet');
    m.deposits.mockImplementation(async () => [deposit('ready')]);
    await settle(16_000);
    expect(m.finish).toHaveBeenCalledExactlyOnceWith('d1');
  });
  it('a deposit that waits for its last step is never hidden behind a long history', async () => {
    h.money['0x1c'].deposits.mockImplementation(async () => [...Array.from({ length: 12 }, (_, i) => deposit('done', `old${i}`)), deposit('ready', 'mine')]);
    await show();
    expect(button('Finish the deposit')).toBeTruthy();
  });
  it('a deposit that takes hours gets an explanation', async () => {
    h.money['0x1c'].deposits.mockImplementation(async () => [deposit('crossing', 'd1', Date.now() - 3 * 3_600_000)]);
    await show();
    expect(text()).toContain('It is taking longer than usual. Nothing is lost');
  });
  it('a list that cannot be read offers the way out, and works', async () => {
    const m = h.money['0x1c'];
    m.deposits.mockImplementation(async () => { throw new AddMoneyError('unreadable'); });
    m.rebuild.mockImplementation(async () => { m.deposits.mockImplementation(async () => [deposit('ready')]); });
    await show();
    expect(text()).toContain('The list of deposits on this device cannot be read');
    await press('Look for my deposits on Ethereum'); await settle();
    expect(button('Finish the deposit')).toBeTruthy();
    expect(text()).not.toContain('cannot be read');
  });
  it('while the wallet is asked, it says where the question is', async () => {
    h.money['0x1c'].deposit.mockImplementation((o: any) => { o.onStep('approve'); return new Promise(() => {}); });
    await show(); await type('10'); agree();
    await press('Add to my private wallet');
    expect(text()).toContain('the request waits there');
  });
});
