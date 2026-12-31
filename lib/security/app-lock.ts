/**
 * lib/security/app-lock.ts — the app lock with the account's passkey (design 214, form A of
 * docs/plan/fichas/214-bloqueo-con-cara-o-huella.md, approved by the operator's delegation of
 * 27-12-2026, docs/plan/DECISIONES_2026-12-27.md).
 *
 * A curtain on this device, not a lock checked by the server: the browser asks the system for a user
 * verification (face, fingerprint or the device code; the page never knows which) and answers yes or
 * no. Nothing is read or unwrapped (no PRF), nothing new is stored on the server, and someone with the
 * browser's developer tools can lift it, as with Screen privacy. The settings screen says so.
 *
 * It does not import lib/aztec/wallet/passkey.ts or keys.ts. The relying party follows the same rule
 * as the account passkey (ledgerchat.org and its subdomains share one), read from lib/auth/site-domains.ts.
 *
 * Only for accounts opened with a passkey on this browser (lib/g8/passkeySession.ts). A linked computer
 * or an Ethereum sign-in (until 31-12-2026) has no passkey of the account here: no passkey lock there;
 * the PIN lock, when the build enables it, stays as it was.
 */
import { PRIMARY_DOMAIN, backupDomain, isBackupHost } from '@/lib/auth/site-domains';
import { isPasskeySession } from '@/lib/g8/passkeySession';

export type AppLockAfter = 'leave' | '1m' | '15m' | '1h';
export const APP_LOCK_AFTER: readonly AppLockAfter[] = ['leave', '1m', '15m', '1h'];
export const APP_LOCK_AFTER_MS: Record<AppLockAfter, number> = { leave: 0, '1m': 60_000, '15m': 15 * 60_000, '1h': 60 * 60_000 };
export const APP_LOCK_AFTER_LABEL: Record<AppLockAfter, string> = { leave: 'When you leave the app', '1m': 'After 1 minute', '15m': 'After 15 minutes', '1h': 'After 1 hour' };

export function isAppLockAfter(v: unknown): v is AppLockAfter {
  return typeof v === 'string' && (APP_LOCK_AFTER as readonly string[]).includes(v);
}

/** Anything unknown is the safest choice: lock as soon as the app is left. */
export function appLockAfter(v: unknown): AppLockAfter {
  return isAppLockAfter(v) ? v : 'leave';
}

/**
 * On coming back to the app: lock again? `hiddenAt` is when the page stopped being visible (null: it
 * was not hidden). A clock that went backwards locks: the time away cannot be known.
 */
export function shouldLockOnReturn(after: unknown, hiddenAt: number | null, now: number): boolean {
  if (hiddenAt === null || !Number.isFinite(hiddenAt)) return false;
  const away = now - hiddenAt;
  if (!Number.isFinite(away) || away < 0) return true;
  return away >= APP_LOCK_AFTER_MS[appLockAfter(after)];
}

/** The relying party of the account passkey on this host (the same rule as the account's). */
export function lockRpId(hostname: string): string {
  const h = String(hostname || '').toLowerCase();
  if (h === PRIMARY_DOMAIN || h.endsWith('.' + PRIMARY_DOMAIN)) return PRIMARY_DOMAIN;
  const backup = backupDomain();
  return backup && isBackupHost(h, backup) ? backup : h;
}

type Win = { PublicKeyCredential?: unknown; navigator?: { credentials?: { get?: unknown } } } | undefined;
const win = (): Win => (typeof window === 'undefined' ? undefined : (window as unknown as Win));

/** Whether this browser can do the passkey lock for this account. */
export function passkeyLockAvailable(address: string | null | undefined, w: Win = win(), passkey: (a: string | null | undefined) => boolean = isPasskeySession): boolean {
  if (!w || typeof w.PublicKeyCredential === 'undefined' || typeof w.navigator?.credentials?.get !== 'function') return false;
  return passkey(address);
}

/** Whether the lock is on for this account here: the switch, and a passkey account on this browser. */
export function passkeyLockOn(setting: unknown, available: boolean): boolean {
  return setting === true && available;
}

export type UnlockResult = 'ok' | 'cancelled' | 'unavailable' | 'error';

interface CredentialsLike { get: (o: CredentialRequestOptions) => Promise<Credential | null> }

/**
 * Asks the system to confirm it is the person (user verification required). No PRF, no credential
 * list: any passkey of this site on this device answers, as when signing in. With `only`, one of those
 * and no other (lib/same-person/its-me.ts).
 */
export async function confirmWithPasskey(
  credentials: CredentialsLike | undefined = typeof navigator !== 'undefined' ? (navigator.credentials as unknown as CredentialsLike) : undefined,
  hostname: string = typeof location !== 'undefined' ? location.hostname : '',
  random: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n)),
  only?: ArrayBuffer[],
): Promise<UnlockResult> {
  if (!credentials || typeof credentials.get !== 'function') return 'unavailable';
  try {
    const cred = await credentials.get({
      publicKey: {
        // A cast both TypeScript 5.5 (the repo's) and 5.7+ (generic Uint8Array) accept.
        challenge: random(32) as BufferSource,
        rpId: lockRpId(hostname),
        ...(only ? { allowCredentials: only.map((id) => ({ type: 'public-key' as const, id })) } : {}),
        userVerification: 'required',
        timeout: 60_000,
      },
    });
    return cred ? 'ok' : 'cancelled';
  } catch (e) {
    const name = (e as { name?: string } | null)?.name;
    if (name === 'NotAllowedError' || name === 'AbortError') return 'cancelled';
    if (name === 'NotSupportedError' || name === 'SecurityError') return 'unavailable';
    return 'error';
  }
}
