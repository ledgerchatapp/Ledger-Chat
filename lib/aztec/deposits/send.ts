/**
 * lib/aztec/deposits/send.ts: one deposit on Ethereum from the person's own wallet, for whatever it carries: an exact approval, and one
 * transaction that is written down before the wallet is asked. What it says when it fails is of each kind (`words`); when it says it is
 * decided here, once:
 *
 *   - Only a clear no means that nothing left. A lost answer, an odd one or none at all counts as "may have left".
 *   - While the wallet is asked, Ethereum is looked at too: the answer of a phone gets lost on its way back.
 *   - What the wallet sent and nobody confirms is followed by its hash and by its number (`became`), and never sent again.
 */
import { LOOK_MS, WALLET_MS, ago, declined, lost, refusedBefore, stillPending, unknownTransaction } from './patience';
import { hex32, type Deposit, type ListStore } from './store';

export type SendReason = 'rejected' | 'chain' | 'wallet' | 'silent' | 'approval' | 'slow' | 'network' | 'unclear';
export type Words = (reason: SendReason, cause?: unknown) => Error;

/** The person's Ethereum wallet. */
export interface EthereumWallet {
  account: `0x${string}`;
  chainId: number;
  writeContract(a: any): Promise<`0x${string}`>;
}
/** That wallet, from viem's client of it (wagmi's useWalletClient). Only for one that has an account and a network. */
export const ethereumWallet = (w: { account?: { address: `0x${string}` }; chain?: { id: number }; writeContract: (a: any) => Promise<`0x${string}`> }): EthereumWallet =>
  ({ account: w.account!.address, chainId: w.chain!.id, writeContract: (a) => w.writeContract({ ...a, chain: w.chain }) });
/** What is asked of Ethereum about a deposit that was sent (viem's public client). */
export interface SentReader {
  getTransaction(a: { hash: `0x${string}` }): Promise<{ from?: unknown; nonce?: unknown }>;
  getTransactionCount(a: { address: `0x${string}` }): Promise<number>;
  getTransactionReceipt(a: any): Promise<any>;
}

const ALLOWANCE_ABI = [
  { type: 'function', name: 'allowance', stateMutability: 'view', inputs: [{ name: 'o', type: 'address' }, { name: 's', type: 'address' }], outputs: [{ name: '', type: 'uint256' }] },
  { type: 'function', name: 'approve', stateMutability: 'nonpayable', inputs: [{ name: 's', type: 'address' }, { name: 'v', type: 'uint256' }], outputs: [{ name: '', type: 'bool' }] },
] as const;

const NO_ANSWER = Symbol('no answer');
const inTime = async <T>(asked: Promise<T>, ms: number): Promise<T | typeof NO_ANSWER> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([asked, new Promise<typeof NO_ANSWER>((r) => { timer = setTimeout(() => r(NO_ANSWER), ms); })]);
  } finally {
    clearTimeout(timer);
  }
};

export interface Approval {
  l1: { readContract(a: any): Promise<any>; waitForTransactionReceipt(a: any): Promise<any> };
  wallet: EthereumWallet;
  token: string;
  spender: string;
  amount: bigint;
  words: Words;
  /** Called before the wallet is asked, and again with the hash. */
  onStep: (hash?: `0x${string}`) => void;
  wait?: (ms: number) => Promise<void>;
}

/** Lets `spender` take this exact amount, never more. Nothing moves with it. Asks for nothing when it is allowed already. */
export async function approveExact({ l1, wallet, token, spender, amount, words, onStep, wait = (ms) => new Promise((r) => { setTimeout(r, ms); }) }: Approval): Promise<void> {
  const allowance = async (): Promise<bigint> => {
    try { return BigInt(await l1.readContract({ address: token, abi: ALLOWANCE_ABI, functionName: 'allowance', args: [wallet.account, spender] })); } catch (e) { throw words('network', e); }
  };
  if ((await allowance()) >= amount) return;
  onStep();
  let hash: unknown;
  try {
    hash = await inTime(wallet.writeContract({ address: token, abi: ALLOWANCE_ABI, functionName: 'approve', args: [spender, amount], account: wallet.account }), WALLET_MS);
  } catch (e) {
    throw words(declined(e) ? 'rejected' : refusedBefore(e) ?? 'approval', e);
  }
  if (hash === NO_ANSWER) throw words('silent');
  if (!hex32(hash)) throw words('approval');
  onStep(hash);
  const r = await l1.waitForTransactionReceipt({ hash }).catch((e: unknown) => { throw words(lost(e) ? 'network' : stillPending(e) ? 'slow' : 'approval', e); });
  if (r?.status !== 'success') throw words('approval');
  // Another server of the same RPC may be a block behind. The person may also have lowered the amount in the wallet.
  for (let i = 0; (await allowance()) < amount; i++) {
    if (i === 5) throw words('approval');
    await wait(3000);
  }
}

