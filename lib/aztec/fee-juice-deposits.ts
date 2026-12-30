/**
 * lib/aztec/fee-juice-deposits.ts: AZTEC from the person's Ethereum wallet into Fee Juice, for their own account or for a contact's.
 *
 * It goes one way: Fee Juice cannot be sent back, so a deposit made twice by mistake is money spent. The record, the sending and the
 * search are those of every deposit (lib/aztec/deposits). What is of this one:
 *
 *   - It is written down before the wallet is asked. Until 30 December 2026 it was only known once Ethereum had confirmed it: a page
 *     closed in between forgot it, and the person saw nothing on its way.
 *   - The message that Aztec will look for is computed here, before the deposit and for each one that is found. Another portal, another
 *     network or a server that lies stops there.
 *   - Whether one was used is asked of Aztec (`feeMessageUsed`), and not remembered by the number of its secret: a number may serve two
 *     deposits, and another device remembers nothing.
 */
import { ADD_MONEY_TEXT } from './add-money/texts';
import { ago, alone, answered, lost } from './deposits/patience';
import { DepositSearch } from './deposits/search';
import { Follower, approveExact, sendOnce, settle, type EthereumWallet, type SentReader } from './deposits/send';
import { FAILED_MS, amountText, hex32, isUnconfirmed, listStore, same, sameNumber, takeIn, wellFormedDeposit, type Deposit, type ListStore } from './deposits/store';
import { ERC20_ABI, FEE_JUICE_PORTAL_ABI, L1_GAS_BUDGET, pinnedFeeJuice, type BridgeStep, type FeeJuiceClaim } from './fee-juice';
import { withSpares, type LogServer } from './l1-logs';
import { AZTEC_NETWORKS } from './sequencer/networks';
import { singleFlight } from './single-flight';

/** Every sentence a Fee Juice deposit can fail with. None may leave the person unsure where their AZTEC is. */
export const FEE_DEPOSIT_MESSAGES = {
  amount: 'Enter an amount of AZTEC above zero.',
  chain: 'Switch your Ethereum wallet to Ethereum mainnet. Nothing was moved.',
  aztec: 'Your Ethereum wallet does not hold enough AZTEC. Nothing was moved.',
  eth: 'Your Ethereum wallet does not hold enough ETH for the Ethereum fee. Nothing was moved.',
  network: 'The connection failed before the deposit was sent. Your AZTEC is still in your Ethereum wallet. Check your connection and try again.',
  silent: 'Your Ethereum wallet did not answer. Open it and look for a request that is waiting there, then try again. Your AZTEC is still in your Ethereum wallet.',
  wallet: 'Your Ethereum wallet did not take the request. Unlock it, check that it is on this same account and that no other request is waiting there, then try again. Your AZTEC is still in your Ethereum wallet.',
  tab: 'Another deposit is being made right now, in this tab or in another one. Answer it in your Ethereum wallet, or wait a few minutes. Nothing was moved.',
  unreadable: 'The list of deposits on this device cannot be read, so no new one can be made. Nothing is lost: the list can be made again from Ethereum.',
  search: 'Your deposits could not be looked up on Ethereum right now. Nothing is lost: try again in a few minutes.',
  record: 'This device could not record the deposit, so it was not made. Your AZTEC is still in your Ethereum wallet.',
  open: 'A deposit was sent, or may have been, and Ethereum has not confirmed it yet. Wait for it before making another one.',
  approval: 'The approval did not go through. Your AZTEC is still in your Ethereum wallet.',
  slow: 'Ethereum has not confirmed the approval yet. It moves no money. Try again in a few minutes. Your AZTEC is still in your Ethereum wallet.',
  message: 'The deposit would not have been claimable on Aztec, so it was stopped. Your AZTEC is still in your Ethereum wallet.',
  rejected: 'You declined it in your Ethereum wallet. Your AZTEC is still there.',
  simulate: 'Ethereum would refuse this deposit. Your AZTEC is still in your Ethereum wallet.',
  reverted: 'Ethereum refused the deposit. Your AZTEC is still in your Ethereum wallet.',
  cancelled: 'This deposit was cancelled or replaced in your Ethereum wallet, so it was not made. Look at its history before making another one.',
  unconfirmed: 'The deposit was sent, and Ethereum has not confirmed it yet. Do not make another one: it is looked up here.',
  unclear: 'Your Ethereum wallet did not say whether it sent the deposit. Look at its history before trying again. If it was sent, it appears here.',
} as const;
export type FeeDepositReason = keyof typeof FEE_DEPOSIT_MESSAGES;
/** Of one that was not made in the end, and why. The last two are of every deposit. */
export const FEE_DEPOSIT_WHY = { refused: 'Ethereum refused it. Your AZTEC is still in your Ethereum wallet.', cancelled: ADD_MONEY_TEXT.cancelled, unknown: ADD_MONEY_TEXT.unknown } as const;

