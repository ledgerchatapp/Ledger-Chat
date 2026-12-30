/**
 * lib/aztec/oxide/deposit.ts — DAI from Ethereum into Oxide, straight to Oxide's own portal, from the person's
 * Ethereum wallet. No one in between: one exact approval and one deposit.
 *
 * What a deposit is: the portal takes the DAI and sends Aztec a message addressed to a *commitment*, the hash of a
 * salt and the recipient's Aztec address. Only someone who knows the salt and holds the account can spend it. So:
 *   - the salts come from the wallet's signature (keys.ts deriveOxideDepositSalts): another device finds them again,
 *     and `findDeposits` finds the deposits on Ethereum, with nothing saved here;
 *   - the portal is simulated before the deposit, and the message it would send must be, bit for bit, the one our
 *     token looks for on Aztec. A wrong portal, token, network or hash stops here, with the DAI still in the wallet;
 *   - the portal's own values on Ethereum must be the pinned ones, and it must not be frozen;
 *   - an enclave must pass our whole check at that moment: without a live enclave the money could not move on;
 *   - the approval is for the exact amount, never unlimited;
 *   - it is written down before the wallet is asked, and no other deposit starts while one is open. The record, the sending and the
 *     search are those of every deposit (lib/aztec/deposits).
 *
 * Ledger Chat cannot take money out of Oxide to Ethereum yet. MAX_DEPOSIT keeps this small until it can.
 */
import { ASK_MS, alone, answered, lost } from '../deposits/patience';
import { DepositSearch } from '../deposits/search';
import { SENT_MS, approveExact, sendOnce, settle, type EthereumWallet, type SentReader } from '../deposits/send';
import { amountText, hex32, isUnconfirmed, listStore, same, takeIn, wellFormedDeposit, type Deposit, type ListStore } from '../deposits/store';
import { singleFlight } from '../single-flight';
import type { OxideAsset, OxidePins } from './pins';

export { SENT_MS, same };

/** Whole units of the asset one deposit may carry, and all deposits not spent yet, while this is a test. */
export const MAX_DEPOSIT = 5n;
/** Salts derived per account; a salt may serve two deposits (they stay two messages), so running out loses nothing. */
export const DEPOSIT_SALTS = 32;
/** Ledger Chat made no deposit before this Ethereum block (7 December 2026). */
export const DEPOSITS_FROM_BLOCK = 26_578_000n;
/** Gas set aside for the approval and the deposit, for the check that the wallet can pay both. */
export const DEPOSIT_GAS_BUDGET = 350_000n;

export const PORTAL_ABI = [
  { type: 'function', name: 'L2_TOKEN', stateMutability: 'view', inputs: [], outputs: [{ type: 'bytes32' }] },
  { type: 'function', name: 'TEE_REGISTRY', stateMutability: 'view', inputs: [], outputs: [{ type: 'address' }] },
  { type: 'function', name: 'UNDERLYING', stateMutability: 'view', inputs: [], outputs: [{ type: 'address' }] },
  { type: 'function', name: 'ROLLUP_VERSION', stateMutability: 'view', inputs: [], outputs: [{ type: 'uint256' }] },
  { type: 'function', name: 'TX_AMOUNT_CAP', stateMutability: 'view', inputs: [], outputs: [{ type: 'uint128' }] },
  { type: 'function', name: 'getCurrentAvailable', stateMutability: 'view', inputs: [], outputs: [{ type: 'uint256' }] },
  { type: 'function', name: '$frozen', stateMutability: 'view', inputs: [], outputs: [{ type: 'bool' }] },
  {
    type: 'function', name: 'deposit', stateMutability: 'nonpayable',
    inputs: [{ name: '_recipientCommitment', type: 'bytes32' }, { name: '_amount', type: 'uint256' }],
    outputs: [{ name: 'key', type: 'bytes32' }, { name: 'index', type: 'uint256' }, { name: 'creditedAmount', type: 'uint256' }],
  },
  {
    type: 'event', name: 'Deposit',
    inputs: [
      { name: 'recipientCommitment', type: 'bytes32', indexed: true },
      { name: 'amount', type: 'uint256', indexed: false },
      { name: 'key', type: 'bytes32', indexed: false },
      { name: 'index', type: 'uint256', indexed: false },
    ],
  },
] as const;

