/**
 * lib/aztec/add-money/shield-api.ts: Shield's permission for one deposit.
 *
 * Shield's portal takes a deposit only with a signed authorization for this wallet, this portal, an amount and a
 * deadline, usable once (read from the portal's own bytecode: test/unit/aztec/add-money/portal-evm.test.ts).
 * The person signs in to Shield with their Ethereum wallet (EIP-4361, no transaction) and Shield decides.
 *
 * What Shield learns: the Ethereum address, this Aztec address, the portal and the amount. All four are public on
 * Ethereum anyway once the deposit is made. The questions go through our server (relay.ts), which keeps nothing: no
 * claim secret is in them, and no cookie or address of the person goes on to Shield.
 *
 * What is not trusted here: anything Shield answers. A nonce goes into a text the person signs, so only letters
 * and digits pass; an authorization must have the exact shape, cover the amount and still have time; its words are
 * never shown. The portal checks the signature itself, in the simulation before the deposit.
 */
import { AddMoneyError, type AddMoneyReason } from './errors';
import { SIGN_MS, answered, declined, lost, refusedBefore } from './patience';
import { MAX_ANSWER_CHARS, RELAY_PATH, isToken, type ShieldOp, type ShieldPayload, type ShieldReply } from './relay';

export interface Authorization {
  maxAmount: bigint;
  nonce: bigint;
  deadline: bigint;
  signature: `0x${string}`;
}
/** The two the portal takes; exactly one is filled in. */
export interface DepositPermission {
  cleanHands: Authorization;
  passport: Authorization;
}

const EMPTY: Authorization = { maxAmount: 0n, nonce: 0n, deadline: 0n, signature: '0x' };
const UINT256 = (1n << 256n) - 1n;
/** Seconds an authorization must still have when the deposit is sent. */
export const MIN_SECONDS_LEFT = 180n;
const TIMEOUT_MS = 30_000;
/** How far this device's clock may be from the right time before its word is not taken. */
const CLOCK_MS = 120_000;
/** An Ethereum server this far behind does not know what there is now, nor whether a permission still has time. */
const BEHIND_MS = 10 * 60_000;
const SIGN_IN_STATEMENT = 'Sign in to Aztec Bridge to manage your cross-chain operations.';

/** Why Shield says no (its 403 answers), in our words. */
const REFUSALS: Record<string, AddMoneyReason> = {
  daily_limit: 'daily',
  monthly_limit: 'monthly',
  pending_hold: 'hold',
  needs_passport: 'passport',
  needs_clean_hands: 'identity',
  sanctions_match: 'refused',
};

export class ShieldAnswer extends Error {
  constructor(readonly status: number, readonly reason: string | null) {
    super(`Shield answered ${status}${reason ? ` (${reason})` : ''}`);
    this.name = 'ShieldAnswer';
  }
}

export interface ShieldSigner {
  l1Address: `0x${string}`;
  l2Address: string;
  /** Where the person is: the origin of this page. The wallet compares it with the text it shows. */
  origin: string;
  chainId: number;
  signMessage: (message: string) => Promise<string>;
}

/** Asks one question. The page asks through our server; the tests, the same questions without it. */
export type ShieldAsk = (op: ShieldOp, p: ShieldPayload) => Promise<ShieldReply>;

/** Through our own server, with the session of Ledger Chat and nothing else. */
export const askThroughServer: ShieldAsk = async (op, p) => {
  const res = await fetch(RELAY_PATH, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op, ...p }),
    credentials: 'same-origin', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (res.status === 451) throw new AddMoneyError('place');
  if (res.status === 404) throw new AddMoneyError('paused'); // it was switched off with this page open
  if (res.status === 401 || res.status === 403) throw new AddMoneyError((await res.json().catch(() => null))?.code === 'PERSONHOOD_REQUIRED' ? 'document' : 'session');
  if (!res.ok) throw new Error(`the server answered ${res.status}`);
  const r = await res.json();
  if (!Number.isInteger(r?.status) || typeof r.text !== 'string') throw new AddMoneyError('answer');
  const at = Date.parse(res.headers.get('date') ?? '');
  return { status: r.status, text: r.text, ...(at > 0 ? { at } : {}) };
};

