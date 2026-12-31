/**
 * lib/chat/list-first.ts: may the list of chats be painted before the messages have opened? (31 Dec 2026, VEL-02)
 *
 * The list is kept on this device, and the chat reads it as soon as it starts. It stood behind «Opening Ledger Chat» until the message client
 * was ready, and that can take seconds: with a client that takes six, the list came after 7.1 s and now after 1.3.
 *
 * It is painted to be seen, and nothing in it answers yet, nor scrolls: the screen behind was written for when there is a client, and a photo chosen a
 * second too soon was lost. A tap on a chat is remembered and opens it as soon as it can be; any other says that it is still connecting.
 *
 * The session has been confirmed by then (components/auth/TuringShieldGate.tsx). What is asked here is that the list is of this account, that
 * this device does not know the lock of the app to be on, and that nothing else needs the screen: an error with its buttons, a signature, a
 * new account. A lock turned on from another device is known here when the settings come, and then it covers the list, as it did the chat.
 */
export const LIST_ALONE_MS = 12_000;

export function mayShowTheListFirst(now: {
  /** Whose list has been read on this device, and who is here. */
  listOf: string | null;
  account: string | null | undefined;
  chats: number;
  onboarded: boolean;
  /** As the copy of the settings on this device says it: null when there is none, and then it is not known. */
  lockedHere: boolean | null;
  /** As the settings of the account say it, once they have come: null until then. */
  lockedThere: boolean | null;
  /** An error or a signature took the screen, or the messages take too long: until they open, the list does not come back. */
  gaveWay: boolean;
  failed: boolean;
  signing: boolean;
  /** Something opened a chat already, an alert for instance, or the settings: one would look empty, and the others would go when it gives way. */
  busy: boolean;
  /** Somebody rang while it opened: the screen of the call is not taken away from whoever answered. */
  inCall: boolean;
}): boolean {
  const mine = !!now.account && now.listOf?.toLowerCase() === now.account.toLowerCase();
  const unlocked = now.lockedThere === false || (now.lockedThere === null && now.lockedHere === false);
  return mine && now.chats > 0 && now.onboarded && unlocked && !now.gaveWay && (now.inCall || (!now.failed && !now.signing && !now.busy));
}

/**
 * Which chat is under the finger. What does not answer is not told of taps either, and its place is not enough: the bar of a phone floats over
 * the list. So it is made to answer for as long as the question lasts, with nothing pressed.
 */
export function chatUnder(still: HTMLElement | null, x: number, y: number): string | null {
  if (!still) return null;
  still.inert = false;
  try { return still.ownerDocument.elementFromPoint(x, y)?.closest('[data-chat-row]')?.getAttribute('data-peer') ?? null; } finally { still.inert = true; }
}