export class FeeDepositError extends Error {
  constructor(readonly reason: FeeDepositReason, readonly cause?: unknown) {
    super(FEE_DEPOSIT_MESSAGES[reason]);
    this.name = 'FeeDepositError';
  }
}
const words = (reason: FeeDepositReason, cause?: unknown) => new FeeDepositError(reason, cause);

/* ── The message ─────────────────────────────────────────────────────────────────────────────────── */

export interface FeePins { portal: string; token: string; l1ChainId: number; rollupVersion: number }
export const feePins = (): FeePins => ({ ...pinnedFeeJuice('mainnet'), rollupVersion: AZTEC_NETWORKS.mainnet.rollupVersion });

/**
 * The message of this deposit, as Aztec will look for it. Its sender is not the portal: Aztec's Inbox writes the address of Fee Juice
 * itself in its place (Inbox.sol, "a magic address"), so that the network knows it before the portal exists.
 */
export async function feeMessageHash(pins: FeePins, d: { to: string; amount: bigint; secretHash: string; leafIndex: bigint }): Promise<bigint> {
  const [{ encodeFunctionData, sha256 }, { L1ToL2Message, L1Actor, L2Actor }, { EthAddress }, { ProtocolContractAddress }, { Fr }] = await Promise.all([
    import('viem'), import('@aztec-labs/aztec.js/messaging'), import('@aztec-labs/aztec.js/addresses'), import('@aztec-labs/aztec.js/protocol'), import('@aztec-labs/aztec.js/fields'),
  ]);
  const text = encodeFunctionData({
    abi: [{ type: 'function', name: 'claim', stateMutability: 'nonpayable', inputs: [{ type: 'bytes32' }, { type: 'uint256' }], outputs: [] }] as const,
    args: [d.to as `0x${string}`, d.amount],
  });
  const content = Fr.fromHexString(`0x00${sha256(text).slice(2, 64)}`);
  return new L1ToL2Message(
    new L1Actor(EthAddress.fromField(ProtocolContractAddress.FeeJuice.toField()), pins.l1ChainId), new L2Actor(ProtocolContractAddress.FeeJuice, pins.rollupVersion), content, Fr.fromHexString(d.secretHash), new Fr(d.leafIndex),
  ).hash().toBigInt();
}

/** Whether Aztec has seen this deposit used, at that tip of its chain. "latest" can still be undone; "proven" cannot. */
export async function feeMessageUsed(node: any, messageHash: string, secret: bigint, tip: 'latest' | 'proven'): Promise<boolean> {
  const [{ computeFeeJuiceMessageNullifier }, { siloNullifier }, { MerkleTreeId }, { ProtocolContractAddress }, { Fr }] = await Promise.all([
    import('@aztec-labs/stdlib/messaging'), import('@aztec-labs/stdlib/hash'), import('@aztec-labs/stdlib/trees'), import('@aztec-labs/aztec.js/protocol'), import('@aztec-labs/aztec.js/fields'),
  ]);
  const nullifier = await siloNullifier(ProtocolContractAddress.FeeJuice, await computeFeeJuiceMessageNullifier(Fr.fromHexString(messageHash), new Fr(secret)));
  const [at] = await node.findLeavesIndexes(tip, MerkleTreeId.NULLIFIER_TREE, [nullifier]);
  return at !== undefined;
}

/* ── The record on this device ───────────────────────────────────────────────────────────────────── */