export class ShieldApi {
  private token: { value: string; for: string } | null = null;

  constructor(private readonly askOne: ShieldAsk = askThroughServer, private readonly now: () => number = Date.now) {}

  /** How far ahead of this device our server's clock is, or null while it has not said. */
  private ahead: number | null = null;
  private serverNow(): number | null {
    return this.ahead === null ? null : this.now() + this.ahead;
  }

  /** Forgets the sign-in. It is only ever in memory. */
  signOut(): void {
    this.token = null;
  }

  /** Permission to deposit `amount` into the pinned portal (relay.ts writes which). `chainSeconds` is Ethereum's clock, not this device's. */
  async permission(who: ShieldSigner, amount: bigint, chainSeconds: () => Promise<bigint>): Promise<DepositPermission> {
    const time = async () => {
      const seconds = await chainSeconds();
      const server = this.serverNow();
      if (server !== null && server - Number(seconds) * 1000 > BEHIND_MS) throw new AddMoneyError('network');
      return seconds;
    };
    const fresh = await this.signIn(who, time);
    try {
      return await this.ask(amount, time);
    } catch (e) {
      // A sign-in kept from an earlier deposit may have expired: once, and only once, sign in again.
      if (!(e instanceof ShieldAnswer) || e.status !== 401 || fresh) throw this.inWords(e);
      this.signOut();
      await this.signIn(who, time);
      try {
        return await this.ask(amount, time);
      } catch (again) {
        throw this.inWords(again);
      }
    }
  }

  private inWords(e: unknown): AddMoneyError {
    if (e instanceof AddMoneyError) return e;
    if (e instanceof ShieldAnswer) {
      if (e.status === 401) { this.signOut(); return new AddMoneyError('signin', e); }
      if (e.status === 403 && e.reason && Object.hasOwn(REFUSALS, e.reason)) return new AddMoneyError(REFUSALS[e.reason], e);
    }
    return new AddMoneyError(lost(e) ? 'network' : 'service', e);
  }

  /** The identity route first, as Shield's own SDK does; if it has nothing for this wallet, the score route. */
  private async ask(amount: bigint, chainSeconds: () => Promise<bigint>): Promise<DepositPermission> {
    const body = { amount: amount.toString(), token: this.token?.value };
    let first: unknown;
    try {
      first = await this.json('poch', body);
    } catch (e) {
      const known = e instanceof ShieldAnswer && (e.status === 401 || (e.status === 403 && !!e.reason && Object.hasOwn(REFUSALS, e.reason)));
      if (known) throw e;
    }
    if (first !== undefined) return { cleanHands: parseAuthorization(first, amount, await chainSeconds()), passport: EMPTY };
    const second = await this.json('passport', body);
    return { cleanHands: EMPTY, passport: parseAuthorization(second, amount, await chainSeconds()) };
  }

  /** True when the person had to sign now; false when an earlier sign-in of the same two addresses is kept. */
  private async signIn(who: ShieldSigner, chainSeconds: () => Promise<bigint>): Promise<boolean> {
    const key = `${who.l1Address}:${who.l2Address}:${who.chainId}`.toLowerCase();
    if (this.token?.for === key) return false;
    this.token = null;
    let nonce: string;
    try {
      nonce = (await this.request('nonce', {})).trim();
    } catch (e) {
      throw this.inWords(e);
    }
    if (!isSafeNonce(nonce)) throw new AddMoneyError('answer');
    // The text lasts five minutes. With this device's clock wrong Shield would never take it: then our server says what time it is,
    // and Ethereum if our server did not.
    const chain = Number(await chainSeconds()) * 1000;
    const right = this.serverNow() ?? chain;
    const message = await signInMessage(who, nonce, new Date(Math.abs(this.now() - right) > CLOCK_MS ? right : this.now()));
    let signature: string;
    try {
      signature = await answered(who.signMessage(message), SIGN_MS, 'silent');
    } catch (e) {
      throw e instanceof AddMoneyError ? e : new AddMoneyError(declined(e) ? 'rejected' : refusedBefore(e) ?? 'signin', e);
    }
    let answer: any;
    try {
      answer = await this.json('authenticate', { message, signature });
    } catch (e) {
      throw e instanceof ShieldAnswer && e.status >= 400 && e.status < 500 ? new AddMoneyError('signin', e) : this.inWords(e);
    }
    const token = answer?.token;
    if (!isToken(token)) throw new AddMoneyError('answer');
    // A session for other addresses would ask permission for someone else's deposit.
    const user = answer?.user;
    for (const [got, mine] of [[user?.l1Address, who.l1Address], [user?.l2Address, who.l2Address]]) {
      if (got !== undefined && got !== null && String(got).toLowerCase() !== mine.toLowerCase()) throw new AddMoneyError('answer');
    }
    this.token = { value: token, for: key };
    return true;
  }