export interface Sending<E extends Deposit> {
  l1: SentReader;
  wallet: EthereumWallet;
  /** The call to the portal, simulated already. */
  call: any;
  store: ListStore<E>;
  /** In state "started". It is written down here, or nothing is sent. */
  entry: E;
  words: Words;
  /** This deposit, when Ethereum shows it: asked every LOOK_MS while the wallet is. */
  find: () => Promise<E | undefined>;
  /** It is written down, and the wallet is asked now. */
  onAsk: () => void;
  /** From this moment the money may have left. */
  onMayLeave?: () => void;
  onSent: (hash: string | undefined) => void;
  now: () => number;
}

/** Asks the wallet for the deposit, once. Returns it as sent, or as found on Ethereum before the wallet said a word. */
export async function sendOnce<E extends Deposit>({ l1, wallet, call, store, entry, words, find, onAsk, onMayLeave, onSent, now }: Sending<E>): Promise<{ sent: E } | { found: E }> {
  store.put(entry); // a device that cannot write it down does not deposit
  onAsk();
  const asked = wallet.writeContract(call);
  /** Only a clear no closes it. Any other error may come after the wallet sent it: it stays, and Ethereum is asked. */
  const close = (e: unknown): 'rejected' | 'chain' | 'wallet' | null => {
    const no = declined(e) ? 'rejected' : refusedBefore(e);
    if (no) store.move(entry.id, ['started'], { state: 'failed', updatedAt: now() } as Partial<E>);
    return no;
  };
  const isSent = (hash: string) => ({ state: 'sent', l1TxHash: hash, updatedAt: now() }) as Partial<E>;
  // The person may have said yes, and the answer got lost on its way back from the phone. Then Ethereum shows it first.
  let waiting = true;
  const onEthereum = (async (): Promise<E> => {
    for (;;) {
      await new Promise((r) => { setTimeout(r, LOOK_MS); });
      if (!waiting) return new Promise<never>(() => {});
      const e = await find().catch(() => undefined); // the wallet is still being asked: its answer, or the next look
      if (e) return e;
    }
  })();
  let said: unknown;
  try {
    const first = await Promise.race([inTime(asked, WALLET_MS).then((x) => ({ said: x, found: null })), onEthereum.then((found) => ({ said: null, found }))]);
    if (first.found) {
      onMayLeave?.();
      onSent(first.found.l1TxHash);
      return { found: first.found };
    }
    said = first.said;
  } catch (e) {
    const no = close(e);
    if (no) throw words(no, e);
    onMayLeave?.();
    throw words('unclear', e);
  } finally {
    waiting = false;
  }
  // From here on the money may have left. Nothing below may say that it did not, not even a device that cannot write any more:
  // "started" is written down already, and Ethereum has the rest.
  onMayLeave?.();
  if (said === NO_ANSWER) {
    // If an answer comes later it is written down, whoever is still looking.
    asked.then((late) => { if (hex32(late)) store.move(entry.id, ['started'], isSent(late)); }, close).catch(() => {});
    throw words('unclear');
  }
  // Some wallets of several owners answer with something else than a transaction: Ethereum is asked for the deposit itself.
  if (!hex32(said)) throw words('unclear');
  const sent = { ...entry, ...isSent(said) } as E;
  try { store.move(entry.id, ['started'], isSent(said)); } catch { /* found again on Ethereum */ }
  onSent(said);
  // Its number, while Ethereum still shows it waiting: if the person cancels it later, that is how it is known.
  void (async () => numbered(store, entry.id, await l1.getTransaction({ hash: said as `0x${string}` })))().catch(() => {});
  return { sent };
}

