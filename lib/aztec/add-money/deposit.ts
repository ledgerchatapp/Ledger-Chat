/**
 * lib/aztec/add-money/deposit.ts: USDC from the person's Ethereum wallet into Shield's portal, for this
 * private wallet. No one in between: one exact approval and one deposit, both signed by the person.
 *
 * What a deposit is: the portal keeps the USDC, takes its fee, and sends Aztec a message that says "mint this much
 * cUSDC to this address" and opens only with a secret. So:
 *   - the secret comes from the wallet itself (depositSecret): another device derives it again, and `findDeposits`
 *     finds the deposits on Ethereum, with nothing saved here. The recipient is written in the message: whoever
 *     learned the secret could only finish the deposit for this same account;
 *   - the portal is simulated before the deposit, and the message it would send must be, bit for bit, the one
 *     Shield's bridge will look for on Aztec. A wrong portal, bridge, network, amount or hash stops here, with the
 *     USDC still in the wallet;
 *   - the portal's own values must be the pinned ones, it must be open, and its fee must be the one shown;
 *   - Shield's bridge on Aztec must run the pinned class and answer a claim as it should (claim.ts), and this
 *     account must be able to pay the last step, before anything moves;
 *   - the approval is for the exact amount, never unlimited;
 *   - the Ethereum hash is written down as soon as there is one, and no other deposit starts while one is open.
 */
import { singleFlight } from '../single-flight';
import { DepositSearch } from '../deposits/search';
import { approveExact, sendOnce, settle, type EthereumWallet, type SentReader } from '../deposits/send';
import { amountText, hex32, listStore, same, sameNumber, wellFormedDeposit, type Deposit, type ListStore } from '../deposits/store';
import { AddMoneyError } from './errors';
import { ASK_MS, ago, alone, answered, fromEthereum, inWords, lost } from './patience';
import type { ShieldPins } from './pins';
import { USDC_DECIMALS } from './pins';
import { deadlineOf, hasTime, type DepositPermission } from './shield-api';

const UNIT = 10n ** BigInt(USDC_DECIMALS);
export const MIN_DEPOSIT = 1n * UNIT;
/** This route never leaves more than this in the wallet while it is a test: what it holds, plus the deposit. */
export const MAX_HELD = 100n * UNIT;
/** Secrets tried when looking for deposits. One may serve two deposits (they stay two messages), so running out loses nothing. */
export const DEPOSIT_SECRETS = 64;
/** Ledger Chat made no deposit through Shield before this Ethereum block (7 December 2026). */
export const DEPOSITS_FROM_BLOCK = 26_578_000n;
/** Gas set aside for the approval and the deposit, for the check that the wallet can pay both. The deposit used 149,879 on the real bytecode. */
export const DEPOSIT_GAS_BUDGET = 400_000n;

const AUTHORIZATION = {
  type: 'tuple',
  components: [{ name: 'maxAmount', type: 'uint256' }, { name: 'nonce', type: 'uint256' }, { name: 'deadline', type: 'uint256' }, { name: 'signature', type: 'bytes' }],
} as const;
const view = <N extends string, T extends string>(name: N, type: T) => ({ type: 'function', name, stateMutability: 'view', inputs: [], outputs: [{ type }] }) as const;