export const ERC20_ABI = [
  { type: 'function', name: 'balanceOf', stateMutability: 'view', inputs: [{ name: 'a', type: 'address' }], outputs: [{ type: 'uint256' }] },
] as const;

/** Every sentence a failed deposit can say. None of them may leave the person unsure where the money is. */
export const DEPOSIT_MESSAGES = {
  amount: 'Enter an amount above zero.',
  max: 'While this is a test, at most 5 DAI can be in Oxide through Ledger Chat. Nothing was moved.',
  chain: 'Switch your Ethereum wallet to Ethereum mainnet. Nothing was moved.',
  portal: 'The Oxide contract on Ethereum is not the one this build was checked with. Nothing was moved.',
  frozen: 'Oxide is closed to new deposits. Nothing was moved.',
  busy: 'Oxide accepts no more deposits right now. Try again later. Nothing was moved.',
  dai: 'Your Ethereum wallet does not hold enough DAI. Nothing was moved.',
  eth: 'Your Ethereum wallet does not hold enough ETH for the gas of the approval and the deposit. Nothing was moved.',
  enclave: 'No Oxide enclave passed our check, so money would not be able to move on. Nothing was moved.',
  search: 'Your earlier deposits could not be looked up on Ethereum, which is also how a deposit is found again. Nothing was moved.',
  approval: 'The approval did not go through. Your DAI is still in your Ethereum wallet.',
  message: 'The deposit would not have been spendable on Aztec, so it was stopped. Your DAI is still in your Ethereum wallet.',
  rejected: 'You declined it in your Ethereum wallet. Your DAI is still there.',
  simulate: 'Ethereum would refuse this deposit. Your DAI is still in your Ethereum wallet.',
  network: 'The connection failed before the deposit was sent. Your DAI is still in your Ethereum wallet. Check your connection and try again.',
  silent: 'Your Ethereum wallet did not answer. Open it and look for a request that is waiting there, then try again. Your DAI is still in your Ethereum wallet.',
  wallet: 'Your Ethereum wallet did not take the request. Unlock it, check that it is on this same account and that no other request is waiting there, then try again. Your DAI is still in your Ethereum wallet.',
  slow: 'Ethereum has not confirmed the approval yet. It moves no money. Try again in a few minutes. Your DAI is still in your Ethereum wallet.',
  tab: 'Another deposit is being made right now, in this tab or in another one. Answer it in your Ethereum wallet, or wait a few minutes. Nothing was moved.',
  unreadable: 'The list of deposits on this device cannot be read, so no new one can be made. Nothing is lost: the list can be made again from Ethereum.',
  record: 'This device could not record the deposit, so it was not made. Your DAI is still in your Ethereum wallet.',
  open: 'A deposit is still on its way. Wait until it arrives before making another.',
  reverted: 'Ethereum refused the deposit. Your DAI is still in your Ethereum wallet.',
  unconfirmed: 'The deposit was sent, and Ethereum has not confirmed it yet. Do not make another one: it is looked up here.',
  cancelled: 'This deposit was cancelled or replaced in your Ethereum wallet, so it was not made. Look at its history before making another one.',
  unclear: 'Your Ethereum wallet did not say whether it sent the deposit. Look at its history before trying again. If it was sent, it appears here.',
} as const;

export class DepositError extends Error {
  constructor(readonly reason: keyof typeof DEPOSIT_MESSAGES, readonly cause?: unknown) {
    super(DEPOSIT_MESSAGES[reason]);
    this.name = 'DepositError';
  }
}
const words = (reason: keyof typeof DEPOSIT_MESSAGES, cause?: unknown) => new DepositError(reason, cause);

/* ── The message on Aztec, with Oxide's own code ─────────────────────────────────────────────────── */

export interface DepositPreimage {
  salt: any;
  recipient: any;
  amount: bigint;
  leafIndex: bigint;
}

