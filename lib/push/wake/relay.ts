/**
 * lib/push/wake/relay.ts: the Ledger Relay that wakes devices whose Ledger Chat is closed (relay/src/push.mjs, protocol ledger-relay/0).
 * It is asked, each time the app opens, whether it does: turning it on in the relay is all it takes, with no new version of the site.
 */
import { normaliseRelayUrl } from '@/lib/relay/relays';

/**
 * NEXT_PUBLIC_WAKE_RELAY, or else the server that already sets the calls up, which is a Ledger Relay. «off» is none.
 * One for everybody: a token says nothing of which relay it is for, so that nobody can send another person's app to a server of theirs.
 */
export function wakeRelay(env: Record<string, string | undefined> = { NEXT_PUBLIC_WAKE_RELAY: process.env.NEXT_PUBLIC_WAKE_RELAY, NEXT_PUBLIC_PEERJS_HOST: process.env.NEXT_PUBLIC_PEERJS_HOST }): string | null {
  const own = (env.NEXT_PUBLIC_WAKE_RELAY ?? '').trim();
  if (own) return own === 'off' ? null : normaliseRelayUrl(own);
  const calls = (env.NEXT_PUBLIC_PEERJS_HOST ?? '').trim();
  return calls ? normaliseRelayUrl(`https://${calls}`) : null;
}

const LIMIT_MS = 10_000;
/** No cookies and nothing of the account. The body goes as plain text: with another type the browser asks for permission first, and that is one more trip. */
const ask = (url: string, method: string, body?: unknown, keepalive = false): Promise<Response> => fetch(url, {
  method, credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', keepalive,
  ...(body === undefined ? {} : { body: JSON.stringify(body) }), ...(keepalive ? {} : { signal: AbortSignal.timeout(LIMIT_MS) }),
});

/** The key its pushes are signed with, or null when it wakes nobody. Throws when it does not answer: that is not a no. */
export async function relayKey(relay: string): Promise<string | null> {
  const res = await ask(`${relay}/v0/info`, 'GET');
  if (!res.ok) throw new Error(`relay ${res.status}`);
  const i = (await res.json()) as { capabilities?: { push?: boolean }; pushPublicKey?: unknown };
  return i.capabilities?.push === true && typeof i.pushPublicKey === 'string' && /^B[A-Za-z0-9_-]{86}$/.test(i.pushPublicKey) ? i.pushPublicKey : null;
}

export interface DeviceList { secret: string; endpoint: string; p256dh: string; auth: string; wakers: [string, 0 | 1][] }
/** The whole list of this device. `leaving`: the page is going to the background, and it goes out all the same. */
export async function putDevice(relay: string, d: DeviceList, leaving = false): Promise<boolean> {
  const res = await ask(`${relay}/v0/push/device`, 'PUT', d, leaving && JSON.stringify(d).length < 60_000);
  return res.ok;
}
export async function forgetDevice(relay: string, secret: string): Promise<void> { await ask(`${relay}/v0/push/device`, 'DELETE', { secret }, true); }
/** Asks for the wake-up, and says which tokens are no longer of anybody. It goes out even if the page is left at once. */
export async function askWake(relay: string, tokens: string[], kind: 'message' | 'call'): Promise<string[]> {
  const res = await ask(`${relay}/v0/push/wake`, 'POST', { tokens, kind }, true);
  if (!res.ok) return [];
  const gone = ((await res.json()) as { gone?: unknown }).gone;
  return Array.isArray(gone) ? gone.filter((t): t is string => typeof t === 'string') : [];
}

/** What the relay keeps of a token instead of the token (wakerId in relay/src/push.mjs). */
export async function wakerId(token: string): Promise<string> {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))).subarray(0, 16);
  return btoa(String.fromCharCode(...h)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
