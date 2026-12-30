/**
 * A deposit is some dozens of questions to Ethereum, Shield, the wallet and this device. Here every one of them fails, one
 * by one: once, and from there on. Whatever the moment (docs/plan/PROMPT_ANADIR_DINERO.md, the laws of the money):
 *   1. nobody is told that the money is still in the Ethereum wallet when it left;
 *   2. what left is found again, on this device and on a new one, and can be finished;
 *   3. trying again never sends it twice, and works when nothing had left.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AztecAddress } from '@aztec-labs/aztec.js/addresses';
vi.mock('@/lib/aztec/add-money/claim', async (real) => ({ ...(await real<typeof import('@/lib/aztec/add-money/claim')>()), checkBridge: vi.fn(async (h: any) => { await h.node.ask(); }), claimOutcome: vi.fn(async () => 'claimable'), messageArrived: vi.fn(async () => true), claimInteraction: vi.fn(async (_w, _p, c) => ({ claim: c })) }));
import { STARTED_MS, depositSecret } from '@/lib/aztec/add-money/deposit';
import { ADD_MONEY_MESSAGES, AddMoneyError } from '@/lib/aztec/add-money/errors';
import { SIGN_MS } from '@/lib/aztec/add-money/patience';
import { ShieldApi } from '@/lib/aztec/add-money/shield-api';
import { AddMoneyWallet, type AddMoneyHost } from '@/lib/aztec/add-money/wallet';
import { ORIGIN, USDC, memory, openWorld, shieldService } from './world';

const me = AztecAddress.fromStringUnsafe('0x1cf28fb5c786f5d7587c3a97790cef3d5e4dc453d485efd0b463cb1a8e81fe42');
const TEN = 10n * USDC;
const NET = 9_950_000n;
type Mode = 'once' | 'from there on' | 'done, and the answer is lost';
const L1 = ['readContract', 'simulateContract', 'estimateContractGas', 'waitForTransactionReceipt', 'getBalance', 'estimateFeesPerGas', 'getBlock', 'getLogs', 'getBlockNumber', 'getTransactionReceipt'];
const down = () => Object.assign(new Error('HTTP request failed.'), { name: 'HttpRequestError' });

/** A deposit in which question number `at` fails as `mode` says. */
async function play(at: number, mode: Mode) {
  const w = await openWorld();
  const client = w.as(w.person);
  const names: string[] = [];
  let broken = true;
  let clock = 0;
  const ask = async <T>(name: string, go: () => Promise<T>): Promise<T> => {
    names.push(name);
    const n = names.length;
    if (broken && (mode === 'from there on' ? n >= at : n === at)) {
      if (mode === 'done, and the answer is lost') await go();
      throw down();
    }
    return go();
  };
  const store = memory();
  const storage = { getItem: store.getItem, setItem: (k: string, v: string) => { names.push('disk'); if (broken && (mode === 'from there on' ? names.length >= at : names.length === at)) throw new Error('QuotaExceeded'); store.setItem(k, v); } };
  const l1 = { ...w.pub } as any;
  for (const f of L1) l1[f] = (a: any) => ask(f, () => (w.pub as any)[f](f === 'waitForTransactionReceipt' ? { ...a, timeout: 5_000 } : a));
  const shield = shieldService(w);
  const host: AddMoneyHost = {
    wallet: {}, node: { ask: () => ask('aztec', async () => {}) }, me, pins: w.pins, newDeposits: true, secret: (i) => depositSecret(7n, me, i),
    held: () => ask('held', async () => 0n), assertCanDeposit: () => ask('allowed', async () => {}), assertCanClaim: async () => {}, canPay: () => ask('juice', async () => true), claimAndShield: async () => ({}),
  };
  const open = (s: Pick<Storage, 'getItem' | 'setItem'>) => new AddMoneyWallet(host, l1, s, new ShieldApi((op, p) => ask(`shield ${op}`, () => shield.ask(op, p))), () => Date.now() + clock);
  const signer = { account: w.person.address, chainId: 1, writeContract: (a: any) => ask(`wallet ${a.functionName}`, () => client.writeContract(a)), signMessage: (message: string) => ask('wallet sign', () => client.signMessage({ message })) };
  const deposit = (from: AddMoneyWallet) => from.deposit({ amount: TEN, shown: NET, wallet: signer, origin: ORIGIN }).then(() => null, (e: unknown) => e);
  const wallet = open(storage);
  const before = await w.usdcOf(w.person.address);
  const error = await deposit(wallet);
  const count = names.length;
  const left = before - (await w.usdcOf(w.person.address));
  broken = false;
  return { later: (ms: number) => { clock += ms; }, w, wallet, open, deposit, error, left, count, names, storage, before };
}

afterEach(() => { vi.restoreAllMocks(); });

describe('every question of a deposit fails once, by turns', () => {
  it.each<Mode>(['once', 'from there on', 'done, and the answer is lost'])('%s', async (mode) => {
    const real = globalThis.setTimeout; // the minutes that a wallet has to answer go by at once
    vi.spyOn(globalThis, 'setTimeout').mockImplementation(((f: any, ms?: number, ...a: any[]) => real(f, (ms ?? 0) >= SIGN_MS ? 20 : ms === 3_000 ? 1 : ms, ...a)) as any);
    const { count, error } = await play(Infinity, 'once');
    expect(error).toBeNull();
    expect(count).toBeGreaterThan(25);
    const seen: Record<string, number> = {};
    for (let at = 1; at <= count; at++) {
      const s = await play(at, mode);
      const where = `${mode}, question ${at} (${s.names[at - 1]})`;
      if (s.error) {
        expect(s.error, where).toBeInstanceOf(AddMoneyError);
        const { reason } = s.error as AddMoneyError;
        seen[reason] = (seen[reason] ?? 0) + 1;
        // 1. What it says about the money is true.
        if (s.left > 0n) expect(ADD_MONEY_MESSAGES[reason], where).not.toMatch(/still in your|still there|Nothing was moved|was not made/);
      } else expect(s.left, where).toBe(TEN);
      expect([0n, TEN], where).toContain(s.left);
      // 2. What left is found, here and on a new device.
      for (const w of [s.wallet, s.open(s.storage), s.open(memory())]) {
        const list = (await w.deposits()).filter((d) => d.phase === 'ready');
        expect(list.map((d) => d.net), where).toEqual(s.left > 0n ? [String(NET)] : []);
      }
      // 3. Trying again never sends it twice, and works when nothing had left.
      let again = (await s.deposit(s.open(s.storage))) as AddMoneyError | null;
      if (s.left === 0n && (s.error as AddMoneyError).reason === 'unclear') {
        // The wallet did not say whether it sent it. It did not, but nobody can know: the next one waits its quarter of an hour.
        expect(again?.reason, where).toBe('open');
        s.later(STARTED_MS + 1_000);
        again = (await s.deposit(s.open(s.storage))) as AddMoneyError | null;
      }
      const total = s.before - (await s.w.usdcOf(s.w.person.address));
      expect(total, where).toBe(TEN);
      expect(again?.reason ?? 'no error', where).toBe(s.left > 0n ? 'open' : 'no error');
    }
    expect(Object.keys(seen).length).toBeGreaterThan(1);
    if (process.env.SHOW) console.log(mode, count, seen);
  }, 600_000);
});