/** started: nothing sent. sent: on Ethereum, not confirmed. mined: on its way to Aztec or waiting there. used: it is in the balance. */
export type FeeDepositState = 'started' | 'sent' | 'mined' | 'used' | 'failed';
export interface FeeDeposit extends Deposit<FeeDepositState> {
  /** The Aztec account that it is credited to: this one, a contact's, or the shared contract of private fees. */
  recipient: string;
  secretHash: string;
  /** Which claim secret of this wallet. Not there when the secret is a contact's. */
  index?: number;
  /** AZTEC, in base units (18 decimals). */
  amount: string;
  leafIndex?: string;
  /** When a transaction of this device took it, until Aztec says so by itself. */
  takenAt?: number;
}
export type FeeDepositStore = ListStore<FeeDeposit>;

const STATES: FeeDepositState[] = ['started', 'sent', 'mined', 'used', 'failed'];
const wellFormed = (e: any): e is FeeDeposit =>
  wellFormedDeposit(e, STATES, ['mined', 'used']) && hex32(e.recipient) && hex32(e.secretHash) && (e.index === undefined || (Number.isInteger(e.index) && e.index >= 0)) && amountText(e.amount) && (e.takenAt === undefined || Number.isFinite(e.takenAt));
const storeAt = (storage: Pick<Storage, 'getItem' | 'setItem'>, key: string): FeeDepositStore => listStore({ storage, key, wellFormed, finished: 'used', words });

/** What this account deposited, or was given. */
export const feeDepositStore = (storage: Pick<Storage, 'getItem' | 'setItem'>, account: string): FeeDepositStore => storeAt(storage, `hl.aztec.feejuice.deposits.${account.toLowerCase()}`);
/** What an Ethereum wallet paid for others from this device (/fees): so that nobody pays twice because a page was closed. */
export const paidFeesStore = (storage: Pick<Storage, 'getItem' | 'setItem'>, payer: string): FeeDepositStore => storeAt(storage, `hl.aztec.feejuice.paid.${payer.toLowerCase()}`);

/* ── The deposit ─────────────────────────────────────────────────────────────────────────────────── */

/** viem's public client. */
export interface FeeL1 extends SentReader {
  readContract(a: any): Promise<any>;
  simulateContract(a: any): Promise<{ result: any }>;
  estimateContractGas(a: any): Promise<bigint>;
  waitForTransactionReceipt(a: any): Promise<any>;
  getBalance(a: { address: `0x${string}` }): Promise<bigint>;
  estimateFeesPerGas(): Promise<{ maxFeePerGas?: bigint; gasPrice?: bigint }>;
  getLogs(a: any): Promise<any[]>;
  getBlockNumber(): Promise<bigint>;
}

/** The deposits of the portal to these accounts, since `from`. */
export const feeSearch = (l1: LogServer, pins: FeePins, recipients: readonly string[], from: bigint, now?: () => number): DepositSearch =>
  new DepositSearch(l1, { address: pins.portal, event: FEE_JUICE_PORTAL_ABI[1], args: { to: recipients.length === 1 ? recipients[0] : [...recipients] } }, from, now);

export interface FeeContext {
  l1: FeeL1;
  pins: FeePins;
  store: FeeDepositStore;
  /** Every deposit that could be ours: who it is credited to and the hash of its secret. */
  ours: () => Promise<Array<{ recipient: string; secretHash: string; index?: number }>>;
  search: DepositSearch;
  /** Only those that this Ethereum account sent: a contact's link may have been paid by others too. */
  by?: string;
  now?: () => number;
}

const U128 = 1n << 128n;
/** An event of the portal as one of our deposits, checked against the message it must be; null when it is not. */
async function fromEvent(ctx: FeeContext, a: any, mine: { recipient: string; secretHash: string; index?: number }, l1TxHash: unknown): Promise<Omit<FeeDeposit, 'id'> | null> {
  if (!same(a?.to, mine.recipient) || !same(a.secretHash, mine.secretHash) || !hex32(a.key) || !hex32(l1TxHash)) return null;
  let [amount, leafIndex] = [0n, 0n];
  try { [amount, leafIndex] = [BigInt(a.amount), BigInt(a.index)]; } catch { return null; } // not numbers: one bad answer does not hide the rest
  if (amount <= 0n || amount >= U128 || leafIndex < 0n || leafIndex >= U128 || (await feeMessageHash(ctx.pins, { to: mine.recipient, amount, secretHash: mine.secretHash, leafIndex })) !== BigInt(a.key)) return null;
  return { ...mine, amount: amount.toString(), state: 'mined', l1TxHash, leafIndex: leafIndex.toString(), messageHash: a.key, updatedAt: (ctx.now ?? Date.now)() };
}