export const PORTAL_ABI = [
  view('underlying', 'address'),
  view('l2Bridge', 'bytes32'),
  view('rollupVersion', 'uint256'),
  view('inbox', 'address'),
  view('depositsActive', 'bool'),
  view('paused', 'bool'),
  view('feeBasisPoints', 'uint256'),
  { type: 'function', name: 'calculateFee', stateMutability: 'view', inputs: [{ name: '_amount', type: 'uint256' }], outputs: [{ type: 'uint256' }] },
  {
    type: 'function', name: 'depositToAztecPublic', stateMutability: 'nonpayable',
    inputs: [{ name: '_to', type: 'bytes32' }, { name: '_amount', type: 'uint256' }, { name: '_secretHash', type: 'bytes32' }, { name: '_cleanHands', ...AUTHORIZATION }, { name: '_passport', ...AUTHORIZATION }],
    outputs: [{ type: 'bytes32' }, { type: 'uint256' }, { type: 'uint256' }],
  },
  {
    type: 'event', name: 'DepositToAztecPublic',
    inputs: [
      { name: 'to', type: 'bytes32', indexed: true },
      { name: 'amount', type: 'uint256', indexed: false },
      { name: 'fee', type: 'uint256', indexed: false },
      { name: 'secretHash', type: 'bytes32', indexed: false },
      { name: 'key', type: 'bytes32', indexed: false },
      { name: 'index', type: 'uint256', indexed: false },
    ],
  },
] as const;

export const ERC20_ABI = [
  { type: 'function', name: 'balanceOf', stateMutability: 'view', inputs: [{ name: 'a', type: 'address' }], outputs: [{ type: 'uint256' }] },
  { type: 'function', name: 'allowance', stateMutability: 'view', inputs: [{ name: 'o', type: 'address' }, { name: 's', type: 'address' }], outputs: [{ type: 'uint256' }] },
  { type: 'function', name: 'approve', stateMutability: 'nonpayable', inputs: [{ name: 's', type: 'address' }, { name: 'v', type: 'uint256' }], outputs: [{ type: 'bool' }] },
] as const;

export { same } from '../deposits/store';

/* ── The secret and the message ──────────────────────────────────────────────────────────────────── */

/** Ours: secrets of these deposits, separated from every other secret derived from the wallet. */
export const DOM_SEP__HL_ADD_MONEY_SECRET = 1_801_812_047;

/** Secret number `index` of `me`. `root` is a value only the open wallet can derive; it never leaves client.ts (addMoneyHost). */
export async function depositSecret(root: bigint, me: any, index: number): Promise<bigint> {
  const [{ poseidon2WithSeparator }, { Fr }] = await Promise.all([import('../poseidon'), import('@aztec-labs/aztec.js/fields')]);
  return (await poseidon2WithSeparator([new Fr(root), Fr.fromHexString(me.toString()), new Fr(BigInt(index))], DOM_SEP__HL_ADD_MONEY_SECRET)).toBigInt();
}

export async function secretHash(secret: bigint): Promise<`0x${string}`> {
  const [{ computeSecretHash }, { Fr }] = await Promise.all([import('@aztec-labs/aztec.js/crypto'), import('@aztec-labs/aztec.js/fields')]);
  return (await computeSecretHash(new Fr(secret))).toString() as `0x${string}`;
}

/** The message this portal sends for this deposit, as Shield's bridge will compute it on Aztec. `net` is the amount after the fee. */
export async function depositMessageHash(pins: ShieldPins, d: { to: string; net: bigint; secretHash: string; leafIndex: bigint }): Promise<bigint> {
  const [{ encodeFunctionData, sha256 }, { L1ToL2Message, L1Actor, L2Actor }, { EthAddress, AztecAddress }, { Fr }] = await Promise.all([
    import('viem'), import('@aztec-labs/aztec.js/messaging'), import('@aztec-labs/aztec.js/addresses'), import('@aztec-labs/aztec.js/fields'),
  ]);
  const text = encodeFunctionData({
    abi: [{ type: 'function', name: 'mint_to_public', stateMutability: 'nonpayable', inputs: [{ type: 'bytes32' }, { type: 'uint256' }], outputs: [] }] as const,
    args: [d.to as `0x${string}`, d.net],
  });
  const content = Fr.fromHexString(`0x00${sha256(text).slice(2, 64)}`);
  return new L1ToL2Message(
    new L1Actor(EthAddress.fromString(pins.l1Portal), pins.l1ChainId),
    new L2Actor(AztecAddress.fromStringUnsafe(pins.l2Bridge), pins.rollupVersion),
    content, Fr.fromHexString(d.secretHash), new Fr(d.leafIndex),
  ).hash().toBigInt();
}

