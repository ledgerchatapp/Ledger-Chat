// @vitest-environment jsdom
/**
 * The Add money screen when something goes wrong while the person does something else (docs/plan/PROMPT_ANADIR_DINERO.md, Part 5):
 * it finishes on another device, another account is opened, a deposit that was not made in the end, and an answer that is out of sight.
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
  deposits: vi.fn(async () => [] as any[]), known: vi.fn(async () => [] as any[]), deposit: vi.fn(), finish: vi.fn(), rebuild: vi.fn(async () => {}),
});

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  h.aztec.v = '0x1c'; h.money = { '0x1c': account(), '0x2d': account() };
  h.account.address = A; h.wallet.v = wallet(A);
  h.reads.balance.mockReset().mockImplementation(async () => 25_000_000n);
});
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ''; vi.useRealTimers(); vi.restoreAllMocks(); });

const scrolled = vi.fn();
beforeEach(() => { scrolled.mockReset(); Element.prototype.scrollIntoView = scrolled as any; });
const not = (why: string, id = 'n1') => ({ ...deposit('failed', id), state: 'failed', why });

describe('an amount that cannot be used says why', () => {
  it.each([['1.000', 'Write a thousand as 1000'], ['1,000.50', 'Use one decimal point'], ['1.1234567', 'Too many decimals: 6 at most']])('%s', async (typed, words) => {
    await show(); await type(typed); agree();
    expect(ready()).toBe(false);
    expect(text()).toContain(words);
  });
  it('and a box that is not ticked is asked for', async () => {
    await show(); await type('10');
    expect(ready()).toBe(false);
    expect(text()).toContain('Tick the box');
    agree();
    expect(text()).not.toContain('Tick the box');
  });
});

describe('a deposit that was not made in the end', () => {
  it.each([['refused', 'Ethereum refused it'], ['cancelled', 'cancelled or replaced'], ['unknown', 'does not know it any more']])('%s: it is said, and another one can be made', async (why, words) => {
    h.money['0x1c'].deposits.mockImplementation(async () => [not(why)]);
    await show(); await type('10'); agree();
    expect(text()).toContain(words);
    expect(button('Finish the deposit')).toBeUndefined();
    expect(ready()).toBe(true);
  });
  it('next to nothing from somebody else does not close the form, and is under what is ours', async () => {
    h.money['0x1c'].deposits.mockImplementation(async () => [{ ...deposit('crossing', 'gift'), amount: '1', net: '1' }]);
    await show(); await type('10'); agree();
    expect(ready()).toBe(true);
  });
});

describe('Ethereum takes long to say which deposits there are', () => {
  it('those of this device are there at once, with their button, and it can be pressed', async () => {
    const m = h.money['0x1c'];
    m.deposits.mockImplementation(() => new Promise(() => {}));
    m.known.mockImplementation(async () => [deposit('ready')]);
    m.finish.mockImplementation(async () => { m.known.mockImplementation(async () => [deposit('done')]); });
    await show();
    expect(text()).toContain('Arrived on Aztec: one step left');
    await press('Finish the deposit'); await settle();
    expect(m.finish).toHaveBeenCalledOnce();
    expect(button('Finish the deposit')).toBeUndefined(); // not offered again by a list from before
    expect(text()).toContain('In your wallet');
  });
  it('a new one waits for it, and says what for', async () => {
    let answer = (_: any[]) => {};
    h.money['0x1c'].deposits.mockImplementation(() => new Promise((r) => { answer = r; }));
    await show(); await type('10'); agree();
    expect(ready()).toBe(false);
    expect(text()).toContain('Looking on Ethereum for deposits you made before');
    answer([]); await settle();
    expect(text()).not.toContain('Looking on Ethereum');
    expect(ready()).toBe(true);
  });
});

describe('it finishes somewhere else', () => {
  it('"it reaches Aztec in 15 to 50 minutes" is not said of money that is already here', async () => {
    const m = h.money['0x1c'];
    m.deposit.mockResolvedValue({ id: 'd1' });
    m.finish.mockImplementation(() => new Promise(() => {}));
    await show(); await type('10'); agree();
    m.deposits.mockImplementation(async () => [deposit('crossing')]);
    await press('Add to my private wallet'); await settle();
    expect(text()).toContain('15 to 50 minutes');
    m.deposits.mockImplementation(async () => [deposit('done')]);
    await settle(16_000);
    expect(text()).not.toContain('15 to 50 minutes');
  });
  it('"the last step did not go through" goes away when it did', async () => {
    const m = h.money['0x1c'];
    m.deposits.mockImplementation(async () => [deposit('ready')]);
    m.finish.mockRejectedValue(new AddMoneyError('claim'));
    await show();
    await press('Finish the deposit'); await settle();
    expect(text()).toContain('The last step did not go through');
    m.deposits.mockImplementation(async () => [deposit('done')]);
    await settle(16_000);
    expect(text()).not.toContain('The last step did not go through');
  });
  it('the wallet never said yes, and it had: the last step still runs by itself', async () => {
    const m = h.money['0x1c'];
    m.deposit.mockImplementation(async (o: any) => { o.onStep('deposit', undefined, 'd1'); throw new AddMoneyError('unclear'); });
    m.finish.mockResolvedValue({});
    await show(); await type('10'); agree();
    m.deposits.mockImplementation(async () => [deposit('waiting')]);
    await press('Add to my private wallet');
    m.deposits.mockImplementation(async () => [deposit('ready')]);
    await settle(16_000);
    expect(m.finish).toHaveBeenCalledExactlyOnceWith('d1');
  });
});

describe('another private account is opened in the middle', () => {
  it('what happens to the first one is not said under the second, and the second can be used', async () => {
    let fail: (e: unknown) => void = () => {};
    h.money['0x1c'].deposit.mockImplementation((o: any) => { o.onStep('approve'); return new Promise((_, no) => { fail = no; }); });
    await show(); await type('10'); agree();
    await press('Add to my private wallet');
    expect(text()).toContain('Approve this exact amount');
    h.aztec.v = '0x2d'; draw(); await settle();
    expect(text()).not.toContain('Approve this exact amount');
    fail(new AddMoneyError('approval')); await settle();
    expect(text()).not.toContain('The approval did not go through');
    await type('5'); agree();
    expect(ready()).toBe(true);
  });
});

describe('what it says can be seen', () => {
  it('each step and each error is brought into view: the button may be at the edge of the screen, or far above', async () => {
    const m = h.money['0x1c'];
    m.deposit.mockImplementation((o: any) => { o.onStep('sign'); return new Promise(() => {}); });
    await show(); await type('10'); agree();
    expect(scrolled).not.toHaveBeenCalled(); // not while the person reads or types
    await press('Add to my private wallet');
    expect(scrolled).toHaveBeenCalled();
  });
  it('also when the last step fails, whose button is at the top', async () => {
    const m = h.money['0x1c'];
    m.deposits.mockImplementation(async () => [deposit('ready')]);
    m.finish.mockRejectedValue(new AddMoneyError('claim'));
    await show();
    scrolled.mockReset();
    await press('Finish the deposit'); await settle();
    expect(scrolled).toHaveBeenCalled();
  });
  it('no Fee Juice for the last step: the way to add it is there', async () => {
    const m = h.money['0x1c'];
    m.deposits.mockImplementation(async () => [deposit('ready')]);
    m.finish.mockRejectedValue(new AddMoneyError('lastjuice' as never));
    await show();
    await press('Finish the deposit'); await settle();
    expect(button('Add Fee Juice')).toBeTruthy();
  });
  it('drawn twice, as React does while developing, it reads and works the same', async () => {
    const box = document.createElement('div'); document.body.append(box); root = createRoot(box);
    act(() => root!.render(React.createElement(React.StrictMode, null, React.createElement(AddMoney, { onAddFeeJuice: vi.fn() }))));
    await settle(); await type('10'); agree();
    expect(ready()).toBe(true);
  });
  it('the clock of the device goes back an hour: it goes on reading', async () => {
    const m = h.money['0x1c'];
    await show();
    m.deposits.mockImplementation(() => new Promise(() => {}));
    await settle(16_000);
    const calls = m.deposits.mock.calls.length;
    vi.setSystemTime(Date.now() - 3_600_000);
    await settle(80_000);
    expect(m.deposits.mock.calls.length).toBeGreaterThan(calls);
  });
});
