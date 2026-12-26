/**
 * lib/aztec/wallet/after-sending.ts: from the moment a transaction leaves this device, only the network says how it ended (26 Dec 2026).
 *
 * Before, a cut of a few seconds after a payment had left (a lift, the phone asleep, a change from Wi-Fi to mobile data) was read as a
 * failure: the library's wait ends at the first question that gets no answer. The payment was shown as "failed ... then try again", it was
 * never looked up again, and it had gone through: whoever did what the screen said paid twice.
 *
 *  - Its hash is written down before it leaves, so closing the page at any point does not lose it.
 *  - Each copy that leaves is one request that we know about (node-fetch.ts, `oneCopy`). No answer is not a "no": the same transaction is
 *    handed over again. It cannot be paid twice, because every copy spends the same notes.
 *  - A "no" is not believed on its own either: another copy may have got in. The receipt decides, and then the reason given is the one said.
 *  - The wait goes on through a cut, and at the end of its time the payment is "not confirmed yet", never "failed".
 */
import { oneCopy } from './node-fetch';

type Hash = { toString(): string };
type Node = { sendTx(tx: { getTxHash(): Hash }): Promise<unknown> };
type WaitOptions = { timeout?: number; interval?: number; waitForStatus?: string; ignoreDroppedReceiptsFor?: number };
export type WaitForTx = (node: any, hash: any, options?: WaitOptions) => Promise<any>;

/** An object, so that a test does not have to wait for it. */
export const PACE = {
  /** How long a transaction that got no answer is handed over again. */
  resendMs: 120_000,
  /** How many times, if somebody answers and it is not the node (a provider, a hotel's network). */
  resendAnswered: 3,
  pauseMs: 3_000,
  /** How often it is asked whether it is in. */
  askS: 2,
  /** The node asked may not be the one that took it: "dropped" is believed after this long. */
  droppedS: 30,
};
const pause = () => new Promise<void>((ok) => setTimeout(ok, PACE.pauseMs));
const offline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

export const NEVER_LEFT_MESSAGE = 'There is no connection, so the payment did not leave this device. Nothing was sent. Try again when you are back online.';
export const NEVER_ARRIVED_MESSAGE = 'The payment did not reach the Aztec network. Nothing was sent. Check your connection, then try again.';

/** The network itself says that it did not go in: dropped, reverted, or never taken. The words are for the person. */
export class NotIncludedError extends Error {}

/** The words of the library's waitForTx when the network says how it ended (pinned in cut-after-sending.test.ts). */
export function networkSaidNo(err: unknown): boolean {
  return err instanceof NotIncludedError || /^Transaction 0x[0-9a-fA-F]+ (was dropped|reverted)/.test(String((err as Error | null)?.message ?? ''));
}
/** Nobody has said yet how it ended (also inside the error of an agreement that was being funded). */
export const stillUnknown = (err: unknown): boolean => /Timeout waiting for 0x[0-9a-f]{64}/i.test(String((err as Error | null)?.message ?? ''));

type Cause = { code?: unknown; data?: unknown; message?: unknown };
const causeOf = (err: unknown): Cause | undefined => { const c = (err as { cause?: unknown } | null)?.cause; return c && typeof c === 'object' ? (c as Cause) : undefined; };
/** Thrown here, before any request was made (too large, or it could not be written down as JSON). The client marks all the others. */
const thrownHere = (err: unknown): boolean => causeOf(err) === undefined;
/** The request got no answer at all: it may or may not have arrived. */
const noAnswer = (err: unknown): boolean => {
  const d = causeOf(err)?.data;
  return d instanceof Error && !/^Error \d{3} from server |^Failed to parse body as JSON|^(Unauthorized|Forbidden|Bad Request|Not Found|Payload Too Large)?$/.test(d.message);
};
/** The browser could not make the request. */
const neverAsked = (err: unknown): boolean => { const d = causeOf(err)?.data; return d instanceof Error && d.message.startsWith('Error fetching from host '); };
/** It refused the transaction itself, and not the request: one more copy would get the same answer. */
const refused = (err: unknown): boolean => causeOf(err)?.code === -32701 || /\bInvalid tx\b|nullifier/i.test(String(causeOf(err)?.message ?? ''));
/** The words of the node, or null when what came back was not from the node (-32702 is its own error for a call that failed). */
const reasonOf = (err: unknown): string | null => (refused(err) || causeOf(err)?.code === -32702 ? String(causeOf(err)?.message ?? '') || null : null);