/** Every deposit of ours that Ethereum shows. Returns how many this device did not know. */
export async function findFeeDeposits(ctx: FeeContext): Promise<number> {
  const logs = (await ctx.search.read()).filter((l) => same(l?.address, ctx.pins.portal));
  if (!logs.length) return 0;
  const ours = await ctx.ours();
  const found: Array<Omit<FeeDeposit, 'id'>> = [];
  for (const log of logs) {
    const mine = ours.find((o) => same(o.recipient, log.args?.to) && same(o.secretHash, log.args?.secretHash));
    const d = mine && (await fromEvent(ctx, log.args, mine, log.transactionHash));
    if (!d || (ctx.by && !same((await ctx.l1.getTransaction({ hash: d.l1TxHash as `0x${string}` }))?.from, ctx.by))) continue;
    found.push(d);
  }
  return takeIn(ctx.store, found, (d) => `fee-${d.leafIndex}`, (e, d) => same(e.recipient, d.recipient) && same(e.secretHash, d.secretHash) && e.amount === d.amount);
}

/** What a receipt says of one: mined with our message, or why it was not made. */
export async function settleFeeDeposit(ctx: FeeContext, e: FeeDeposit, receipt: any): Promise<FeeDeposit> {
  const { decodeEventLog } = await import('viem');
  let mined: FeeDeposit | null = null;
  for (const log of receipt.status === 'success' ? receipt.logs : []) {
    if (!same(log.address, ctx.pins.portal)) continue;
    let d: any;
    try { d = decodeEventLog({ abi: FEE_JUICE_PORTAL_ABI, data: log.data, topics: log.topics }); } catch { continue; }
    const found = d.eventName === 'DepositToAztecPublic' && (await fromEvent(ctx, d.args, e, receipt.transactionHash ?? e.l1TxHash));
    if (found) mined = { ...e, ...found, id: e.id };
  }
  const end = settle(ctx.store, e, receipt, mined, ['mined', 'used'], ctx.now ?? Date.now);
  if ('is' in end) return end.is;
  throw words(end.not === 'cancelled' ? 'cancelled' : 'reverted');
}

/** What became of the deposits that Ethereum has not confirmed, and which others there are. Returns how many are new; throws when it could not be looked up. */
export async function lookForFees(ctx: FeeContext, follower: Follower<FeeDeposit>): Promise<number> {
  const now = (ctx.now ?? Date.now)();
  let refused: unknown = null;
  const found = await findFeeDeposits(ctx).catch((e: unknown) => { refused = e ?? new Error('search'); return 0; });
  for (const e of ctx.store.list()) if (e.state === 'sent') await follower.look(ctx.l1, e, now, { searched: refused === null, blind: refused !== null });
  if (refused) throw refused instanceof FeeDepositError ? refused : words('search', refused);
  return found;
}
/** On Ethereum and not confirmed, and those that were not made in the end, for some days. */
export const unsettledFees = (store: FeeDepositStore, now: number): FeeDeposit[] =>
  store.list().filter((e) => isUnconfirmed(e, now) || (e.state === 'failed' && e.why !== undefined && ago(e.updatedAt, now) < FAILED_MS));

export interface FeeOrder { recipient: string; secretHash: string; index?: number; amount: bigint }
const running = new Set<string>();

/** One deposit, until Ethereum has confirmed it. `account`: whose record it is, for one at a time. */
export async function runFeeDeposit(ctx: FeeContext, wallet: EthereumWallet, account: string, order: FeeOrder, onStep: (s: BridgeStep, l1TxHash?: string) => void = () => {}): Promise<FeeDeposit> {
  const lock = `hl.feejuice.${account.toLowerCase()}`;
  if (running.has(lock)) throw words('tab');
  running.add(lock);
  try {
    // Counted as a payment in progress: this page does not load again for a new version, nor the private wallet close, meanwhile.
    return (await singleFlight()(() => alone(lock, () => words('tab'), () => run(ctx, wallet, order, onStep))))!;
  } catch (e) {
    // Once it was sent, every error is already in our words: anything else means before.
    throw e instanceof FeeDepositError ? e : words('network', e);
  } finally {
    running.delete(lock);
  }
}

