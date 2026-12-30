/**
 * A deposit whose every question can be made to fail, for every-call, every-pair and every-finish.test.ts (../fee-juice has its own). The questions are counted in
 * the order in which they are asked, to Ethereum, Shield, Aztec, the wallet and this device: a new one in the code enters by itself.
 */
import { expect, vi } from 'vitest';
import { AztecAddress } from '@aztec-labs/aztec.js/addresses';
import { STARTED_MS, depositSecret } from '@/lib/aztec/add-money/deposit';
import { ADD_MONEY_MESSAGES, type AddMoneyReason } from '@/lib/aztec/add-money/errors';
import { ASK_MS } from '@/lib/aztec/add-money/patience';
import { ShieldApi } from '@/lib/aztec/add-money/shield-api';
import { ARRIVED_MS, AddMoneyWallet, type AddMoneyHost } from '@/lib/aztec/add-money/wallet';
import { PAUSES_MS, WITNESS } from '@/lib/aztec/l1-logs';
import { ORIGIN, USDC, memory, openWorld, shieldService } from './world';

const me = AztecAddress.fromStringUnsafe('0x1cf28fb5c786f5d7587c3a97790cef3d5e4dc453d485efd0b463cb1a8e81fe42');
export const TEN = 10n * USDC;
export const NET = 9_950_000n;
/** lost: it was done, and the answer did not come back. garbage: an answer that is nothing. never: nobody answers, as when the page is closed right then. */
export type Fault = 'fails' | 'lost' | 'never' | 'garbage';
export type Plan = (question: number) => Fault | null;
const L1 = ['readContract', 'simulateContract', 'estimateContractGas', 'waitForTransactionReceipt', 'getBalance', 'estimateFeesPerGas', 'getBlock', 'getLogs', 'getBlockNumber', 'getTransactionReceipt', 'getTransaction', 'getTransactionCount'];
type Device = Pick<Storage, 'getItem' | 'setItem'>;

/** Whether somebody was asked and is never going to answer. */
let hung = false;
export const waitsForEver = (is: boolean): void => { hung = is; };
/**
 * The minutes that somebody has to answer go by at once, but only when they are never going to: on a busy machine an answer that is on
 * its way may take longer than any short time chosen here. Ethereum's own waits (3 minutes) stay as they are.
 */
export function quickMinutes(): void {
  const real = globalThis.setTimeout;
  vi.spyOn(globalThis, 'setTimeout').mockImplementation(((f: any, ms: number = 0, ...a: any[]) => {
    if ((ms < ASK_MS && ms !== ARRIVED_MS) || ms === 180_000) return real(f, ms === 3_000 || PAUSES_MS.includes(ms) ? 1 : ms, ...a);
    const id = setInterval(() => { if (hung) { clearInterval(id); f(...a); } }, 5);
    id.unref();
    return id;
  }) as any);
}

