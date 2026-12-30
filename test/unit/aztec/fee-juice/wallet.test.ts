/**
 * Fee Juice in the open wallet (lib/aztec/wallet/client.ts): a deposit from the first press to the fee that it pays, on this device and on
 * another one. Written so that it runs on the code of before too (OLD): what failed there is in docs/audit/VERIFICATION_2026-12-30_DEPOSITOS_EN_CAMINO.md.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
vi.setConfig({ testTimeout: 60_000 });
vi.hoisted(() => Object.assign(process.env, { NEXT_PUBLIC_AZTEC_NETWORK: 'alpha', NEXT_PUBLIC_AZTEC_ALPHA_ENABLED: 'true', NEXT_PUBLIC_AZTEC_L1_FROM_BLOCK: '26578000' }));
import { AZTEC_NETWORKS } from '@/lib/aztec/sequencer/networks';
import { isWalletRecordKey } from '@/lib/aztec/wallet/history';
import { memory } from '../add-money/world';
import { AZTEC, ME, openFees } from './world';

const SECRETS = Array.from({ length: 16 }, (_, i) => BigInt(1000 + i)); // as world.ts secretOf
const { feeJuicePortal, feeJuice } = AZTEC_NETWORKS.mainnet.l1;
const device = (at: ReturnType<typeof memory>) => ({ ...at, removeItem: (k: string) => void at.data.delete(k), key: (i: number) => [...at.data.keys()][i] ?? null, get length() { return at.data.size; } });

async function setup() {
  const s = await openFees();
  Object.assign(AZTEC_NETWORKS.mainnet.l1, { feeJuicePortal: s.portal, feeJuice: s.token });
  const { getPrivateWallet, humanError } = await import('@/lib/aztec/wallet/client');
  const { AztecAddress } = await import('@aztec-labs/aztec.js/addresses');
  const { Fr } = await import('@aztec-labs/aztec.js/fields');
  const { computeSecretHash } = await import('@aztec-labs/aztec.js/crypto');
  const OLD = !('openFeeDeposits' in Object.getPrototypeOf(getPrivateWallet()));
  const balance = { v: 0n, down: false };
  const sdk = { Fr, computeSecretHash, getFeeJuiceBalance: async () => { if (balance.down) throw new TypeError('Failed to fetch'); return balance.v; }, isL1ToL2MessageReady: async (_n: unknown, h: { toString(): string }) => s.aztec.arrived.has(h.toString().toLowerCase()) };
  /** The wallet as it opens on a device: what is in memory begins again, what is in its storage stays. */
  const open = async (at: ReturnType<typeof memory>, over: Record<string, unknown> = {}) => {
    vi.stubGlobal('localStorage', device(at));
    const w = Object.assign(Object.create(Object.getPrototypeOf(getPrivateWallet())), getPrivateWallet(), {
      me: AztecAddress.fromStringUnsafe(ME), sdk, node: { ...s.node, getCurrentMinFees: async () => { throw new Error('unknown'); } }, wallet: {}, claimSecrets: SECRETS, privateFpc: null, inflight: 0, claimPoll: null, settingUp: null, feeDeposits: null,
      snapshot: { phase: 'ready', balances: [], activity: [], busy: false }, assertNodeStillPinned: async () => {}, listeners: new Set(), ...over,
    }) as Record<string, any>;
    if (!OLD) w.feeDeposits = await w.openFeeDeposits();
    return w;
  };
  const viem = (l1: any) => ({ ...l1, account: s.wallet.account, chainId: 1, writeContract: s.wallet.writeContract });
  const bridge = (w: Record<string, any>, amount: bigint, l1: any = s.l1): Promise<any> => (OLD ? w.bridgeFeeJuice(viem(l1), amount) : w.bridgeFeeJuice(l1, s.wallet, amount));
  const look = (w: Record<string, any>, l1: any = s.l1): Promise<number> => w.recoverFeeJuiceClaims(l1);
  /** What the screen says is on its way, whatever it knows about it. */
  const shown = async (w: Record<string, any>) => { const f = await w.refreshFeeJuice(); return [...(f.unsettled ?? []).map((d: any) => d.amount), ...f.claims.map((c: any) => c.claim.claimAmount)]; };
  const offered = async (w: Record<string, any>) => (await w.refreshFeeJuice()).claims.filter((c: any) => c.ready).map((c: any) => c.claim.claimAmount);
  const words = (p: Promise<unknown>) => p.then(() => 'no error', (e) => humanError(e));
  return { ...s, open, bridge, look, shown, offered, balance, words };
}
beforeAll(async () => { await (await import('@/lib/aztec/add-money/deposit')).depositSecret(1n, ME, 0); });
beforeEach(() => { for (const g of ['window', 'document']) vi.stubGlobal(g, { addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, visibilityState: 'visible' }); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); Object.assign(AZTEC_NETWORKS.mainnet.l1, { feeJuicePortal, feeJuice }); });
const T = (n: bigint) => String(n * AZTEC);
/** The confirmation of Ethereum does not come back to this page; `close` ends it, as the page does. */
let close = (_: Error) => {};
const unconfirmed = (l1: any) => ({ ...l1, waitForTransactionReceipt: ((wait) => { let n = 0; return (a: any) => (++n === 2 ? new Promise((_, no) => { close = no; }) : wait(a)); })(l1.waitForTransactionReceipt) });