/** With one that Ethereum has not confirmed, nothing else is asked: a connection that fails now must not say that nothing left. */
function mayStart(ctx: FeeContext, order: FeeOrder): void {
  const now = (ctx.now ?? Date.now)();
  if (ctx.store.list().some((e) => same(e.recipient, order.recipient) && isUnconfirmed(e, now))) throw words('open');
}

async function run(ctx: FeeContext, wallet: EthereumWallet, order: FeeOrder, step: (s: BridgeStep, l1TxHash?: string) => void): Promise<FeeDeposit> {
  const { l1, pins, store } = ctx;
  const now = ctx.now ?? Date.now;
  const { amount } = order;
  step('checking');
  mayStart(ctx, order);
  if (amount <= 0n || amount >= U128) throw words('amount');
  if (wallet.chainId !== pins.l1ChainId) throw words('chain');
  if (BigInt(await l1.readContract({ address: pins.token, abi: ERC20_ABI, functionName: 'balanceOf', args: [wallet.account] })) < amount) throw words('aztec');
  const [eth, fees] = await Promise.all([l1.getBalance({ address: wallet.account }), l1.estimateFeesPerGas()]);
  const price = fees.maxFeePerGas ?? fees.gasPrice ?? 0n;
  // Before the approval, which costs too: one with no ETH left for the deposit would be paid for nothing.
  if (price <= 0n || eth < L1_GAS_BUDGET * price) throw words('eth');
  await approveExact({ l1, wallet, token: pins.token, spender: pins.portal, amount, words, onStep: (h) => (h ? step('approval-confirming', h) : step('approving')) });

  // The message this deposit would send must be the one that Aztec will look for.
  const call = { address: pins.portal, abi: FEE_JUICE_PORTAL_ABI, functionName: 'depositToAztecPublic', args: [order.recipient, amount, order.secretHash], account: wallet.account } as const;
  let gas: bigint;
  let result: readonly [string, bigint];
  try {
    result = (await l1.simulateContract(call)).result;
    gas = (await l1.estimateContractGas(call)) * 2n; // a limit, not a cost: the Inbox insert varies with its index
  } catch (e) {
    throw words(lost(e) ? 'network' : 'simulate', e);
  }
  if (BigInt(result[0]) !== (await feeMessageHash(pins, { to: order.recipient, amount, secretHash: order.secretHash, leafIndex: BigInt(result[1]) }))) throw words('message');

  mayStart(ctx, order); // the approval takes minutes: another tab may have deposited meanwhile
  const { recipient, secretHash, index } = order;
  const entry: FeeDeposit = { id: `fee-${now()}-${secretHash.slice(2, 8)}`, recipient, secretHash, ...(index === undefined ? {} : { index }), amount: amount.toString(), state: 'started', updatedAt: now() };
  const said = await sendOnce({
    l1, wallet, call: { ...call, gas }, store, entry, words, now, onAsk: () => step('depositing'), onSent: (h) => step('deposit-confirming', h),
    find: async () => {
      await findFeeDeposits(ctx);
      return store.list().find((x) => x.id === entry.id && (x.state === 'mined' || x.state === 'used'));
    },
  });
  let mined: FeeDeposit;
  if ('found' in said) mined = said.found;
  else {
    const receipt = await l1.waitForTransactionReceipt({ hash: said.sent.l1TxHash, timeout: 180_000 }).catch((e: unknown) => { throw words('unconfirmed', e); });
    mined = await settleFeeDeposit(ctx, said.sent, receipt).catch((e: unknown) => { throw e instanceof FeeDepositError ? e : words('unconfirmed', e); });
  }
  step('deposited', mined.l1TxHash);
  return mined;
}

/* ── The open wallet's own ───────────────────────────────────────────────────────────────────────── */

/** After a transaction of this device took a deposit, how long it is not offered again while Aztec does not show it used. */
export const TAKEN_MS = 10 * 60_000;
/** How long Aztec has to say something of one deposit: the balance is waiting for it, and it is asked again in a moment. */
const ASK_AZTEC_MS = 15_000;
/** The private wallet runs on Aztec Alpha since 11 November 2026: no deposit of it is older than this Ethereum block. */
export const FEE_DEPOSITS_FROM_BLOCK = 26_380_000n;

