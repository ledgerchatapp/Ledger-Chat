/**
 * lib/payments/ethereum-end.ts: how an Ethereum transaction that already left ended (26 Dec 2026).
 *
 * viem stops waiting after three minutes, or when the network answers with an error, and throws. The screens took that for a payment that
 * had not been made and left the button ready to send it again: with a low fee or in a tunnel, whoever pressed it paid twice. The network
 * decides, and until it does the answer is "unknown", never "it failed". A transaction that the person replaced in their own wallet by
 * another one (its "Cancel" button) did not pay either, although the receipt that viem gives, the one of the other, says success.
 */
export type EthereumEnd =
  | { end: 'in' | 'reverted'; receipt: Receipt }
  | { end: 'cancelled' | 'unknown' };
interface Receipt { status: string; transactionHash: string; logs: any[] }
interface Waits { waitForTransactionReceipt(args: any): Promise<any> }

/** Said when it was handed to Ethereum and nobody knows yet. */
export const ETHEREUM_UNCONFIRMED_MESSAGE = 'Sent, and Ethereum has not confirmed it yet. Do not send it again: look at it in your wallet.';
export const CANCELLED_IN_WALLET_MESSAGE = 'You cancelled in your wallet. Nothing was sent.';

/** An object, so that a test does not have to wait for it. */
export const ETHEREUM_PACE = { forMs: 600_000, pauseMs: 3_000 };

export async function ethereumEnd(client: Waits, hash: `0x${string}`): Promise<EthereumEnd> {
  const until = Date.now() + ETHEREUM_PACE.forMs;
  for (;;) {
    // A phone that slept comes back after the time is over: it is asked once more before giving up.
    const last = Date.now() >= until;
    let other = false;
    try {
      const receipt = await client.waitForTransactionReceipt({ hash, timeout: Math.max(5_000, until - Date.now()), onReplaced: (r: { reason: string }) => { other = r.reason !== 'repriced'; } });
      return other ? { end: 'cancelled' } : { end: receipt.status === 'success' ? 'in' : 'reverted', receipt };
    } catch {
      if (last) return { end: 'unknown' };
    }
    await new Promise<void>((ok) => setTimeout(ok, ETHEREUM_PACE.pauseMs));
  }
}

/** The receipt of a step that went in. Otherwise throws: `reverted` if Ethereum refused it, `unknown` if nobody knows yet. */
export async function ethereumReceipt(client: Waits, hash: `0x${string}`, words: { reverted: string; unknown: string }): Promise<Receipt> {
  const e = await ethereumEnd(client, hash);
  if (e.end === 'in') return e.receipt;
  throw new Error(e.end === 'cancelled' ? CANCELLED_IN_WALLET_MESSAGE : words[e.end]);
}

/** A deposit into Aztec: a second one is money too, and Fee Juice does not come back. */
export const DEPOSIT_UNCONFIRMED_MESSAGE = 'The deposit was sent, and Ethereum has not confirmed it yet. Do not make another one: reload this page in a few minutes to see it.';
export const APPROVAL_UNCONFIRMED_MESSAGE = 'The approval was sent, and Ethereum has not confirmed it yet. No money moved. Try again in a few minutes.';