describe('Fee Juice in the open wallet', () => {
  it('the page is closed before Ethereum confirms it: the next one shows it', async () => {
    const s = await setup();
    const at = memory();
    const first = s.bridge(await s.open(at), 20n * AZTEC, unconfirmed(s.l1)).catch(() => {});
    await vi.waitFor(async () => expect(await s.aztecOf(s.w.person.address)).toBe(980n * AZTEC), { timeout: 10_000 });
    await new Promise((r) => { setTimeout(r, 50); });
    const kept = new Map(at.data);
    close(new Error('this page is gone'));
    await first;
    at.data.clear();
    for (const [k, v] of kept) at.data.set(k, v);
    expect(await s.shown(await s.open(at))).toEqual([T(20n)]);
  });

  it('it was made, and the balance cannot be read right after: that is not an error of the deposit', async () => {
    const s = await setup();
    const w = await s.open(memory());
    s.balance.down = true;
    expect(await s.words(s.bridge(w, AZTEC))).toBe('no error');
  });

  it('one that was used on another device is not offered here: every payment would fail on it', async () => {
    const s = await setup();
    const w = await s.open(memory());
    const d = await s.bridge(w, 5n * AZTEC);
    s.aztec.arrived.add(d.messageHash.toLowerCase());
    await s.use(d.messageHash, SECRETS[0]);
    const phone = await s.open(memory());
    await s.look(phone);
    expect(await s.offered(phone)).toEqual([]);
  });

  it('two with the same secret: using one does not make the other disappear', async () => {
    const s = await setup();
    const lost = await s.bridge(await s.open(memory()), 3n * AZTEC);
    const w = await s.open(memory());
    const used = await s.bridge(w, 7n * AZTEC);
    for (const d of [lost, used]) s.aztec.arrived.add(d.messageHash.toLowerCase());
    await s.use(used.messageHash, SECRETS[0]);
    w.dropClaim({ ...used, secretIndex: 0 }); // as after the payment that took it
    await s.look(w);
    expect(await s.offered(w)).toEqual([T(3n)]);
  });

  it('there is always a next one, after fifteen', async () => {
    const s = await setup();
    const w = await s.open(memory());
    for (let i = 0; i < 16; i++) {
      const d = await s.bridge(w, AZTEC);
      s.aztec.arrived.add(d.messageHash.toLowerCase());
      await s.use(d.messageHash, SECRETS[i % 15]);
      w.dropClaim({ messageHash: d.messageHash, secretIndex: d.secretIndex ?? d.index });
      await w.refreshFeeJuice();
    }
    expect(await s.aztecOf(s.w.person.address)).toBe(984n * AZTEC);
  });

  it('the deposits that this device kept until 30 December 2026 are there when the wallet opens', async () => {
    const s = await setup();
    const at = memory();
    at.setItem(`hl.aztec.feejuice.claims.${ME}`, JSON.stringify([{ recipient: ME, claimAmount: T(9n), secretIndex: 3, messageHash: `0x${'0a'.repeat(32)}`, messageLeafIndex: '12', l1TxHash: `0x${'aa'.repeat(32)}`, createdAt: 1_700_000_000_000 }]));
    expect(await s.shown(await s.open(at))).toEqual([T(9n)]);
  });

  it('looking again finds nothing new: it does not say "found" each time', async () => {
    const s = await setup();
    await s.bridge(await s.open(memory()), AZTEC);
    const phone = await s.open(memory());
    expect([await s.look(phone), await s.look(phone)]).toEqual([1, 0]);
  });

  it('the device has no space: it does not take the AZTEC without writing it down', async () => {
    const s = await setup();
    const at = memory();
    at.setItem = () => { throw new Error('QuotaExceeded'); };
    const w = await s.open(at);
    await s.bridge(w, AZTEC).catch(() => {});
    expect(await s.aztecOf(s.w.person.address)).toBe(1000n * AZTEC);
  });

  it('signing out with one on its way keeps it', async () => {
    const s = await setup();
    const at = memory();
    await s.bridge(await s.open(at), 9n * AZTEC);
    for (const k of [...at.data.keys()]) if (!isWalletRecordKey(k)) at.data.delete(k); // hooks/useSystemSignOut.ts
    expect(await s.shown(await s.open(at))).toEqual([T(9n)]);
  });

  it('the node does not answer once while a deposit is on its way: the wallet is not in error, and the account is created when it arrives', async () => {
    const s = await setup();
    const w = await s.open(memory(), { snapshot: { phase: 'needs-fee-juice', balances: [], activity: [], busy: false }, finishSetup: vi.fn(async () => true) });
    const d = await s.bridge(w, 50n * AZTEC);
    w.stopPoll();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
    w.pollClaims();
    s.balance.down = true;
    await vi.advanceTimersByTimeAsync(16_000);
    expect(w.snapshot.phase).toBe('needs-fee-juice');
    s.balance.down = false;
    s.aztec.arrived.add(d.messageHash.toLowerCase());
    await vi.advanceTimersByTimeAsync(31_000);
    await vi.waitFor(() => expect(w.finishSetup).toHaveBeenCalledOnce());
  });

  it('it takes more than 45 minutes: it is still waited for', async () => {
    const s = await setup();
    const w = await s.open(memory(), { snapshot: { phase: 'needs-fee-juice', balances: [], activity: [], busy: false }, finishSetup: vi.fn(async () => true) });
    const d = await s.bridge(w, 50n * AZTEC);
    w.stopPoll();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
    w.pollClaims();
    for (let i = 0; i < 200; i++) await vi.advanceTimersByTimeAsync(15_000);
    s.aztec.arrived.add(d.messageHash.toLowerCase());
    for (let i = 0; i < 20; i++) await vi.advanceTimersByTimeAsync(15_000);
    await vi.waitFor(() => expect(w.finishSetup).toHaveBeenCalledOnce());
  });

  it('what it says is about the deposit: a wallet on another network does not read as "not enough Fee Juice"', async () => {
    const s = await setup();
    s.wallet.chainId = 5;
    const w = await s.open(memory());
    const said = await s.words('openFeeDeposits' in w ? s.bridge(w, AZTEC) : w.bridgeFeeJuice({ ...s.l1, account: s.wallet.account, chainId: 5, writeContract: s.wallet.writeContract }, AZTEC));
    expect(said).toMatch(/Switch your/);
  });
});