/** The hash of the message that this portal sends for this deposit, as the token and the enclave compute it. */
export async function depositMessageHash(asset: OxideAsset, pins: Pick<OxidePins, 'teeRegistry' | 'l1ChainId' | 'rollupVersion'>, d: DepositPreimage): Promise<any> {
  const [{ computeDepositMessageHash }, { EthAddress }, { AztecAddress }, { Fr }] = await Promise.all([
    import('../../../vendor/oxide/oxide-lib-tee/deposit_message_hashing'),
    import('@aztec-labs/foundation/eth-address'),
    import('@aztec-labs/aztec.js/addresses'),
    import('@aztec-labs/aztec.js/fields'),
  ]);
  return computeDepositMessageHash(
    {
      l1Portal: EthAddress.fromString(asset.l1Portal), l2Token: AztecAddress.fromStringUnsafe(asset.l2Token), teeRegistry: EthAddress.fromString(pins.teeRegistry),
      l1ChainId: BigInt(pins.l1ChainId), rollupVersion: BigInt(pins.rollupVersion),
    },
    { sharedSecretSalt: d.salt, recipient: d.recipient, amount: d.amount, messageLeafIndex: new Fr(d.leafIndex) },
  );
}

/** The commitment that the portal receives instead of the account's address. */
export async function depositCommitment(salt: bigint, recipient: any): Promise<`0x${string}`> {
  const [{ computeRecipientCommitment }, { Fr }] = await Promise.all([import('../../../vendor/oxide/oxide-lib-tee/recipient_commitment'), import('@aztec-labs/aztec.js/fields')]);
  return (await computeRecipientCommitment(new Fr(salt), recipient)).toString() as `0x${string}`;
}

/* ── The record on this device ───────────────────────────────────────────────────────────────────── */

/** started: nothing sent. sent: on Ethereum, not confirmed. mined: on its way to Aztec. stored: in the balance (or spent since). */
export type DepositState = 'started' | 'sent' | 'mined' | 'stored' | 'failed';

export interface DepositEntry extends Deposit<DepositState> {
  /** Which salt. */
  index: number;
  amount: string;
  leafIndex?: string;
}
export type DepositStore = ListStore<DepositEntry>;

const STATES: DepositState[] = ['started', 'sent', 'mined', 'stored', 'failed'];
const wellFormed = (e: any): e is DepositEntry => wellFormedDeposit(e, STATES, ['mined', 'stored']) && Number.isInteger(e.index) && e.index >= 0 && e.index < DEPOSIT_SALTS && amountText(e.amount);

/** Deposits of one account (deposits/store.ts). */
export const depositStore = (storage: Pick<Storage, 'getItem' | 'setItem'>, account: string): DepositStore =>
  listStore({ storage, key: `hl.oxide.deposits.${account.toLowerCase()}`, wellFormed, finished: 'stored', words });

/* ── Ethereum ────────────────────────────────────────────────────────────────────────────────────── */

/** viem's public client, and the person's wallet. */
export interface DepositL1 extends SentReader {
  readContract(a: any): Promise<any>;
  simulateContract(a: any): Promise<{ result: any }>;
  estimateContractGas(a: any): Promise<bigint>;
  waitForTransactionReceipt(a: any): Promise<any>;
  getBalance(a: { address: `0x${string}` }): Promise<bigint>;
  estimateFeesPerGas(): Promise<{ maxFeePerGas?: bigint; gasPrice?: bigint }>;
  getLogs(a: any): Promise<any[]>;
  getBlockNumber(): Promise<bigint>;
}
export type DepositWallet = EthereumWallet;

/** The portal on Ethereum is the pinned one, open, and takes this amount now. */
export async function assertPortal(l1: Pick<DepositL1, 'readContract'>, asset: OxideAsset, pins: OxidePins, amount: bigint): Promise<void> {
  const read = (functionName: string) => l1.readContract({ address: asset.l1Portal, abi: PORTAL_ABI, functionName });
  const [token, registry, underlying, version, cap, available, frozen] = await Promise.all(['L2_TOKEN', 'TEE_REGISTRY', 'UNDERLYING', 'ROLLUP_VERSION', 'TX_AMOUNT_CAP', 'getCurrentAvailable', '$frozen'].map(read));
  if (!same(token, asset.l2Token) || !same(registry, pins.teeRegistry) || !same(underlying, asset.underlying) || BigInt(version) !== BigInt(pins.rollupVersion)) throw new DepositError('portal');
  if (frozen !== false) throw new DepositError('frozen');
  if (amount > BigInt(cap) || amount > BigInt(available)) throw new DepositError('busy');
}

