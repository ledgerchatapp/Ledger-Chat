/**
 * Adding money, start to finish (lib/aztec/add-money/wallet.ts): where the money is at each moment, that the last step
 * is never sent twice, and that it can always be finished, also when new value is paused.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AztecAddress } from '@aztec-labs/aztec.js/addresses';
vi.mock('@/lib/aztec/add-money/claim', async (real) => ({ ...(await real<typeof import('@/lib/aztec/add-money/claim')>()), checkBridge: vi.fn(async () => {}), claimOutcome: vi.fn(), messageArrived: vi.fn(), claimInteraction: vi.fn(async (_w, _p, c) => ({ claim: c })) }));
import { claimOutcome, messageArrived } from '@/lib/aztec/add-money/claim';
import { depositSecret } from '@/lib/aztec/add-money/deposit';
import { AddMoneyError } from '@/lib/aztec/add-money/errors';
import { ShieldApi } from '@/lib/aztec/add-money/shield-api';
import { AddMoneyWallet, CLAIM_AGAIN_MS, SENT_MS, type AddMoneyHost } from '@/lib/aztec/add-money/wallet';
import { UnconfirmedSendError } from '@/lib/aztec/wallet/unconfirmed';
import { ORIGIN, USDC, memory, openWorld, shieldService, type World } from './world';

// A whole local Ethereum, and Aztec's libraries on first use: slow to start on a busy machine.
vi.setConfig({ testTimeout: 60_000 });

const me = AztecAddress.fromStringUnsafe('0x1cf28fb5c786f5d7587c3a97790cef3d5e4dc453d485efd0b463cb1a8e81fe42');
const reason = (p: Promise<unknown>) => p.then(() => 'no error', (e) => (e instanceof AddMoneyError ? e.reason : `other: ${e.name}`));
const NET = 9_950_000n;

async function setup(over: Partial<AddMoneyHost> = {}) {
  const w: World = await openWorld();
  const storage = memory();
  const client = w.as(w.person);
  let t = Date.now();
  const claims: any[] = [];
  const host: AddMoneyHost = {
    wallet: {}, node: {}, me, pins: w.pins, newDeposits: true, spares: [], secret: (i) => depositSecret(7n, me, i), held: async () => 0n, assertCanDeposit: vi.fn(async () => {}), assertCanClaim: vi.fn(async () => {}), canPay: async () => true,
    claimAndShield: async (units, claim) => { claims.push({ units, claim }); return {}; }, ...over,
  };
  const l1 = { ...w.pub } as any;
  const make = (s = storage) => new AddMoneyWallet(host, l1, s, new ShieldApi(shieldService(w).ask), () => t);
  const wallet = make();
  const signer = { account: w.person.address, chainId: 1, writeContract: (a: any) => client.writeContract(a), signMessage: (message: string) => client.signMessage({ message }) };
  const deposit = () => wallet.deposit({ amount: 10n * USDC, shown: NET, wallet: signer, origin: ORIGIN });
  return { w, wallet, make, host, l1, claims, deposit, later: (ms: number) => { t += ms; } };
}

beforeEach(() => {
  vi.mocked(messageArrived).mockReset().mockResolvedValue(false);
  vi.mocked(claimOutcome).mockReset().mockResolvedValue('claimable');
});

describe('where the money is', () => {
  it('on its way, ready, and done; and the last step says exactly what arrives', async () => {
    const s = await setup();
    const e = await s.deposit();
    expect((await s.wallet.deposits()).map((d) => d.phase)).toEqual(['crossing']);
    expect(await reason(s.wallet.finish(e.id))).toBe('crossing');
    vi.mocked(messageArrived).mockResolvedValue(true);
    expect((await s.wallet.deposits()).map((d) => d.phase)).toEqual(['ready']);
    expect((await s.wallet.finish(e.id)).state).toBe('claimed');
    expect(s.claims).toHaveLength(1);
    expect(s.claims[0].units).toBe(NET);
    expect(s.claims[0].claim.claim).toMatchObject({ amount: NET, leafIndex: BigInt(e.leafIndex!) });
    expect((await s.wallet.deposits()).map((d) => d.phase)).toEqual(['done']);
    expect((await s.wallet.finish(e.id)).state).toBe('claimed'); // again: nothing is sent
    expect(s.claims).toHaveLength(1);
  });

  it('another device finds it, and sees that it was already claimed', async () => {
    const s = await setup();
    await s.deposit();
    vi.mocked(messageArrived).mockResolvedValue(true);
    const phone = s.make(memory());
    expect((await phone.deposits()).map((d) => [d.phase, d.net])).toEqual([['ready', String(NET)]]);
    vi.mocked(claimOutcome).mockResolvedValue('claimed');
    expect((await s.make(memory()).deposits()).map((d) => d.phase)).toEqual(['done']);
  });

  it('a deposit Ethereum has not confirmed is looked up, and given up only after a day', async () => {
    const s = await setup();
    const wait = s.l1.waitForTransactionReceipt;
    let n = 0;
    s.l1.waitForTransactionReceipt = (a: any) => (++n === 2 ? Promise.reject(new Error('timeout')) : wait(a));
    expect(await reason(s.deposit())).toBe('unconfirmed');
    const { getLogs: logs, getBlockNumber } = s.l1;
    s.l1.getLogs = async () => [];
    s.l1.getTransactionReceipt = async () => { throw new Error('not found'); };
    expect((await s.wallet.deposits()).map((d) => d.phase)).toEqual(['waiting']);
    s.later(SENT_MS + 1);
    s.l1.getLogs = async () => { throw new Error('range'); };
    s.l1.getBlockNumber = async () => { throw new Error('down'); };
    expect((await s.wallet.deposits()).map((d) => d.phase)).toEqual(['waiting']); // not while Ethereum cannot be read
    Object.assign(s.l1, { getLogs: async () => [], getBlockNumber });
    expect((await s.wallet.deposits()).map((d) => [d.phase, d.why])).toEqual([['failed', 'unknown']]); // said, and not just gone
    s.l1.getLogs = logs;
    expect((await s.make().deposits()).map((d) => d.phase)).toEqual(['crossing']); // and if it appears, it is back
  });

  it('a deposit whose block Ethereum undid is given up after a day, so that another can be made', async () => {
    const s = await setup();
    await s.deposit();
    s.l1.getLogs = async () => [];
    expect((await s.wallet.deposits()).map((d) => d.phase)).toEqual(['crossing']);
    s.later(SENT_MS + 1);
    expect((await s.wallet.deposits()).map((d) => d.phase)).toEqual(['crossing']); // a server may forget old logs: its receipt is still there
    s.l1.getTransactionReceipt = async () => { throw new Error('fetch failed'); };
    s.later(SENT_MS + 1);
    expect((await s.wallet.deposits()).map((d) => d.phase)).toEqual(['crossing']); // no answer is not a no
    s.l1.getTransactionReceipt = async () => { throw Object.assign(new Error('x'), { name: 'TransactionReceiptNotFoundError' }); };
    s.later(SENT_MS + 1);
    expect((await s.wallet.deposits()).map((d) => [d.phase, d.why])).toEqual([['failed', 'unknown']]);
    expect(await reason(s.make(memory()).deposits())).toBe('no error');
    s.l1.getTransactionReceipt = s.w.pub.getTransactionReceipt;
    expect((await s.deposit()).state).toBe('mined');
  });

  it('says so when Ethereum cannot be read and this device knows nothing', async () => {
    const s = await setup();
    s.l1.getLogs = async () => { throw new Error('range'); };
    s.l1.getBlockNumber = async () => { throw new Error('down'); };
    expect(await reason(s.wallet.deposits())).toBe('search');
  });
});

describe('the last step', () => {
  it('does not ask whether new value is allowed: money on its way can always be finished', async () => {
    const s = await setup();
    const e = await s.deposit();
    vi.mocked(messageArrived).mockResolvedValue(true);
    vi.mocked(s.host.assertCanDeposit).mockRejectedValue(new Error('paused'));
    expect((await s.wallet.finish(e.id)).state).toBe('claimed');
    expect(s.host.assertCanClaim).toHaveBeenCalled();
    expect(await reason(s.deposit())).toBe('other: Error'); // and a new deposit does ask
  });

  it('with new deposits paused, one on its way is finished and none starts', async () => {
    const s = await setup();
    const e = await s.deposit();
    vi.mocked(messageArrived).mockResolvedValue(true);
    s.host.newDeposits = false;
    expect(await reason(s.deposit())).toBe('paused');
    expect((await s.wallet.finish(e.id)).state).toBe('claimed');
  });

  it('two presses send it once', async () => {
    let go = () => {};
    const gate = new Promise<void>((r) => { go = r; });
    let sent = 0;
    const s = await setup({ claimAndShield: async () => { sent++; await gate; return {}; } });
    const e = await s.deposit();
    vi.mocked(messageArrived).mockResolvedValue(true);
    const first = s.wallet.finish(e.id);
    expect(await reason(s.wallet.finish(e.id))).toBe('claiming');
    await vi.waitFor(() => expect(sent).toBe(1));
    expect(await reason(s.make().finish(e.id))).toBe('claiming'); // another tab, the same record
    go();
    expect((await first).state).toBe('claimed');
    expect(sent).toBe(1);
  });

  it('sent without an answer: not sent again for a while, and done if Aztec says so', async () => {
    const s = await setup({ claimAndShield: async () => { throw new UnconfirmedSendError(`0x${'1'.repeat(64)}`); } });
    const e = await s.deposit();
    vi.mocked(messageArrived).mockResolvedValue(true);
    expect(await reason(s.wallet.finish(e.id))).toBe('other: UnconfirmedSendError');
    expect((await s.wallet.deposits()).map((d) => d.phase)).toEqual(['sending']);
    expect(await reason(s.wallet.finish(e.id))).toBe('claiming');
    s.later(CLAIM_AGAIN_MS + 1);
    expect((await s.wallet.deposits()).map((d) => d.phase)).toEqual(['ready']);
    vi.mocked(claimOutcome).mockResolvedValue('claimed');
    expect((await s.wallet.deposits()).map((d) => d.phase)).toEqual(['done']);
  });

  it('a failure before it is sent can be tried again at once; one that landed anyway counts as done', async () => {
    let fail = true;
    const s = await setup({ claimAndShield: async () => { if (fail) throw new Error('proof'); return {}; } });
    const e = await s.deposit();
    vi.mocked(messageArrived).mockResolvedValue(true);
    expect(await reason(s.wallet.finish(e.id))).toBe('other: Error');
    expect((await s.wallet.deposits()).map((d) => d.phase)).toEqual(['ready']);
    vi.mocked(claimOutcome).mockResolvedValueOnce('claimable').mockResolvedValueOnce('claimed');
    expect((await s.wallet.finish(e.id)).state).toBe('claimed');
    fail = false;
  });

  it('a bridge that would refuse is not sent anything, and the money is still there', async () => {
    const s = await setup();
    const e = await s.deposit();
    vi.mocked(messageArrived).mockResolvedValue(true);
    vi.mocked(claimOutcome).mockResolvedValue('refused');
    expect(await reason(s.wallet.finish(e.id))).toBe('claim');
    expect(s.claims).toEqual([]);
    expect((await s.wallet.deposits()).map((d) => d.phase)).toEqual(['ready']);
  });
});
