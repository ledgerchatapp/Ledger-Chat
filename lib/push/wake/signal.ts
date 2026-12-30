/**
 * lib/push/wake/signal.ts: what two people say to each other so that a message rings with Ledger Chat closed (docs/protocol/WAKE_SPEC.md).
 *
 * Whoever wants to be told gives the chat a random token, in a hidden message inside the encryption. Whoever writes to that
 * chat shows the token to the relay, which wakes the device. Pure: no storage and no network.
 */
import { isControlContent } from '@/lib/xmtp/message-kind';

/** Every client hides and skips what starts with __SIGNAL_, also the versions from before this one. */
export const WAKE_SIGNAL = '__SIGNAL_WAKE_V1__';
const ID = /^[A-Za-z0-9_-]{22}$/;

/** `d` is the device, by a random number that only names it here; `g`, that the token is for a group and not for the two of them. */
export interface WakeOffer { d: string; t: string; g?: 1 }
export const isWakeSignal = (c: unknown): boolean => typeof c === 'string' && c.startsWith(WAKE_SIGNAL);
export const packOffer = (o: WakeOffer): string => WAKE_SIGNAL + JSON.stringify(o.g ? { d: o.d, t: o.t, g: 1 } : { d: o.d, t: o.t });
export function readOffer(c: unknown): WakeOffer | null {
  if (typeof c !== 'string' || !c.startsWith(WAKE_SIGNAL) || c.length > 160) return null;
  try {
    const o = JSON.parse(c.slice(WAKE_SIGNAL.length));
    if (!o || typeof o !== 'object' || !ID.test(o.d) || !ID.test(o.t) || (o.g !== undefined && o.g !== 1)) return null;
    return o.g ? { d: o.d, t: o.t, g: 1 } : { d: o.d, t: o.t };
  } catch { return null; }
}

/** What travels in a chat and is not something that somebody said (isSystemSignal in LedgerChatV2; the test compares both). */
const QUIET = /^__(?:CALL_|SIGNAL_|KEY_|HL_?|REACT__|READ__|DELIVERED__|TYPING__|VOTE__|EDIT__|REVOKE__|PIN__|UNPIN__|CLEAR__|POLL_CLOSE__)/;
/** What a message is for whoever receives it: a call, something to read, or nothing to be told about. */
export function wakeKind(content: unknown): 'message' | 'call' | null {
  if (typeof content !== 'string' || !content.trim()) return null;
  if (content.startsWith('__CALL_OFFER__')) return 'call';
  return QUIET.test(content) || isControlContent(content) ? null : 'message';
}

/**
 * The number that the relay and the push services see of a call, so that its end closes that one and no other. Made from the
 * id of the call, which goes inside the encryption: only its two sides can tell what it is of.
 */
export async function callNumber(callId: string): Promise<string> {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`ledger-call:${callId}`))).subarray(0, 8);
  return btoa(String.fromCharCode(...h)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** 16 random bytes: a token, or the number of a device. */
export function randomId(bytes = 16): string {
  return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(bytes)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
