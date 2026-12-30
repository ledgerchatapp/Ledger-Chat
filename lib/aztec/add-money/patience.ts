/**
 * lib/aztec/add-money/patience.ts: what to believe when nobody answers plainly.
 *
 * A wallet on a phone loses its connection without an error: its question stays open for ever, and with it the screen.
 * A lost network, a wallet that refused before sending and a wallet that may have sent are three different things, and
 * only the third one leaves the person waiting. When in doubt it is the third.
 */
import { AddMoneyError, type AddMoneyReason } from './errors';

/** How long the person's wallet has to answer. Shorter than STARTED_MS (deposit.ts): the deposit is still counted when this ends. */
export const WALLET_MS = 10 * 60_000;
/** How long Aztec has to answer before a deposit, or before its last step. Its own client waits for as long as the browser does. */
export const ASK_MS = 2 * 60_000;
/** The sign-in says itself that it lasts five minutes: later, its signature is worth nothing. */
export const SIGN_MS = 5 * 60_000;

/**
 * How long ago something was written down here. A device may have had its clock ahead and be right now: then it was written "in the
 * future", and that is an old thing too, not one that waits for its date to come.
 */
export const ago = (then: number, now: number): number => Math.abs(now - then);

/** While the wallet says nothing about a deposit, how often Ethereum is asked whether it is already there. */
export const LOOK_MS = 30_000;

/** The wallet's answer, or `reason` when the time is over. The question may still be answered: `asked` goes on. */
export async function answered<T>(asked: Promise<T>, ms: number, reason: AddMoneyReason): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const over = new Promise<never>((_, no) => { timer = setTimeout(() => no(new AddMoneyError(reason)), ms); });
  try {
    return await Promise.race([asked, over]);
  } finally {
    clearTimeout(timer);
  }
}

/** An error and what caused it, at most ten deep: a library may tie them in a circle. */
function* causes(e: unknown): Generator<any> {
  let x = e as any;
  for (let i = 0; x && typeof x === 'object' && i < 10; i++, x = x.cause) yield x;
}

const LOST = new Set(['HttpRequestError', 'TimeoutError', 'WebSocketRequestError', 'SocketClosedError', 'LimitExceededRpcError', 'AbortError', 'NetworkError']);
const LOST_TEXT = /failed to fetch|fetch failed|load failed|networkerror|network connection was lost|network request failed|err_(internet|network)|econn(refused|reset)|etimedout|enotfound|socket hang up|too many requests|service unavailable|bad gateway|gateway timeout/i;

/** The question did not reach anybody, or no answer came back. Not a refusal: a contract or a wallet that says no is not this. */
export function lost(e: unknown): boolean {
  for (const x of causes(e)) if (LOST.has(x.name) || LOST_TEXT.test(String(x.shortMessage ?? x.message ?? ''))) return true;
  return false;
}

/** An answer that is not one (nothing, or something else than was asked for) breaks what reads it: the same as no answer. */
const broken = (e: unknown): boolean => e instanceof TypeError || e instanceof SyntaxError || e instanceof RangeError;
/** An error in our words: a lost connection as one, and the rest as it came. Only for steps before anything was sent. */
export const inWords = (e: unknown, reason: AddMoneyReason = 'network'): unknown => (!(e instanceof AddMoneyError) && (lost(e) || broken(e)) ? new AddMoneyError(reason, e) : e);
/** An answer of Ethereum, or 'network': its library explains a failure in words that are not for the person, and with addresses. */
export const fromEthereum = <T>(asked: Promise<T>): Promise<T> => asked.catch((e: unknown) => { throw e instanceof AddMoneyError ? e : new AddMoneyError('network', e); });

/**
 * The wallet did not take the request, so nothing was sent: it is on another network, it is locked or on another account,
 * or another question is open in it. Null when that is not certain. -32002 alone is not: Ethereum servers use the same
 * number for "no answer in time", and then the transaction may have left.
 */
export function refusedBefore(e: unknown): 'chain' | 'wallet' | null {
  for (const x of causes(e)) {
    if (x.name === 'ChainMismatchError') return 'chain';
    if (x.code === 4100 || x.name === 'UnauthorizedProviderError' || x.name === 'AccountNotFoundError') return 'wallet';
    if (x.code === -32002 && /pending/i.test(`${x.message ?? ''} ${x.details ?? ''}`)) return 'wallet';
  }
  return null;
}

/** Three minutes went by and Ethereum has not put it in a block. It still may. */
export const stillPending = (e: unknown): boolean => [...causes(e)].some((x) => x.name === 'WaitForTransactionReceiptTimeoutError');
/** This account's Fee Juice does not cover it, in the words of the private wallet (client.ts) or of the network. */
export const shortOfJuice = (e: unknown): boolean => [...causes(e)].some((x) => /not enough fee juice|insufficient fee payer balance/i.test(String(x.message ?? '')));

/** Ethereum was asked, and does not know this transaction. An error of the connection is not that. */
export function unknownTransaction(e: unknown): boolean {
  for (const x of causes(e)) if (x.name === 'TransactionReceiptNotFoundError' || x.name === 'TransactionNotFoundError') return true;
  return false;
}

/**
 * Only one at a time in this browser, whatever the tab. Without the lock two tabs could each ask for a deposit, because one may
 * read the record before the other's writing has reached it. A browser with no locks keeps the check on the record (deposit.ts).
 */
export async function alone<T>(name: string, busy: AddMoneyReason, work: () => Promise<T>): Promise<T> {
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
  if (!locks?.request) return work();
  let began = false;
  try {
    return (await locks.request(`hl.addmoney.${name}`, { ifAvailable: true }, async (got) => {
      began = true;
      if (!got) throw new AddMoneyError(busy);
      return work();
    })) as T;
  } catch (e) {
    if (began) throw e;
    return work(); // the locks themselves do not work here (some browsers inside other apps): as with none
  }
}