export type DepositStep = 'checking' | 'approve' | 'approving' | 'deposit' | 'depositing';

export interface DepositContext {
  l1: DepositL1;
  wallet: DepositWallet;
  asset: OxideAsset;
  pins: OxidePins;
  me: any;
  salts: readonly bigint[];
  store: DepositStore;
  /** The deposits on Ethereum, by whoever has looked for them already. */
  search?: DepositSearch;
  /** Oxide money this account already has here: it counts for MAX_DEPOSIT. */
  balance: bigint;
  /** Connects to an enclave and runs our whole check on it; throws when none passes. */
  checkEnclave: () => Promise<unknown>;
  onStep?: (s: DepositStep, l1TxHash?: string) => void;
  now?: () => number;
  wait?: (ms: number) => Promise<void>;
}

export const isOpen = (e: DepositEntry, now = Date.now()): boolean => e.state === 'mined' || isUnconfirmed(e, now);
const running = new Set<string>();

/** One deposit, until Ethereum has confirmed it. What follows on Aztec is `storeDeposit`. */
export async function runOxideDeposit(ctx: DepositContext, amount: bigint): Promise<DepositEntry> {
  const lock = `hl.oxide.${ctx.me.toString().toLowerCase()}`;
  if (running.has(lock)) throw words('tab');
  running.add(lock);
  try {
    return (await singleFlight()(() => alone(lock, () => words('tab'), () => run(ctx, amount))))!;
  } catch (e) {
    throw e instanceof DepositError ? e : words('network', e); // once it was sent, every error is already in our words
  } finally {
    running.delete(lock);
  }
}

