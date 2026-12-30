// @vitest-environment jsdom
/**
 * The form that moves DAI into Oxide (components/zk/wallet/oxide/OxideDeposit.tsx): a closed button says why, what is on its way is there,
 * one that was not made holds nothing, and a list that cannot be read has a way on. What happens under it is in deposit.test.ts.
 */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const ADDRESS = '0x70997970C51812dc3A010C7d01b50e0d17dc79C8';
const DAI = 10n ** 18n;
const h = vi.hoisted(() => ({ chain: { id: 1 }, signer: { v: undefined as object | undefined }, switchTo: { fn: null as any } }));
vi.mock('wagmi', () => ({ useAccount: () => ({ address: ADDRESS, isConnected: true }), useChainId: () => h.chain.id, useSwitchChain: () => ({ switchChainAsync: h.switchTo.fn }), useWalletClient: () => ({ data: h.signer.v }) }));
vi.mock('@reown/appkit/react', () => ({ useAppKit: () => ({ open: vi.fn() }) }));
vi.mock('@/lib/aztec/wallet/client', () => ({ humanError: (e: Error) => e.message }));
import { OxideDeposit } from '@/components/zk/wallet/oxide/OxideDeposit';
import { DepositError, type DepositEntry } from '@/lib/aztec/oxide/deposit';
import { DEPOSIT_TEXT } from '@/lib/aztec/oxide/texts';
import { ADD_MONEY_TEXT as SAID } from '@/lib/aztec/add-money/texts';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true, React });
let root: Root | null = null;
const oxide = { asset: { underlying: '0x1', decimals: 18 }, account: `0x${'1c'.repeat(32)}`, deposit: vi.fn(), rebuildDeposits: vi.fn() } as any;
const l1 = { readContract: async () => 10n * DAI, getBalance: async () => DAI, estimateFeesPerGas: async () => ({ maxFeePerGas: 10n ** 9n }) } as any;
const onDone = vi.fn(async () => {});
const show = async (deposits: DepositEntry[] = []) => {
  const box = document.createElement('div'); document.body.append(box); root = createRoot(box);
  await act(async () => { root!.render(React.createElement(OxideDeposit, { oxide, l1, balance: 0n, deposits, onDone, onClose: () => {} })); });
};
const text = () => document.body.textContent ?? '';
const button = (name: string) => [...document.querySelectorAll('button')].find((b) => b.textContent?.includes(name));
const agree = () => act(() => document.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click());
const type = (v: string) => act(() => { const i = document.querySelector<HTMLInputElement>('input:not([type="checkbox"])')!; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(i, v); i.dispatchEvent(new Event('input', { bubbles: true })); });
const one = (over: Partial<DepositEntry>): DepositEntry => ({ id: 'a', index: 0, amount: String(DAI), state: 'sent', l1TxHash: `0x${'ab'.repeat(32)}`, updatedAt: Date.now(), ...over });

beforeEach(() => { vi.spyOn(console, 'warn').mockImplementation(() => {}); h.chain.id = 1; h.switchTo.fn = vi.fn(async () => {}); h.signer.v = { account: { address: ADDRESS }, chain: { id: 1 }, writeContract: async () => '0x' }; oxide.deposit.mockReset().mockResolvedValue({}); oxide.rebuildDeposits.mockReset(); onDone.mockClear(); });
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ''; vi.restoreAllMocks(); });

describe('the form of Oxide', () => {
  it('says what is missing, and opens with the box ticked', async () => {
    await show();
    expect([button(DEPOSIT_TEXT.button)!.disabled, text().includes(SAID.tick)]).toEqual([true, true]);
    agree();
    expect([button(DEPOSIT_TEXT.button)!.disabled, text().includes(SAID.tick)]).toEqual([false, false]);
    await act(async () => { button(DEPOSIT_TEXT.button)!.click(); });
    expect(oxide.deposit.mock.calls[0][0]).toMatchObject({ amount: '1', wallet: { account: ADDRESS, chainId: 1 } });
  });
  it('an amount that can be read in two ways is not guessed: it says so', async () => {
    await show();
    agree();
    type('1.000');
    expect(button(DEPOSIT_TEXT.button)!.disabled).toBe(true);
    expect(text()).toMatch(/thousand|decimal|separator|comma/i);
  });
  it('a wallet that this page cannot reach is said', async () => {
    h.signer.v = undefined;
    await show();
    expect(text()).toContain(SAID.noSigner);
  });
  it('one on its way holds the next one; one that was not made says why, and holds nothing', async () => {
    await show([one({})]);
    agree();
    expect([button(DEPOSIT_TEXT.button)!.disabled, text().includes(DEPOSIT_TEXT.onItsWay)]).toEqual([true, true]);
    act(() => root!.unmount());
    await show([one({ state: 'failed', why: 'unknown' })]);
    agree();
    expect([button(DEPOSIT_TEXT.button)!.disabled, text().includes(DEPOSIT_TEXT.unknown)]).toEqual([false, true]);
  });
  it('a list that cannot be read offers to make it again', async () => {
    oxide.deposit.mockRejectedValue(new DepositError('unreadable'));
    await show();
    agree();
    await act(async () => { button(DEPOSIT_TEXT.button)!.click(); });
    await act(async () => { button(DEPOSIT_TEXT.rebuild)!.click(); });
    expect(oxide.rebuildDeposits).toHaveBeenCalledOnce();
    expect(onDone).toHaveBeenCalledTimes(2);
  });
});