/* ── The record on this device ───────────────────────────────────────────────────────────────────── */

/** started: nothing sent. sent: on Ethereum, not confirmed. mined: on its way to Aztec or waiting there. claimed: in this account. */
export type DepositState = 'started' | 'sent' | 'mined' | 'claimed' | 'failed';

export interface DepositEntry extends Deposit<DepositState> {
  /** Which secret. */
  index: number;
  /** USDC that left the Ethereum wallet, in base units. */
  amount: string;
  /** cUSDC that arrives: the amount less Shield's fee. */
  net: string;
  leafIndex?: string;
  /** When the last step was last sent from this device. */
  claimAt?: number;
}
export type DepositStore = ListStore<DepositEntry>;

const STATES: DepositState[] = ['started', 'sent', 'mined', 'claimed', 'failed'];
const wellFormed = (e: any): e is DepositEntry =>
  wellFormedDeposit(e, STATES, ['mined', 'claimed']) && Number.isInteger(e.index) && e.index >= 0 && e.index < DEPOSIT_SECRETS && amountText(e.amount) && amountText(e.net) && (e.claimAt === undefined || Number.isFinite(e.claimAt));

/** Deposits of one account (deposits/store.ts). */
export const depositStore = (storage: Pick<Storage, 'getItem' | 'setItem'>, account: string): DepositStore =>
  listStore({ storage, key: `hl.addmoney.deposits.${account.toLowerCase()}`, wellFormed, finished: 'claimed', words: (reason, cause) => new AddMoneyError(reason, cause) });

/** A page closed while the wallet was asking leaves "started": the person may have said yes, so it counts for a while. */
export const STARTED_MS = 15 * 60_000;
/**
 * Less than this route ever deposits. Anybody can send next to nothing to this account with a secret hash that they read on Ethereum: it is
 * this person's money all the same, but it must not keep them from adding theirs.
 */
export const isDust = (e: Pick<DepositEntry, 'amount'>): boolean => BigInt(e.amount) < MIN_DEPOSIT;
export const isOpen = (e: DepositEntry, now = Date.now()): boolean => !isDust(e) && (e.state === 'sent' || e.state === 'mined' || (e.state === 'started' && ago(e.updatedAt, now) < STARTED_MS));

/* ── Ethereum ────────────────────────────────────────────────────────────────────────────────────── */

/** viem's public client. */
export interface DepositL1 {
  readContract(a: any): Promise<any>;
  simulateContract(a: any): Promise<{ result: any }>;
  estimateContractGas(a: any): Promise<bigint>;
  waitForTransactionReceipt(a: any): Promise<any>;
  getTransactionReceipt(a: any): Promise<any>;
  getTransaction(a: { hash: `0x${string}` }): Promise<{ from: string; nonce: number }>;
  getTransactionCount(a: { address: `0x${string}` }): Promise<number>;
  getBalance(a: { address: `0x${string}` }): Promise<bigint>;
  estimateFeesPerGas(): Promise<{ maxFeePerGas?: bigint; gasPrice?: bigint }>;
  getBlock(): Promise<{ timestamp: bigint }>;
  getLogs(a: any): Promise<any[]>;
  getBlockNumber(): Promise<bigint>;
}
/** The person's Ethereum wallet. */
export type DepositWallet = EthereumWallet;

export interface Quote {
  /** What leaves the Ethereum wallet, what Shield keeps, and what arrives. */
  amount: bigint;
  fee: bigint;
  net: bigint;
}