/** Writes down who sent a transaction and with which number. */
export function numbered<E extends Deposit>(store: ListStore<E>, id: string, t: { from?: unknown; nonce?: unknown }): E | undefined {
  if (!Number.isInteger(t.nonce) || typeof t.from !== 'string' || !/^0x[0-9a-fA-F]{40}$/.test(t.from)) return undefined;
  return store.move(id, ['sent'], { from: t.from, nonce: t.nonce as number } as Partial<E>);
}

/**
 * What became of a deposit that was sent and that nobody confirmed, asked once and without waiting: its receipt; "taken" when another
 * transaction of the same wallet has its number, so it can never be; "waiting"; or null when Ethereum does not say.
 */
export async function became<E extends Deposit>(l1: SentReader, store: ListStore<E>, e: E): Promise<{ receipt: any } | 'taken' | 'waiting' | null> {
  // The number first, the receipt after: the other way round, a block in between would read as a replacement.
  const known: Deposit | undefined = e.nonce !== undefined ? e : await l1.getTransaction({ hash: e.l1TxHash as `0x${string}` }).then((t) => numbered(store, e.id, t)).catch(() => undefined);
  const used = known?.nonce !== undefined ? await l1.getTransactionCount({ address: known.from as `0x${string}` }).catch(() => 0) : 0;
  const receipt = await l1.getTransactionReceipt({ hash: e.l1TxHash }).catch((x: unknown) => (unknownTransaction(x) ? null : undefined));
  if (receipt) return { receipt };
  if (receipt === undefined) return null;
  // Without its number, as with the wallets that send in private, nobody can say that it was replaced, and it is waited for.
  return known?.nonce !== undefined && used > known.nonce ? 'taken' : 'waiting';
}

/** Writes down what a receipt says: `mined`, when it holds this deposit, or why not. Null when it was not made. */
export function settle<E extends Deposit>(store: ListStore<E>, e: E, receipt: { status?: string }, mined: E | null, finished: readonly E['state'][], now: () => number): { is: E } | { not: 'refused' | 'cancelled' } {
  // It went through and is not our deposit: something else took its place, as when a wallet cancels.
  const why = receipt.status === 'success' ? 'cancelled' as const : 'refused' as const;
  const { id: _id, ...change } = mined ? { ...mined, why: undefined } : { ...e, state: 'failed', why, updatedAt: now() };
  let written: E | undefined;
  try { written = store.move(e.id, ['started', 'sent', 'failed'], change as unknown as Partial<Omit<E, 'id'>>); } catch { /* Ethereum says it, written down or not */ }
  // It went on while Ethereum was answering (found by its event, or finished already): that is what counts.
  if (written && finished.includes(written.state)) return { is: written };
  return mined ? { is: mined } : { not: why };
}

/** A deposit that Ethereum has not mined in a day, or that it says it does not know any more, is given up. If it appears, it is back. */
export const SENT_MS = 24 * 3_600_000;
/** Servers of one RPC may be some blocks apart: that a transaction was replaced has to be true for this long. */
export const REPLACED_MS = 60_000;

/** Follows the deposits that nobody confirmed, for as long as the page is open. */
export class Follower<E extends Deposit> {
  private readonly replacedAt = new Map<string, number>();
  constructor(private readonly store: ListStore<E>, private readonly settleIt: (e: E, receipt: any) => Promise<unknown>) {}

  /** Asked once, without waiting. `searched`: its event was looked for just now, and is not there. `blind`: it could not be looked for. */
  async look(l1: SentReader, e: E, now: number, { searched, blind }: { searched: boolean; blind: boolean }): Promise<void> {
    const end = await became(l1, this.store, e);
    if (end && typeof end === 'object') {
      await this.settleIt(e, end.receipt).catch(() => {});
      return;
    }
    const give = (why: 'cancelled' | 'unknown') => this.store.move(e.id, ['sent'], { state: 'failed', why, updatedAt: now } as Partial<E>);
    if (end === 'taken') {
      const since = this.replacedAt.get(e.id) ?? now;
      this.replacedAt.set(e.id, since);
      if (searched && ago(since, now) >= REPLACED_MS) give('cancelled');
    } else this.replacedAt.delete(e.id);
    if (!blind && ago(e.updatedAt, now) > SENT_MS) give('unknown');
  }
}
