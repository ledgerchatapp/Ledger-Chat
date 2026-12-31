/**
 * lib/auth/pin-client.ts: the PIN of the account, seen from the browser. The server is the one that knows it
 * (/api/auth/enclave-pin): here it is asked whether there is one, given a new one, and asked to take a forgotten one away.
 */
import { createSiweMessage } from 'viem/siwe';
import { isPasskeySession } from '@/lib/g8/passkeySession';
import { signInTime } from './signInTime';
import { PIN_REMOVAL_STATEMENT } from './pin-removal';

const PIN = '/api/auth/enclave-pin';
const LIMIT_MS = 15_000;
const ask = (url: string, init?: RequestInit) => fetch(url, { credentials: 'include', cache: 'no-store', signal: AbortSignal.timeout(LIMIT_MS), ...init });
const send = (method: string, body: unknown) => ask(PIN, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

/** 'unknown': nobody answered, or the server could not look. It is never read as «there is none». */
export type PinState = 'set' | 'none' | 'nosession' | 'unknown';
export async function pinState(): Promise<PinState> {
  try {
    const res = await ask(PIN);
    if (res.status === 401) return 'nosession';
    const data = res.ok ? ((await res.json()) as { hasPin?: unknown }) : null;
    return data?.hasPin === true ? 'set' : data?.hasPin === false ? 'none' : 'unknown';
  } catch { return 'unknown'; }
}

export type PinSaved = 'ok' | 'exists' | 'nosession' | 'failed';
/** The first PIN of the account. 'exists': another device gave it one meanwhile. */
export async function createPin(pin: string): Promise<PinSaved> {
  try {
    const res = await send('PUT', { newPin: pin });
    if (res.ok) return 'ok';
    return res.status === 401 ? 'nosession' : res.status === 403 ? 'exists' : 'failed';
  } catch { return 'failed'; }
}

/** What the server has to sign over, asked for before the person taps: a phone lets the passkey be asked for only right after a tap. */
export interface RemovalAsk { nonce: string; issuedAt: string }
export async function askRemoval(): Promise<RemovalAsk | null> {
  try {
    const res = await ask('/api/siwe/nonce');
    const nonce = res.ok ? (await res.text()).trim() : '';
    return /^[A-Za-z0-9]{8,64}$/.test(nonce) ? { nonce, issuedAt: signInTime(res.headers) } : null;
  } catch { return null; }
}
export type PinRemoved = 'ok' | 'cancelled' | 'failed';
/** Takes the PIN away with the key of the account. `sign` asks the person (lib/g8/passkeyAccount.ts). */
export async function removePin(address: string, a: RemovalAsk, sign: (message: string) => Promise<string>): Promise<PinRemoved> {
  let proof: { message: string; signature: string };
  try {
    const { getAddress } = await import('viem');
    const message = createSiweMessage({ domain: window.location.host, address: getAddress(address), statement: PIN_REMOVAL_STATEMENT, uri: window.location.origin, version: '1', chainId: 1, nonce: a.nonce, issuedAt: new Date(a.issuedAt) });
    proof = { message, signature: await sign(message) };
  } catch (e) {
    const name = (e as { name?: string } | null)?.name;
    return name === 'NotAllowedError' || name === 'AbortError' ? 'cancelled' : 'failed';
  }
  try { return (await send('DELETE', { proof })).ok ? 'ok' : 'failed'; } catch { return 'failed'; }
}

/** How this device takes a forgotten PIN away: with the passkey of the account, or null when it is not here (a linked computer, a wallet). */
export function pinRecovery(address: string | null | undefined): ((ask: RemovalAsk) => Promise<PinRemoved>) | null {
  if (!address || !isPasskeySession(address)) return null;
  return async (a) => {
    const { signWithPasskey } = await import('@/lib/g8/passkeyAccount');
    return removePin(address, a, (message) => signWithPasskey(address, message));
  };
}