/** The portal on Ethereum is the pinned one, on the pinned network, open, and its fee is within the pinned limit. Returns what a deposit gives. */
export async function readPortal(l1: Pick<DepositL1, 'readContract'>, pins: ShieldPins, amount: bigint): Promise<Quote> {
  const read = (functionName: string, args?: readonly unknown[]) => l1.readContract({ address: pins.l1Portal, abi: PORTAL_ABI, functionName, ...(args ? { args } : {}) });
  const [underlying, bridge, version, inbox, active, paused, bps, fee] = await fromEthereum(Promise.all([
    ...['underlying', 'l2Bridge', 'rollupVersion', 'inbox', 'depositsActive', 'paused', 'feeBasisPoints'].map((f) => read(f)), read('calculateFee', [amount]),
  ]));
  if (!same(underlying, pins.usdc) || !same(bridge, pins.l2Bridge) || !sameNumber(version, pins.rollupVersion) || !same(inbox, pins.inbox)) throw new AddMoneyError('portal');
  if (active !== true || paused !== false) throw new AddMoneyError('closed');
  const taken = BigInt(fee);
  // Both the rate and the figure: a portal that says 0.5% and takes 5% is refused by the second.
  if (BigInt(bps) > BigInt(pins.maxFeeBps) || taken < 0n || taken * 10_000n > amount * BigInt(pins.maxFeeBps) || taken >= amount) throw new AddMoneyError('fee');
  return { amount, fee: taken, net: amount - taken };
}

export type AddMoneyStep = 'checking' | 'sign' | 'approve' | 'approving' | 'deposit' | 'depositing';

export interface DepositContext {
  l1: DepositL1;
  wallet: DepositWallet;
  pins: ShieldPins;
  /** This account's Aztec address. */
  me: string;
  /** Secret number i of this account. */
  secret: (index: number) => Promise<bigint>;
  store: DepositStore;
  /** The deposits on Ethereum, by whoever has looked for them already. */
  search?: DepositSearch;
  /** cUSDC this account already holds, public and private. */
  held: bigint;
  /** New value is allowed now, and the network is the pinned one; throws in words. */
  assertAllowed: () => Promise<void>;
  /** Shield's bridge on Aztec is the pinned one and answers a claim as it should; throws AddMoneyError. */
  checkBridge: () => Promise<void>;
  /** This account can pay the last step on Aztec. */
  canPayClaim: () => Promise<boolean>;
  /** Shield's signed permission for this amount. */
  permission: (amount: bigint, chainSeconds: () => Promise<bigint>) => Promise<DepositPermission>;
  /** That permission was used, may have been used, or was refused by the portal: it is not offered again. */
  permissionSpent?: () => void;
  onStep?: (s: AddMoneyStep, l1TxHash?: string, id?: string) => void;
  now?: () => number;
  wait?: (ms: number) => Promise<void>;
}

/**
 * What this device knows comes before any question: with a deposit on its way, a connection that fails now must not say that the
 * money is still in the Ethereum wallet. That of the first one is not.
 */
export function mayStart(store: DepositStore, now: number): void {
  if (store.list().some((e) => isOpen(e, now))) throw new AddMoneyError('open');
}

const running = new Set<string>();
const words = (reason: ConstructorParameters<typeof AddMoneyError>[0], cause?: unknown) => new AddMoneyError(reason, cause);

/** One deposit, until Ethereum has confirmed it. `shown` is what the person saw arrive: never less than that. */
export async function runDeposit(ctx: DepositContext, amount: bigint, shown: bigint): Promise<DepositEntry> {
  const lock = ctx.me.toLowerCase();
  if (running.has(lock)) throw new AddMoneyError('tab');
  running.add(lock);
  try {
    // Counted as a payment in progress (single-flight.ts): the person may be in another app signing, and meanwhile this page must
    // not load again for a new version, nor the private wallet close itself or be handed to another tab.
    return (await singleFlight()(() => alone(lock, 'tab', () => run(ctx, amount, shown))))!;
  } catch (e) {
    throw inWords(e); // once it was sent, every error is already in our words: a lost connection here means before
  } finally {
    running.delete(lock);
  }
}