export interface FeeDepositsHost {
  /** This account's Aztec address. */
  me: string;
  storage: Pick<Storage, 'getItem' | 'setItem'>;
  /** Claim secrets of the wallet: how many, and the one kept for what contacts pay. */
  secrets: number;
  reserved: number;
  /** The secret of deposit `index` credited to this account, or to the shared contract of private fees. */
  secret: (index: number, kind: 'own' | 'private') => Promise<bigint>;
  /** That shared contract, when private fees are on. */
  shared: () => string | null;
  /** Who is asked for the earlier deposits when the app's own server of Ethereum refuses (l1-logs.ts). */
  spares: readonly LogServer[];
  /** First Ethereum block to look from, when the build says one. */
  from?: bigint;
  pins?: FeePins;
  now?: () => number;
}

/** A deposit that can pay a fee, or will. */
export type FeeClaim = FeeJuiceClaim & { ready: boolean };

export class FeeDeposits {
  readonly store: FeeDepositStore;
  private readonly now: () => number;
  private readonly pins: FeePins;
  private readonly hashes = new Map<string, Promise<string>>();
  private readonly searches = new WeakMap<object, { of: string; search: DepositSearch }>();
  private readonly followers = new WeakMap<object, Follower<FeeDeposit>>();

  constructor(private readonly host: FeeDepositsHost) {
    this.now = host.now ?? Date.now;
    this.pins = host.pins ?? feePins();
    this.store = feeDepositStore(host.storage, host.me);
  }

  private to(kind: 'own' | 'private'): string {
    const to = kind === 'own' ? this.host.me : this.host.shared();
    if (!to) throw new Error('Private fees are not available on this network right now.');
    return to.toLowerCase();
  }

  private hash(index: number, kind: 'own' | 'private'): Promise<string> {
    const key = `${kind}:${index}`;
    if (!this.hashes.has(key)) {
      this.hashes.set(key, (async () => {
        const [{ computeSecretHash }, { Fr }] = await Promise.all([import('@aztec-labs/aztec.js/crypto'), import('@aztec-labs/aztec.js/fields')]);
        return (await computeSecretHash(new Fr(await this.host.secret(index, kind)))).toString().toLowerCase();
      })().catch((e) => { this.hashes.delete(key); throw e; }));
    }
    return this.hashes.get(key)!;
  }

  private kinds(): Array<'own' | 'private'> {
    return this.host.shared() ? ['own', 'private'] : ['own'];
  }

  private context(l1: FeeL1): FeeContext {
    const to = this.kinds().map((k) => this.to(k));
    let s = this.searches.get(l1);
    if (!s || s.of !== to.join()) this.searches.set(l1, (s = { of: to.join(), search: feeSearch(withSpares(l1, this.host.spares), this.pins, to, this.host.from && this.host.from > 0n ? this.host.from : FEE_DEPOSITS_FROM_BLOCK, this.now) }));
    return {
      l1, pins: this.pins, store: this.store, search: s.search, now: this.now,
      ours: async () => (await Promise.all(this.kinds().map((kind) => Promise.all(Array.from({ length: this.host.secrets }, async (_, index) => ({ recipient: this.to(kind), secretHash: await this.hash(index, kind), index })))))).flat(),
    };
  }

  /** The number of the next secret: one with no deposit yet, or the first with none on its way. Two with one secret are still two messages. */
  private nextIndex(kind: 'own' | 'private'): number {
    const mine = this.store.list().filter((e) => e.index !== undefined && same(e.recipient, this.to(kind)));
    const free = Array.from({ length: this.host.secrets }, (_, i) => i).filter((i) => i !== this.host.reserved);
    return free.find((i) => !mine.some((e) => e.index === i)) ?? free.find((i) => !mine.some((e) => e.index === i && e.state !== 'used' && e.state !== 'failed')) ?? free[0];
  }

  async deposit(l1: FeeL1, wallet: EthereumWallet, amount: bigint, kind: 'own' | 'private' = 'own', onStep?: (s: BridgeStep, l1TxHash?: string) => void): Promise<FeeDeposit> {
    const index = this.nextIndex(kind);
    return runFeeDeposit(this.context(l1), wallet, this.host.me, { recipient: this.to(kind), secretHash: await this.hash(index, kind), index, amount }, onStep);
  }

