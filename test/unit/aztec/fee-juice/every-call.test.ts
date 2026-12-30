/**
 * Every question of a deposit of AZTEC fails, by turns, and then two of them: to Ethereum, to the wallet and to this device. The laws are
 * those of Add money (../add-money/every-call.test.ts): what is said of the AZTEC is true, what left is found on any device, and it is
 * never sent twice, which here cannot be undone. For the account's own, and for a contact's (/fees), who keeps another list.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FEE_DEPOSIT_MESSAGES, feeSearch, lookForFees, paidFeesStore, runFeeDeposit, settleFeeDeposit, type FeeContext, type FeeDeposit, type FeeDepositReason } from '@/lib/aztec/fee-juice-deposits';
import { Follower } from '@/lib/aztec/deposits/send';
import { STARTED_MS } from '@/lib/aztec/deposits/store';
import { quickMinutes, waitsForEver, type Fault, type Plan } from '../add-money/stage';
import { memory } from '../add-money/world';
import { AZTEC, ME, openFees } from './world';

const PAIRS = Number(process.env.PAIRS ?? 20);
const SEED = Number(process.env.SEED ?? 1);
const L1 = ['readContract', 'simulateContract', 'estimateContractGas', 'waitForTransactionReceipt', 'getBalance', 'estimateFeesPerGas', 'getLogs', 'getBlockNumber', 'getTransactionReceipt', 'getTransaction', 'getTransactionCount'];
const FAULTS: Fault[] = ['fails', 'lost', 'never', 'garbage'];
/** Only the wallet is asked with a limit of time here: Ethereum's client has its own, and gives up as a failure. */
const possible = (name: string | undefined, f: Fault): Fault => (f === 'never' && !/^wallet/.test(name ?? '') ? 'fails' : f);
const dice = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

beforeEach(quickMinutes);
afterEach(() => { vi.restoreAllMocks(); });

type Who = 'own' | 'for a contact';
async function stage(who: Who) {
  const s = await openFees();
  waitsForEver(false);
  const names: string[] = [];
  let plan: Plan = () => null;
  let clock = 0;
  const now = () => Date.now() + clock;
  const ask = async <T>(name: string, go: () => Promise<T>): Promise<T> => {
    names.push(name);
    const fault = plan(names.length);
    if (fault === 'never') { waitsForEver(true); return new Promise<never>(() => {}); }
    if (fault === 'garbage') return undefined as T;
    if (fault === 'lost') await go();
    if (fault) throw Object.assign(new Error('HTTP request failed.'), { name: 'HttpRequestError' });
    return go();
  };
  const l1 = { ...s.l1 } as any;
  for (const f of L1) l1[f] = (a: any) => ask(f, () => s.l1[f](f === 'waitForTransactionReceipt' ? { ...a, timeout: 5_000 } : a));
  const wallet = { ...s.wallet, writeContract: (a: any) => ask(`wallet ${a.functionName}`, () => s.wallet.writeContract(a)) };
  const disk = memory();
  const device = { getItem: disk.getItem, setItem: (k: string, v: string) => { names.push('disk'); if (plan(names.length)) throw new Error('QuotaExceeded'); disk.setItem(k, v); } };
  const secretHash = `0x${'0c'.repeat(32)}`;
  /** A page that is open: it deposits, and it lists what this device knows and Ethereum has. */
  const open = (storage: typeof device | ReturnType<typeof memory> = device) => {
    if (who === 'own') {
      const d = s.make(storage, { now });
      return { deposit: () => d.deposit(l1, wallet, AZTEC), look: () => d.look(l1), list: () => d.store.list() };
    }
    const store = paidFeesStore(storage, s.wallet.account);
    const ctx: FeeContext = { l1, pins: s.pins, store, by: s.wallet.account, search: feeSearch(l1, s.pins, [ME], 0n), ours: async () => [{ recipient: ME, secretHash }], now };
    const follower = new Follower<FeeDeposit>(store, (e, receipt) => settleFeeDeposit(ctx, e, receipt));
    return { deposit: () => runFeeDeposit(ctx, wallet, s.wallet.account, { recipient: ME, secretHash, amount: AZTEC }), look: () => lookForFees(ctx, follower), list: () => store.list() };
  };
  const before = await s.aztecOf(s.wallet.account);
  return {
    names, open, fail: (p: Plan) => { plan = p; waitsForEver(false); }, later: (ms: number) => { clock += ms; },
    /** AZTEC that left the Ethereum wallet, asked past every fault. */
    left: async () => before - (await s.aztecOf(s.wallet.account)),
  };
}
type Stage = Awaited<ReturnType<typeof stage>>;
type Page = ReturnType<Stage['open']>;
const said = (p: Promise<unknown>) => p.then(() => null, (e: any) => e);