  private async json(op: ShieldOp, p: ShieldPayload): Promise<unknown> {
    const text = await this.request(op, p);
    try {
      return JSON.parse(text);
    } catch (e) {
      throw new AddMoneyError('answer', e);
    }
  }

  private async request(op: ShieldOp, p: ShieldPayload): Promise<string> {
    const { status, text, at } = await this.askOne(op, p);
    if (at !== undefined) this.ahead = at - this.now();
    if (text.length > MAX_ANSWER_CHARS) throw new AddMoneyError('answer');
    if (status >= 200 && status < 300) return text;
    let reason: unknown;
    try { reason = JSON.parse(text)?.reason; } catch { /* not JSON: the status says enough */ }
    throw new ShieldAnswer(status, typeof reason === 'string' ? reason.slice(0, 64) : null);
  }
}

/** Letters and digits only (EIP-4361): a line break here would let a server write lines into what the person signs. */
export const isSafeNonce = (v: string): boolean => /^[A-Za-z0-9]{8,128}$/.test(v);

/** The text the person signs, as Shield's SDK writes it: this page's own domain, five minutes, and the Aztec address it is for. */
export async function signInMessage(who: ShieldSigner, nonce: string, issuedAt: Date): Promise<string> {
  const [{ createSiweMessage }, { getAddress }] = await Promise.all([import(/* webpackExports: ["createSiweMessage"] */ 'viem/siwe'), import(/* webpackExports: ["getAddress"] */ 'viem')]);
  const origin = new URL(who.origin);
  return createSiweMessage({
    domain: origin.host,
    address: getAddress(who.l1Address),
    statement: SIGN_IN_STATEMENT,
    uri: origin.origin,
    version: '1',
    chainId: who.chainId,
    nonce,
    issuedAt,
    expirationTime: new Date(issuedAt.getTime() + 5 * 60_000),
    resources: [`${origin.origin}/aztec/address/${who.l2Address.toLowerCase()}`],
  });
}

const uint = (v: unknown): bigint | null => {
  if (typeof v === 'number' ? !Number.isSafeInteger(v) || v < 0 : typeof v !== 'string' || !/^(\d{1,78}|0x[0-9a-fA-F]{1,64})$/.test(v)) return null;
  const n = BigInt(v as string | number);
  return n <= UINT256 ? n : null;
};

/** Shield's answer as the portal's struct, or 'answer': wrong shape, too little, or about to expire. */
export function parseAuthorization(v: unknown, amount: bigint, chainSeconds: bigint): Authorization {
  const a = v as Record<string, unknown> | null;
  const maxAmount = uint(a?.maxAmount);
  const nonce = uint(a?.nonce);
  const deadline = uint(a?.deadline);
  const signature = a?.l1Signature;
  if (maxAmount === null || nonce === null || deadline === null || typeof signature !== 'string' || !/^0x[0-9a-fA-F]{130}$/.test(signature)) throw new AddMoneyError('answer');
  if (maxAmount < amount || !hasTime(deadline, chainSeconds)) throw new AddMoneyError('answer');
  return { maxAmount, nonce, deadline, signature: signature as `0x${string}` };
}

export const hasTime = (deadline: bigint, chainSeconds: bigint): boolean => deadline >= chainSeconds + MIN_SECONDS_LEFT;
export const deadlineOf = (p: DepositPermission): bigint => (p.passport.signature === '0x' ? p.cleanHands.deadline : p.passport.deadline);