async function run(ctx: DepositContext, amount: bigint, shown: bigint): Promise<DepositEntry> {
  const { l1, wallet, pins, store } = ctx;
  const now = ctx.now ?? Date.now;
  const wait = ctx.wait ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const step = ctx.onStep ?? (() => {});
  step('checking');
  mayStart(store, now());
  if (amount < MIN_DEPOSIT) throw new AddMoneyError('amount');
  if (ctx.held + amount > MAX_HELD) throw new AddMoneyError('max');
  if (wallet.chainId !== pins.l1ChainId) throw new AddMoneyError('chain');
  await answered(ctx.assertAllowed(), ASK_MS, 'network');
  // What Ethereum already has comes first: a deposit this device lost sight of must not be made twice.
  // It is also the way back if this device loses its record, so without it there is no deposit.
  try {
    await findDeposits(ctx);
  } catch (e) {
    throw e instanceof AddMoneyError ? e : new AddMoneyError('search', e);
  }
  const before = store.list();
  if (before.some((e) => isOpen(e, now()))) throw new AddMoneyError('open');
  const quote = await readPortal(l1, pins, amount);
  if (quote.net < shown) throw new AddMoneyError('fee');
  const usdc = { address: pins.usdc, abi: ERC20_ABI } as const;
  if (BigInt(await fromEthereum(l1.readContract({ ...usdc, functionName: 'balanceOf', args: [wallet.account] }))) < amount) throw new AddMoneyError('usdc');
  const [eth, fees] = await fromEthereum(Promise.all([l1.getBalance({ address: wallet.account }), l1.estimateFeesPerGas()]));
  const price = fees.maxFeePerGas ?? fees.gasPrice ?? 0n;
  if (price <= 0n || eth < DEPOSIT_GAS_BUDGET * price) throw new AddMoneyError('eth');
  await answered(ctx.checkBridge(), ASK_MS, 'network');
  if (!(await answered(ctx.canPayClaim(), ASK_MS, 'network'))) throw new AddMoneyError('juice');

  // A secret not used yet on this device, or the first one again: two deposits with one secret are still two messages.
  const used = new Set(before.map((e) => e.index));
  let index = 0;
  while (used.has(index) && index < DEPOSIT_SECRETS - 1) index++;
  if (used.has(index)) index = 0;
  const hash = await secretHash(await ctx.secret(index));

  // Permission first: a refusal must cost nothing, and an approval costs gas.
  const chainSeconds = async () => BigInt((await fromEthereum(l1.getBlock())).timestamp);
  step('sign');
  let permission = await ctx.permission(amount, chainSeconds);

  // The exact amount, never unlimited.
  await approveExact({ l1, wallet, token: pins.usdc, spender: pins.l1Portal, amount, words, wait, onStep: (h) => (h ? step('approving', h) : step('approve')) });
  if (!hasTime(deadlineOf(permission), await chainSeconds())) {
    step('sign');
    permission = await ctx.permission(amount, chainSeconds);
  }

  // The message this deposit would send must be the one Shield's bridge will look for on Aztec.
  const call = {
    address: pins.l1Portal, abi: PORTAL_ABI, functionName: 'depositToAztecPublic', args: [ctx.me, amount, hash, permission.cleanHands, permission.passport], account: wallet.account,
  } as const;
  let gas: bigint;
  let result: readonly [string, bigint, bigint];
  try {
    result = (await l1.simulateContract(call)).result;
    gas = (await l1.estimateContractGas(call)) * 2n; // a limit, not a cost: the Inbox insert varies with its index
  } catch (e) {
    if (lost(e)) throw new AddMoneyError('network', e); // nobody said that Ethereum would refuse it
    ctx.permissionSpent?.();
    throw new AddMoneyError('simulate', e);
  }
  const [key, leafIndex, net] = result;
  if (BigInt(net) < shown) throw new AddMoneyError('fee');
  if (BigInt(key) !== (await depositMessageHash(pins, { to: ctx.me, net: BigInt(net), secretHash: hash, leafIndex: BigInt(leafIndex) }))) throw new AddMoneyError('message');
  if (BigInt(net) !== quote.net) throw new AddMoneyError('fee'); // a good message, for another amount: Shield changed its fee just now

  // Asking the wallet takes minutes: another tab of this account may have deposited meanwhile.
  if (store.list().some((e) => isOpen(e, now()))) throw new AddMoneyError('open');
  const entry: DepositEntry = { id: `add-${now()}-${index}`, index, amount: amount.toString(), net: quote.net.toString(), state: 'started', updatedAt: now() };
  const said = await sendOnce({
    l1, wallet, call: { ...call, gas }, store, entry, words, now, onAsk: () => step('deposit', undefined, entry.id), onMayLeave: ctx.permissionSpent, onSent: (h) => step('depositing', h, entry.id),
    find: async () => {
      await findDeposits(ctx);
      return store.list().find((x) => x.id === entry.id && (x.state === 'mined' || x.state === 'claimed'));
    },
  });
  if ('found' in said) return said.found;
  return confirmDeposit(ctx, said.sent).catch((e: unknown) => { throw e instanceof AddMoneyError ? e : new AddMoneyError('unconfirmed', e); });
}