  /** Looks on Ethereum: what became of the ones it has not confirmed, and the ones this device does not know. Returns how many are new. */
  async look(l1: FeeL1): Promise<number> {
    const ctx = this.context(l1);
    let follower = this.followers.get(l1);
    if (!follower) this.followers.set(l1, (follower = new Follower(this.store, (e, receipt) => settleFeeDeposit(ctx, e, receipt))));
    return lookForFees(ctx, follower);
  }

  unsettled(): FeeDeposit[] {
    return unsettledFees(this.store, this.now());
  }

  /**
   * The deposits that Ethereum confirmed and Aztec has not used, with whether each can pay now. Aztec is asked for each, so one that was
   * used on another device is not offered: every payment here would fail on it.
   */
  async claims(kind: 'own' | 'private', node: any, arrived: (messageHash: string) => Promise<boolean>): Promise<FeeClaim[]> {
    const ask = <T>(q: Promise<T>): Promise<T | null> => answered(q, ASK_AZTEC_MS, () => new Error('no answer')).catch(() => null);
    const now = this.now();
    let mine: FeeDeposit[] = [];
    try { mine = this.store.list().filter((e) => e.state === 'mined' && e.index !== undefined && same(e.recipient, this.to(kind))); } catch { return []; } // said by the screen of the deposits
    const out = await Promise.all(mine.map(async (e): Promise<FeeClaim | null> => {
      const claim: FeeClaim = { recipient: e.recipient, claimAmount: e.amount, secretIndex: e.index!, messageHash: e.messageHash!, messageLeafIndex: e.leafIndex!, l1TxHash: e.l1TxHash, createdAt: e.updatedAt, ready: false };
      if (!(await ask(arrived(e.messageHash!)))) return claim;
      const used = async (tip: 'latest' | 'proven') => ask(this.host.secret(e.index!, kind).then((secret) => feeMessageUsed(node, e.messageHash!, secret, tip)));
      if (await used('latest')) {
        // Written down only once it cannot be undone: until then it is asked again.
        if (await used('proven')) this.store.move(e.id, ['mined'], { state: 'used', takenAt: undefined, updatedAt: now });
        return null;
      }
      return e.takenAt !== undefined && ago(e.takenAt, now) < TAKEN_MS ? null : { ...claim, ready: true };
    }));
    return out.filter((c): c is FeeClaim => c !== null).sort((a, b) => a.createdAt - b.createdAt);
  }

  /** A transaction of this device took this deposit. False when this device does not know it. */
  take(messageHash: string): boolean {
    try {
      const e = this.store.list().find((x) => x.state === 'mined' && x.messageHash && sameNumber(x.messageHash, messageHash));
      if (!e) return false;
      this.store.move(e.id, ['mined'], { takenAt: this.now() });
      return true;
    } catch { return false; } // the payment went through, whatever this list says: Aztec will say that it was used
  }

  /** Makes the list again when it cannot be read. The next look finds on Ethereum what is missing. */
  rebuild(): void {
    this.store.rebuild();
  }

  /** Until 30 December 2026 only the confirmed ones were kept, in two other lists. They are moved here, once. */
  async bringOld(): Promise<void> {
    const { me, storage } = this.host;
    for (const kind of ['own', 'private'] as const) {
      const key = kind === 'own' ? `hl.aztec.feejuice.claims.${me.toLowerCase()}` : `hl.aztec.privatefees.deposits.${me.toLowerCase()}`;
      let old: any[] = [];
      try { old = JSON.parse(storage.getItem(key) ?? '[]'); } catch { /* nothing of it can be read: Ethereum has them */ }
      if (!Array.isArray(old) || !old.length) continue;
      const known = this.store.list();
      let kept = true;
      for (const c of old) {
        if (known.some((e) => e.messageHash && sameNumber(e.messageHash, c?.messageHash))) continue;
        try {
          this.store.put({ id: `fee-${c.messageLeafIndex}`, recipient: String(c.recipient).toLowerCase(), secretHash: await this.hash(c.secretIndex, kind), index: c.secretIndex, amount: String(c.claimAmount), state: 'mined', l1TxHash: c.l1TxHash, leafIndex: String(c.messageLeafIndex), messageHash: c.messageHash, updatedAt: Number(c.createdAt) || this.now() });
        } catch { kept = false; } // no room, or a secret that is not of this wallet: the old list stays, and Ethereum has it
      }
      if (kept) try { storage.setItem(key, '[]'); } catch { /* read again next time, and skipped */ }
    }
  }
}
