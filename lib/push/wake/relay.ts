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

export interface DeviceList { v: 2; secret: string; endpoint: string; p256dh: string; auth: string; wakers: [string, 0 | 1 | 2][] }
/** The whole list of this device. `leaving`: the page is going to the background, and it goes out all the same. */
export async function putDevice(relay: string, d: DeviceList, leaving = false): Promise<boolean> {
  const res = await ask(`${relay}/v0/push/device`, 'PUT', d, leaving && JSON.stringify(d).length < 60_000);
  return res.ok;
}
export async function forgetDevice(relay: string, secret: string): Promise<void> { await ask(`${relay}/v0/push/device`, 'DELETE', { secret }, true); }
export type WakeKind = 'message' | 'call' | 'group' | 'over' | 'taken';
/**
 * Asks for the wake-up, and says which tokens are no longer of anybody. It goes out even if the page is left at once.
 * Null: the relay did not take it (no network, a restart, too many at once), and it can be asked again.
 */
export async function askWake(relay: string, tokens: string[], kind: WakeKind, call?: string): Promise<string[] | null> {
  let res: Response;
  try { res = await ask(`${relay}/v0/push/wake`, 'POST', { tokens, kind, ...(call ? { call } : {}) }, true); } catch { return null; }
  if (res.status === 429 || res.status >= 500) return null;
  if (!res.ok) return [];
  const gone = ((await res.json()) as { gone?: unknown }).gone;
  return Array.isArray(gone) ? gone.filter((t): t is string => typeof t === 'string') : [];
}

/** Asks the relay for an alert on this very device, in a moment. Says in how many seconds, or why not. */
export async function askTest(relay: string, secret: string, wait: number): Promise<{ wait: number } | 'unknown' | 'later' | 'none'> {
  try {
    const res = await ask(`${relay}/v0/push/test`, 'POST', { secret, wait });
    if (res.status === 202) return { wait: Number(((await res.json()) as { wait?: unknown }).wait) || 0 };
    return res.status === 404 ? 'unknown' : res.status === 429 ? 'later' : 'none';
  } catch { return 'none'; }
}
/** What Google or Apple answered to it: 201 is «taken», not «seen». Null while nobody has. */
export async function testAnswer(relay: string, secret: string): Promise<number | null> {
  try {
    const a = ((await (await ask(`${relay}/v0/push/test`, 'POST', { secret, look: true })).json()) as { answer?: unknown }).answer;
    return typeof a === 'number' ? a : null;
  } catch { return null; }
}

/** What the relay keeps of a token instead of the token (wakerId in relay/src/push.mjs). */
export async function wakerId(token: string): Promise<string> {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))).subarray(0, 16);
  return btoa(String.fromCharCode(...h)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