type FindContext = Pick<DepositContext, 'l1' | 'pins' | 'me' | 'secret' | 'store' | 'now' | 'search'>;

/** What finds the deposits of an account: kept for as long as the page is open, because the first look is long (search.ts). */
export const depositSearch = (l1: DepositL1, pins: ShieldPins, me: string, now?: () => number): DepositSearch =>
  new DepositSearch(l1, { address: pins.l1Portal, event: PORTAL_ABI.find((x) => x.type === 'event')!, args: { to: me as `0x${string}` } }, DEPOSITS_FROM_BLOCK, now);

/** This deposit's event in a receipt, or null. A wallet can replace a transaction (speed up, cancel): what counts is the event for our secret. */
async function depositIn(ctx: FindContext, e: DepositEntry, receipt: any): Promise<DepositEntry | null> {
  if (receipt.status !== 'success') return null;
  const mine = await secretHash(await ctx.secret(e.index));
  const { decodeEventLog } = await import('viem');
  for (const log of receipt.logs) {
    if (!same(log.address, ctx.pins.l1Portal)) continue;
    let d: any;
    try { d = decodeEventLog({ abi: PORTAL_ABI, data: log.data, topics: log.topics }); } catch { continue; }
    if (d.eventName !== 'DepositToAztecPublic') continue;
    const found = await fromEvent(ctx, d.args, e.index, mine, receipt.transactionHash ?? e.l1TxHash);
    if (found) return { ...e, ...found, id: e.id };
  }
  return null;
}

/** An amount on Aztec is smaller than this, and so is any place in its tree. */
const U128 = 1n << 128n;
/** An event of the portal as a deposit of this account, checked against the message it must be; null when it is not. */
async function fromEvent(ctx: FindContext, a: any, index: number, mine: string, l1TxHash: string): Promise<Omit<DepositEntry, 'id'> | null> {
  if (!same(a?.to, ctx.me) || !same(a.secretHash, mine) || !hex32(a.key)) return null;
  // What Aztec mints is what the event says, after the fee, whatever was expected before.
  let [net, fee, leafIndex] = [0n, 0n, 0n];
  try { [net, fee, leafIndex] = [BigInt(a.amount), BigInt(a.fee), BigInt(a.index)]; } catch { return null; } // not numbers: one bad answer does not hide the rest
  // The hash covers everything but the fee and the transaction, which only a dishonest server would get wrong.
  if (net <= 0n || fee < 0n || fee > net || net >= U128 || leafIndex < 0n || leafIndex >= U128 || !hex32(l1TxHash) || (await depositMessageHash(ctx.pins, { to: ctx.me, net, secretHash: mine, leafIndex })) !== BigInt(a.key)) return null;
  return { index, amount: (net + fee).toString(), net: net.toString(), state: 'mined', l1TxHash, leafIndex: leafIndex.toString(), messageHash: String(a.key), updatedAt: (ctx.now ?? Date.now)() };
}