async function run(ctx: DepositContext, amount: bigint): Promise<DepositEntry> {
  const { l1, wallet, asset, pins, store } = ctx;
  const now = ctx.now ?? Date.now;
  const wait = ctx.wait ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const step = ctx.onStep ?? (() => {});
  step('checking');
  // What this device knows comes before any question: a connection that fails now must not say that the DAI is still in the wallet.
  if (store.list().some((e) => isOpen(e, now()))) throw new DepositError('open');
  if (amount <= 0n) throw new DepositError('amount');
  if (ctx.balance + amount > MAX_DEPOSIT * 10n ** BigInt(asset.decimals)) throw new DepositError('max');
  if (wallet.chainId !== pins.l1ChainId) throw new DepositError('chain');
  // What Ethereum already has comes first: a deposit this device lost sight of must not be made twice.
  // It is also the way back if this device loses its record, so without it there is no deposit.
  try {
    await findDeposits(ctx);
  } catch (e) {
    throw e instanceof DepositError ? e : new DepositError('search', e);
  }
  const before = store.list();
  if (before.some((e) => isOpen(e, now()))) throw new DepositError('open');
  await assertPortal(l1, asset, pins, amount);
  const erc20 = { address: asset.underlying, abi: ERC20_ABI } as const;
  if (BigInt(await l1.readContract({ ...erc20, functionName: 'balanceOf', args: [wallet.account] })) < amount) throw new DepositError('dai');
  const [eth, fees] = await Promise.all([l1.getBalance({ address: wallet.account }), l1.estimateFeesPerGas()]);
  const price = fees.maxFeePerGas ?? fees.gasPrice ?? 0n;
  if (price <= 0n || eth < DEPOSIT_GAS_BUDGET * price) throw new DepositError('eth');
  try {
    await answered(ctx.checkEnclave(), ASK_MS, () => new Error('no answer'));
  } catch (e) {
    throw new DepositError('enclave', e);
  }

  // A salt not used yet on this device, or the first one again: two deposits with one salt are still two messages.
  const used = new Set(before.map((e) => e.index));
  const index = Math.max(0, ctx.salts.findIndex((_, i) => !used.has(i)));
  const { Fr } = await import('@aztec-labs/aztec.js/fields');
  const commitment = await depositCommitment(ctx.salts[index], ctx.me);

  await approveExact({ l1, wallet, token: asset.underlying, spender: asset.l1Portal, amount, words, wait, onStep: (h) => (h ? step('approving', h) : step('approve')) });

  // The message this deposit would send must be the one our token and the enclave would look for.
  const call = { address: asset.l1Portal, abi: PORTAL_ABI, functionName: 'deposit', args: [commitment, amount], account: wallet.account } as const;
  let gas: bigint;
  let result: readonly [string, bigint, bigint];
  try {
    result = (await l1.simulateContract(call)).result;
    gas = (await l1.estimateContractGas(call)) * 2n; // a limit, not a cost: the Inbox insert varies with its index
  } catch (e) {
    throw new DepositError(lost(e) ? 'network' : 'simulate', e);
  }
  const [key, leafIndex, credited] = result;
  const expected = await depositMessageHash(asset, pins, { salt: new Fr(ctx.salts[index]), recipient: ctx.me, amount, leafIndex: BigInt(leafIndex) });
  if (BigInt(credited) !== amount || BigInt(key) !== expected.toBigInt()) throw new DepositError('message');

  if (store.list().some((e) => isOpen(e, now()))) throw new DepositError('open'); // the approval takes minutes: another tab may have deposited meanwhile
  const entry: DepositEntry = { id: `oxd-${now()}-${index}`, index, amount: amount.toString(), state: 'started', updatedAt: now() };
  const said = await sendOnce({
    l1, wallet, call: { ...call, gas }, store, entry, words, now, onAsk: () => step('deposit'), onSent: (h) => step('depositing', h),
    find: async () => {
      await findDeposits(ctx);
      return store.list().find((x) => x.id === entry.id && (x.state === 'mined' || x.state === 'stored'));
    },
  });
  return 'found' in said ? said.found : confirmDeposit(ctx, said.sent);
}

type FindContext = Pick<DepositContext, 'l1' | 'asset' | 'pins' | 'me' | 'salts' | 'store' | 'now' | 'search'>;

/** An event of the portal as a deposit of this account, checked against the message it must be; null when it is not. */
async function fromEvent(ctx: FindContext, a: any, index: number, commitment: string, l1TxHash: unknown): Promise<Omit<DepositEntry, 'id'> | null> {
  if (!same(a?.recipientCommitment, commitment) || !hex32(a.key) || !hex32(l1TxHash)) return null;
  let [amount, leafIndex] = [0n, 0n];
  try { [amount, leafIndex] = [BigInt(a.amount), BigInt(a.index)]; } catch { return null; } // not numbers: one bad answer does not hide the rest
  if (amount <= 0n || amount >= 1n << 128n || leafIndex < 0n || leafIndex >= 1n << 128n) return null;
  const { Fr } = await import('@aztec-labs/aztec.js/fields');
  const hash = await depositMessageHash(ctx.asset, ctx.pins, { salt: new Fr(ctx.salts[index]), recipient: ctx.me, amount, leafIndex });
  if (hash.toBigInt() !== BigInt(a.key)) return null;
  return { index, amount: amount.toString(), state: 'mined', l1TxHash, leafIndex: leafIndex.toString(), messageHash: a.key, updatedAt: (ctx.now ?? Date.now)() };
}

/** Ethereum's answer for a deposit that was sent: mined with our message, refused, or not known yet. */
export async function confirmDeposit(ctx: FindContext, e: DepositEntry): Promise<DepositEntry> {
  const receipt = await ctx.l1.waitForTransactionReceipt({ hash: e.l1TxHash, timeout: 180_000 }).catch((cause: unknown) => { throw new DepositError('unconfirmed', cause); });
  return settleDeposit(ctx, e, receipt).catch((x: unknown) => { throw x instanceof DepositError ? x : new DepositError('unconfirmed', x); });
}