/** `refused`: the server of the app refuses every search for deposits, and two spare ones are behind it. Their questions can fail too. */
export async function openStage(o: { refused?: boolean } = {}) {
  hung = false;
  const w = await openWorld();
  const client = w.as(w.person);
  const names: string[] = [];
  let plan: Plan = () => null;
  let clock = 0;
  /** What Aztec knows of the last step: claimed once, and the fee paid each time that it was sent. */
  const aztec = { claimed: false, paid: 0 };
  const down = () => Object.assign(new Error('HTTP request failed.'), { name: 'HttpRequestError' });
  const ask = async <T>(name: string, go: () => Promise<T>): Promise<T> => {
    names.push(name);
    const fault = plan(names.length);
    if (fault === 'never') { hung = true; return new Promise<never>(() => {}); }
    if (fault === 'garbage') return undefined as T;
    if (fault === 'lost') await go();
    if (fault) throw down();
    return go();
  };
  const store = memory();
  const storage: Device = { getItem: store.getItem, setItem: (k, v) => { names.push('disk'); if (plan(names.length)) throw new Error('QuotaExceeded'); store.setItem(k, v); } };
  const l1 = { ...w.pub } as any;
  for (const f of L1) l1[f] = (a: any) => ask(f, () => (w.pub as any)[f](f === 'waitForTransactionReceipt' ? { ...a, timeout: 5_000 } : a));
  const spare = {
    getBlockNumber: () => ask('spare getBlockNumber', () => w.pub.getBlockNumber()),
    getLogs: (q: any) => ask('spare getLogs', async () => [{ address: WITNESS.address, blockNumber: q.fromBlock, args: {} }, ...(await w.pub.getLogs({ address: q.address[0], event: q.events[0], fromBlock: q.fromBlock, toBlock: q.toBlock } as any))]),
  };
  if (o.refused) l1.getLogs = () => ask('getLogs', async () => { throw Object.assign(new Error('ranges over 100 blocks are not supported on free plan'), { name: 'RpcRequestError', code: 35 }); });
  const shield = shieldService(w);
  const host: AddMoneyHost = {
    wallet: {}, node: { ask: () => ask('aztec', async () => {}), arrived: () => ask('arrived', async () => true), outcome: () => ask('outcome', async () => (aztec.claimed ? 'claimed' : 'claimable')) }, me, pins: w.pins, newDeposits: true, spares: o.refused ? [spare, spare] : [], secret: (i) => depositSecret(7n, me, i),
    held: () => ask('held', async () => 0n), assertCanDeposit: () => ask('allowed', async () => {}), assertCanClaim: () => ask('claim allowed', async () => {}), canPay: () => ask('juice', async () => true),
    claimAndShield: () => ask('claim', async () => { if (aztec.claimed) throw new Error('nullifier'); aztec.claimed = true; aztec.paid++; return {}; }),
  };
  const signer = { account: w.person.address, chainId: 1, writeContract: (a: any) => ask(`wallet ${a.functionName}`, () => client.writeContract(a)), signMessage: (message: string) => ask('wallet sign', () => client.signMessage({ message })) };
  /** The code as this page loaded it, or as a page opened later does. */
  let code = { AddMoneyWallet, ShieldApi };
  const open = (s: Device = storage) => new code.AddMoneyWallet(host, l1, s, new code.ShieldApi((op, p) => ask(`shield ${op}`, () => shield.ask(op, p))), () => Date.now() + clock);
  const deposit = (from: AddMoneyWallet) => from.deposit({ amount: TEN, shown: NET, wallet: signer, origin: ORIGIN }).then(() => null, (e: any) => e);
  const before = await w.usdcOf(w.person.address);
  return {
    names, storage, open, deposit, aztec,
    fail: (p: Plan) => { plan = p; hung = false; },
    count: () => names.length,
    later: (ms: number) => { clock += ms; },
    /** What left the Ethereum wallet, asked past every fault. */
    left: async () => before - (await w.usdcOf(w.person.address)),
    newPage: async (load: () => Promise<typeof code>) => { code = await load(); },
  };
}
export type Stage = Awaited<ReturnType<typeof openStage>>;

/** 1. What it says about the money is true. `told`: the money that had left when it was said. */
export function truthful(error: any, told: bigint, where: string): void {
  if (!error) { expect(told, where).toBe(TEN); return; }
  expect(error.name, `${where}: ${error.message}`).toBe('AddMoneyError');
  if (told > 0n) expect(ADD_MONEY_MESSAGES[error.reason as AddMoneyReason], where).not.toMatch(/still in your|still there|Nothing was moved|was not made/);
}
/** 2. What left is found, on this page, on this device and on a new one. With the network back. */
export async function found(s: Stage, wallets: AddMoneyWallet[], where: string): Promise<void> {
  s.fail(() => null);
  const left = await s.left();
  s.later(31_000); // a search a moment ago counts for this page
  for (const w of [...wallets, s.open(), s.open(memory())]) {
    const list = (await w.deposits()).filter((d) => d.phase === 'ready');
    expect(list.map((d) => d.net), where).toEqual(left > 0n ? [String(NET)] : []);
  }
}
/** 3. Trying again never sends it twice, and works when nothing had left. */
export async function onceOnly(s: Stage, where: string): Promise<void> {
  const left = await s.left();
  let again = await s.deposit(s.open());
  if (left === 0n && again?.reason === 'open') {
    // The wallet did not say whether it sent it. It did not, but nobody can know: the next one waits its quarter of an hour.
    s.later(STARTED_MS + 1_000);
    again = await s.deposit(s.open());
  }
  expect(await s.left(), where).toBe(TEN);
  expect(again?.reason ?? 'no error', where).toBe(left > 0n ? 'open' : 'no error');
}