/** Ethereum's answer for a deposit that was sent: mined with our message, refused, or not known yet. */
export async function confirmDeposit(ctx: FindContext, e: DepositEntry): Promise<DepositEntry> {
  let receipt: any;
  try {
    receipt = await ctx.l1.waitForTransactionReceipt({ hash: e.l1TxHash, timeout: 180_000 });
  } catch (cause) {
    throw new AddMoneyError('unconfirmed', cause);
  }
  return settleDeposit(ctx, e, receipt);
}

/** Writes down what a receipt says of a deposit: mined with our message, or refused (and then throws 'reverted'). */
export async function settleDeposit(ctx: FindContext, e: DepositEntry, receipt: any): Promise<DepositEntry> {
  const end = settle(ctx.store, e, receipt, await depositIn(ctx, e, receipt), ['mined', 'claimed'], ctx.now ?? Date.now);
  if ('is' in end) return end.is;
  throw new AddMoneyError(end.not === 'cancelled' ? 'cancelled' : 'reverted');
}

/**
 * Every deposit of this account on Ethereum, from the wallet alone: after a sign-out, on another device, or when this
 * one lost sight of a deposit it sent. Each must hash to the message the portal recorded. A deposit this device knows
 * with another message (Ethereum reordered its last blocks) is corrected. Returns how many entries changed, and the
 * messages Ethereum holds now.
 */
export async function findDeposits(ctx: FindContext): Promise<{ changed: number; messages: Set<string> }> {
  const logs = (await (ctx.search ?? depositSearch(ctx.l1, ctx.pins, ctx.me, ctx.now)).read()).filter((l) => same(l?.address, ctx.pins.l1Portal));
  const messages = new Set<string>();
  if (logs.length === 0) return { changed: 0, messages };
  const hashes = await Promise.all(Array.from({ length: DEPOSIT_SECRETS }, async (_, i) => (await secretHash(await ctx.secret(i))).toLowerCase()));
  const found: Array<Omit<DepositEntry, 'id'>> = [];
  for (const log of logs) {
    const index = hashes.indexOf(String(log.args?.secretHash).toLowerCase());
    if (index < 0) continue; // made elsewhere: Ledger Chat does not hold its secret
    const d = await fromEvent(ctx, log.args, index, hashes[index], log.transactionHash);
    if (!d) continue;
    found.push(d);
    messages.add(d.messageHash!.toLowerCase());
  }
  // From reading the list to writing it nothing is waited for: another tab may be finishing one of these.
  const known = ctx.store.list();
  let changed = 0;
  for (const d of found) {
    // One that was given up and is on Ethereum after all comes back: given up is not gone.
    const twin = known.find((e) => e.messageHash && sameNumber(e.messageHash, d.messageHash));
    if (twin && twin.state !== 'failed') continue;
    const open = twin ?? known.find((e) => (e.state === 'mined' && same(e.l1TxHash, d.l1TxHash) && !messages.has(String(e.messageHash).toLowerCase()))
      || (['sent', 'started', 'failed'].includes(e.state) && !e.messageHash && (same(e.l1TxHash, d.l1TxHash) || (e.index === d.index && e.net === d.net))));
    ctx.store.keep({ ...d, id: open?.id ?? `add-${d.leafIndex}` });
    if (open) known.splice(known.indexOf(open), 1);
    changed++;
  }
  return { changed, messages };
}