export interface Followed<N> {
  /** The node as the wallet hands transactions to it. */
  node: N;
  /** Waits until the network says how it ended. Throws its "no", or a timeout; never a cut. */
  wait(hash: Hash, options?: WaitOptions): Promise<any>;
}

/** `leaving` hears each hash before the transaction leaves. */
export function follow<N extends object>(real: N, waitForTx: WaitForTx, leaving: (hash: string) => void): Followed<N> {
  /** Handed over without a clear answer, and the last thing that was heard about it. */
  const doubts = new Map<string, unknown>();

  const sendTx: Node['sendTx'] = async (tx) => {
    const hash = tx.getTxHash().toString(), end = Date.now() + PACE.resendMs;
    oneCopy.add(tx);
    try { leaving(hash); } catch { /* storage unavailable: it is still sent, as before */ }
    for (let mayHaveLeft = false, answers = 0; ; ) {
      const dark = offline();
      try {
        await (real as unknown as Node).sendTx(tx);
        doubts.delete(hash);
        return undefined;
      } catch (err) {
        if (thrownHere(err)) throw err;
        // Two witnesses that there is no network, the browser and the request: that copy did not leave.
        if (!(dark && offline() && neverAsked(err))) { mayHaveLeft = true; doubts.set(hash, err); }
        // A "no" is not believed on its own, however clear: between here and the node there are providers and our own relay, and each may
        // have handed over a copy before the one that was refused. The receipt says whether one got in (`wait`).
        if (refused(err) || (!noAnswer(err) && ++answers >= PACE.resendAnswered)) return undefined;
        if (Date.now() >= end) { if (!mayHaveLeft) throw new Error(NEVER_LEFT_MESSAGE); return undefined; }
      }
      await pause();
    }
  };

  const wait: Followed<N>['wait'] = async (txHash, options = {}) => {
    const hash = txHash.toString(), end = Date.now() + (options.timeout ?? 600) * 1000;
    for (;;) {
      // A phone that slept comes back after the time is over: it is asked once more before giving up.
      const last = Date.now() >= end;
      try {
        const receipt = await waitForTx(real, txHash, { interval: PACE.askS, ignoreDroppedReceiptsFor: PACE.droppedS, ...options, timeout: Math.max(1, Math.ceil((end - Date.now()) / 1000)) });
        doubts.delete(hash);
        return receipt;
      } catch (err) {
        if (networkSaidNo(err)) {
          const why = doubts.get(hash);
          if (why === undefined || /reverted/.test((err as Error).message)) throw err;
          throw new NotIncludedError(reasonOf(why) ?? NEVER_ARRIVED_MESSAGE);
        }
        if (last) throw new Error(`Timeout waiting for ${hash}`);
      }
      await pause();
    }
  };

  return { node: new Proxy(real, { get: (target, key) => (key === 'sendTx' ? sendTx : Reflect.get(target, key)) }), wait };
}

/** The library waits by itself for agreements and for new contracts: those waits go on through a cut too. */
export function waitThroughCuts<W extends { sendTx(payload: any, options: any): Promise<any> }>(wallet: W, noWait: unknown, wait: Followed<object>['wait']): W {
  const send = wallet.sendTx.bind(wallet);
  wallet.sendTx = async (payload: any, options: any) => {
    if (options?.wait === noWait) return send(payload, options);
    const { txHash, ...rest } = await send(payload, { ...options, wait: noWait });
    // "proposed" is what the library's embedded wallet waits for.
    return { receipt: await wait(txHash, { waitForStatus: 'proposed', ...(typeof options?.wait === 'object' ? options.wait : {}) }), ...rest };
  };
  return wallet;
}
