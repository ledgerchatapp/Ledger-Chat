/**
 * lib/aztec/add-money/relay.ts: the four questions to Shield's service, asked by our server for the person.
 *
 * Why a server: Shield's service sends no permission for other sites to read its answers (read on ledgerchat.org on
 * 30 December 2026: every call fails in the browser). Its SDK runs in Node.js too and documents a same-origin address
 * for the app that uses it (@human.tech/clean.sdk 0.3.0, README, `apiUrl`), which is this.
 *
 * What it is not: an open door. Four fixed operations to one pinned address; the portal and the direction are written
 * here, never by the caller; no header, cookie or address of the caller goes on; it says it is Ledger Chat. Nothing is
 * stored or logged: the sign-in and its token live in the person's page and pass through.
 */
import type { ShieldPins } from './pins';

export const SHIELD_OPS = ['nonce', 'authenticate', 'poch', 'passport'] as const;
export type ShieldOp = (typeof SHIELD_OPS)[number];
export interface ShieldPayload {
  message?: string;
  signature?: string;
  token?: string;
  amount?: string;
}
/** What Shield answered, as it came. Reading it is the page's work (shield-api.ts). */
export interface ShieldReply {
  status: number;
  text: string;
  /** What time it was on our server, for whoever asks through it. */
  at?: number;
}

export const RELAY_PATH = '/api/beta/add-money';
export const MAX_ANSWER_CHARS = 20_000;
const UPSTREAM_TIMEOUT_MS = 20_000;
/** 100 USDC, the most this route deposits (deposit.ts MAX_HELD). */
const MAX_AMOUNT = 100_000_000n;

export const isToken = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9._~+/=-]{8,8192}$/.test(v);

/** The one request each operation makes, or null when the caller's part is not exactly what it should be. */
export function shieldRequest(pins: Pick<ShieldPins, 'apiUrl' | 'l1Portal'>, op: unknown, p: ShieldPayload): { url: string; init: RequestInit } | null {
  const make = (path: string, body?: unknown, token?: string) => ({
    url: `${pins.apiUrl}${path}`,
    init: {
      method: body ? 'POST' : 'GET',
      ...(body ? { body: JSON.stringify(body) } : {}),
      headers: { accept: 'application/json, text/plain', 'X-Clean-Client': 'ledger-chat', ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      credentials: 'omit', cache: 'no-store', redirect: 'error',
    } satisfies RequestInit,
  });
  if (op === 'nonce') return make('/api/auth/nonce');
  if (op === 'authenticate') {
    if (typeof p.message !== 'string' || p.message.length > 2_000 || typeof p.signature !== 'string' || !/^0x[0-9a-fA-F]{2,8192}$/.test(p.signature)) return null;
    return make('/api/auth/authenticate', { message: p.message, signature: p.signature });
  }
  if (op !== 'poch' && op !== 'passport') return null;
  if (!isToken(p.token) || typeof p.amount !== 'string' || !/^[1-9]\d{0,8}$/.test(p.amount) || BigInt(p.amount) > MAX_AMOUNT) return null;
  return make(`/api/attestation/${op}`, { portalAddress: pins.l1Portal, direction: 'L1_TO_L2', amount: p.amount }, p.token);
}

/** The answer as text, and never more than `max` bytes of it: the rest is not read, whatever its header says or leaves out. */
async function readAtMost(res: Response, max: number): Promise<string> {
  const tooMuch = () => new Error('Shield answered too much');
  if (Number(res.headers.get('content-length') || 0) > max) {
    await res.body?.cancel().catch(() => {});
    throw tooMuch();
  }
  const reader = res.body?.getReader();
  if (!reader) return '';
  const text = new TextDecoder();
  let out = '';
  for (let size = 0; ;) {
    const { done, value } = await reader.read();
    if (done) return out + text.decode();
    size += value.byteLength;
    if (size > max) {
      await reader.cancel().catch(() => {});
      throw tooMuch();
    }
    out += text.decode(value, { stream: true });
  }
}

/** Asks Shield. Throws when there is no answer; null when the question was not allowed. */
export async function askShield(pins: Pick<ShieldPins, 'apiUrl' | 'l1Portal'>, op: unknown, p: ShieldPayload, fetchImpl: (url: string, init: RequestInit) => Promise<Response> = (u, i) => fetch(u, i)): Promise<ShieldReply | null> {
  const q = shieldRequest(pins, op, p);
  if (!q) return null;
  const res = await fetchImpl(q.url, { ...q.init, signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS) });
  return { status: res.status, text: await readAtMost(res, MAX_ANSWER_CHARS) };
}