function truthful(error: any, left: bigint, where: string): void {
  if (!error) { expect(left, where).toBe(AZTEC); return; }
  expect(error.name, `${where}: ${error.message}`).toBe('FeeDepositError');
  if (left > 0n) expect(FEE_DEPOSIT_MESSAGES[error.reason as FeeDepositReason], where).not.toMatch(/still in your Ethereum|still there|Nothing was moved|was not made/);
}
async function lawful(s: Stage, page: Page, where: string): Promise<void> {
  s.fail(() => null);
  const left = await s.left();
  for (const p of [page, s.open(), s.open(memory())]) {
    await p.look();
    expect(p.list().filter((e) => e.state === 'mined').map((e) => e.amount), where).toEqual(left > 0n ? [String(AZTEC)] : []);
  }
  if (left > 0n) return; // it is on Ethereum, and the screen shows it: another one is another deposit, and the person's to make
  let again = await said(s.open().deposit());
  if (again?.reason === 'open') { s.later(STARTED_MS + 1_000); again = await said(s.open().deposit()); }
  expect(again?.reason ?? 'no error', where).toBe('no error');
  expect(await s.left(), where).toBe(AZTEC);
}

describe.each(['own', 'for a contact'] as const)('a deposit, %s', (who) => {
  it.each(FAULTS)('each question in turn: %s', async (fault) => {
    const good = await stage(who);
    expect(await said(good.open().deposit())).toBeNull();
    const count = good.names.length;
    expect(count).toBeGreaterThan(12);
    for (let at = 1; at <= count; at++) {
      const s = await stage(who);
      const page = s.open();
      s.fail((n) => (n === at ? possible(s.names[n - 1], fault) : null));
      const error = await said(page.deposit());
      const where = `${fault}, question ${at} (${s.names[at - 1]})`;
      truthful(error, await s.left(), where);
      await lawful(s, page, where);
    }
  }, 600_000);

  it('the connection is lost from there on', async () => {
    for (let at = 1; ; at++) {
      const s = await stage(who);
      const page = s.open();
      s.fail((n) => (n >= at ? 'fails' : null));
      const error = await said(page.deposit());
      truthful(error, await s.left(), `from ${at} (${s.names[at - 1]})`);
      await lawful(s, page, `from ${at} (${s.names[at - 1]})`);
      if (!error) { expect(at).toBeGreaterThan(12); break; }
    }
  }, 600_000);

  it('two of them, with nothing to do with each other', async () => {
    const next = dice(SEED);
    for (let k = 0; k < PAIRS; k++) {
      const [a, b] = [1 + Math.floor(next() * 18), 1 + Math.floor(next() * 18)];
      const [fa, fb] = [FAULTS[Math.floor(next() * FAULTS.length)], FAULTS[Math.floor(next() * FAULTS.length)]];
      const s = await stage(who);
      const page = s.open();
      s.fail((n) => (n === a ? possible(s.names[n - 1], fa) : n === b ? possible(s.names[n - 1], fb) : null));
      const error = await said(page.deposit());
      const where = `pair ${k}: ${a} ${fa} (${s.names[a - 1]}), ${b} ${fb} (${s.names[b - 1]})`;
      truthful(error, await s.left(), where);
      await lawful(s, page, where);
    }
  }, 3_000_000);
});