/** Writes down what a receipt says of a deposit: mined with our message, or why it was not made (and then throws). */
export async function settleDeposit(ctx: FindContext, e: DepositEntry, receipt: any): Promise<DepositEntry> {
  const commitment = await depositCommitment(ctx.salts[e.index], ctx.me);
  const { decodeEventLog } = await import('viem');
  let mined: DepositEntry | null = null;
  for (const log of receipt.status === 'success' ? receipt.logs : []) {
    if (!same(log.address, ctx.asset.l1Portal)) continue;
    let d: any;
    try { d = decodeEventLog({ abi: PORTAL_ABI, data: log.data, topics: log.topics }); } catch { continue; }
    const found = d.eventName === 'Deposit' && (await fromEvent(ctx, d.args, e.index, commitment, receipt.transactionHash ?? e.l1TxHash));
    if (found) mined = { ...e, ...found, id: e.id };
  }
  const end = settle(ctx.store, e, receipt, mined, ['mined', 'stored'], ctx.now ?? Date.now);
  if ('is' in end) return end.is;
  throw new DepositError(end.not === 'cancelled' ? 'cancelled' : 'reverted');
}

/** What finds the deposits of an account: kept for as long as the page is open, because the first look is long (deposits/search.ts). */
export async function depositSearch(l1: DepositL1, asset: OxideAsset, me: any, salts: readonly bigint[], now?: () => number): Promise<DepositSearch> {
  const commitments = await Promise.all(salts.map((s) => depositCommitment(s, me)));
  return new DepositSearch(l1, { address: asset.l1Portal, event: PORTAL_ABI.find((x) => x.type === 'event')!, args: { recipientCommitment: commitments } }, DEPOSITS_FROM_BLOCK, now);
}

/**
 * Every deposit of this account on Ethereum, from its salts alone: after a sign-out, on another device, or when this
 * one lost sight of a deposit it sent. Each must hash to the message the portal recorded. Returns how many are new.
 */
export async function findDeposits(ctx: FindContext): Promise<number> {
  const logs = (await (ctx.search ?? (await depositSearch(ctx.l1, ctx.asset, ctx.me, ctx.salts, ctx.now))).read()).filter((l) => same(l?.address, ctx.asset.l1Portal));
  if (!logs.length) return 0;
  const commitments = await Promise.all(ctx.salts.map((s) => depositCommitment(s, ctx.me)));
  const found: Array<Omit<DepositEntry, 'id'>> = [];
  for (const log of logs) {
    const index = commitments.findIndex((c) => same(c, log.args?.recipientCommitment));
    const d = index < 0 ? null : await fromEvent(ctx, log.args, index, commitments[index], log.transactionHash);
    if (d) found.push(d);
  }
  return takeIn(ctx.store, found, (d) => `oxd-${d.leafIndex}`, (e, d) => e.index === d.index && e.amount === d.amount);
}

/** What the private node says about a deposit that Aztec knows. */
export type StoreResult = 'stored' | 'waiting';

/**
 * Tells this device's private node about a deposit, once Aztec holds its message. It sends no transaction and costs
 * nothing; from then on the amount is in the balance. The token checks the message itself.
 */
export async function storeDeposit(contract: any, node: any, me: any, salts: readonly bigint[], e: DepositEntry): Promise<StoreResult> {
  if (!e.leafIndex || !e.messageHash) return 'waiting';
  const [{ Fr }, { isL1ToL2MessageReady }] = await Promise.all([import('@aztec-labs/aztec.js/fields'), import('@aztec-labs/aztec.js/messaging')]);
  if (!(await isL1ToL2MessageReady(node, Fr.fromHexString(e.messageHash)))) return 'waiting';
  try {
    await contract.methods.store_deposit(new Fr(BigInt(e.leafIndex)), BigInt(e.amount), me, new Fr(salts[e.index])).simulate({ from: me });
  } catch (err) {
    // Known to this device already, or spent since: either way there is nothing left to tell it.
    if (!/deposit already (stored|spent)/i.test(String((err as Error)?.message))) throw err;
  }
  return 'stored';
}
