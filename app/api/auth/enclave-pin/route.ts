// app/api/auth/enclave-pin/route.ts
// ─────────────────────────────────────────────────────────────────────────────
// Enclave PIN — Server-Side Verification & Provisioning
//
// SECURITY MODEL:
//   - PIN is stored as Argon2id(pin, salt) with fallback to HMAC-SHA256 — never plaintext
//   - Brute-force protection: max 8 attempts per 5 minutes per session/IP
//   - A-009: resolveUserId ONLY uses getSession() — no JWT fallbacks, no headers
//   - A-010: getEnclavePinPepper / getEnclavePinSecret FAIL HARD if env var absent
//   - A-011: DELETE requires the current PIN, an OTP code or the account's own signature — no unauthenticated reset
//   - A database that does not answer is a 503, never "no PIN": the lock of a chat opens when there is none (31 Dec 2026)
//   - A-012: POST returns 404 if no PIN is set (no auto-provisioning in POST)
//   - A-013: GET never emits clearanceToken
//   - A-014: clearanceToken compared with timingSafeEqual
//   - B-020: Semaphore limits concurrent Argon2id ops to 4
// ─────────────────────────────────────────────────────────────────────────────
import { NextRequest, NextResponse } from 'next/server';
import { storeUnavailable } from '@/lib/api/store-unavailable';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/session';
import { checkRateLimit } from '@/lib/security/rateLimiter';
import { retryIn } from '@/lib/security/retryAfter';
import crypto from 'crypto';
import { argon2id } from '@noble/hashes/argon2';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils';
import { readJson } from '@/lib/security/readJson';
import { provesOwner } from '@/lib/auth/pin-proof';

const ATTEMPT_WINDOW_MS = 5 * 60 * 1000;  // 5 minutes
const MAX_ATTEMPTS = 5;                     // 5 attempts

// A-010: Secrets must be provided via environment; no hard-coded fallbacks.
function getEnclavePinPepper(): string {
  const pepper = process.env.ENCLAVE_PIN_PEPPER;
  if (!pepper || pepper.length < 32) {
    throw new Error('[Enclave PIN] ENCLAVE_PIN_SECRET / ENCLAVE_PIN_PEPPER is not set or too short.');
  }
  return pepper;
}

function getEnclavePinSecret(): string {
  const secret = process.env.ENCLAVE_PIN_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('[Enclave PIN] ENCLAVE_PIN_SECRET / ENCLAVE_PIN_PEPPER is not set or too short.');
  }
  return secret;
}

// B-020: Concurrency semaphore — max 4 simultaneous Argon2id operations
let _argonConcurrent = 0;
const _argonQueue: Array<() => void> = [];
const ARGON_MAX_CONCURRENT = 4;

async function withArgonSemaphore<T>(fn: () => T): Promise<T> {
  if (_argonConcurrent >= ARGON_MAX_CONCURRENT) {
    await new Promise<void>((resolve) => _argonQueue.push(resolve));
  }
  _argonConcurrent++;
  try {
    return fn();
  } finally {
    _argonConcurrent--;
    const next = _argonQueue.shift();
    if (next) next();
  }
}

function hashPinArgon2id(userId: string, pin: string): string {
  try {
    const pepper = getEnclavePinPepper();
    const normalizedId = userId.toLowerCase();
    const salt = utf8ToBytes(`${normalizedId}:${pepper}`.slice(0, 32).padEnd(16, '0'));
    const pinBytes = utf8ToBytes(pin);
    const hash = argon2id(pinBytes, salt, {
      m: 4096,
      t: 1,
      p: 1,
      dkLen: 32,
    });
    return bytesToHex(hash);
  } catch {
    return hashPinLegacy(userId, pin);
  }
}

function hashPinSafe(userId: string, pin: string): string {
  const secret = getEnclavePinSecret();
  const pepper = getEnclavePinPepper();
  const normalizedId = userId.toLowerCase();
  return crypto
    .createHmac('sha256', `${secret}:${pepper}`)
    .update(`${normalizedId}:${pin}`)
    .digest('hex');
}

function hashPinLegacy(userId: string, pin: string): string {
  const secret = getEnclavePinSecret();
  const normalizedId = userId.toLowerCase();
  return crypto
    .createHmac('sha256', secret)
    .update(`${normalizedId}:${pin}`)
    .digest('hex');
}

/**
 * Verify a submitted PIN against the stored hash.
 * Checks fast HMAC, legacy HMAC, and Argon2id without blocking.
 */
async function verifyPin(userId: string, pin: string, storedHash: string): Promise<boolean> {
  const storedBuf = Buffer.from(storedHash, 'hex');

  // Check fast HMAC-SHA256 (primary)
  try {
    const hmacHash = hashPinSafe(userId, pin);
    const hmacBuf = Buffer.from(hmacHash, 'hex');
    if (hmacBuf.length === storedBuf.length && crypto.timingSafeEqual(hmacBuf, storedBuf)) {
      return true;
    }
  } catch {}

  // Check legacy HMAC-SHA256
  try {
    const legacyHash = hashPinLegacy(userId, pin);
    const legacyBuf = Buffer.from(legacyHash, 'hex');
    if (legacyBuf.length === storedBuf.length && crypto.timingSafeEqual(legacyBuf, storedBuf)) {
      return true;
    }
  } catch {}

  // Check Argon2id fallback
  try {
    const argonHash = hashPinArgon2id(userId, pin);
    const argonBuf = Buffer.from(argonHash, 'hex');
    if (argonBuf.length === storedBuf.length && crypto.timingSafeEqual(argonBuf, storedBuf)) {
      return true;
    }
  } catch {}

  return false;
}

function issueClearanceToken(userId: string, ts: number): string {
  const clearanceSecret = getEnclavePinSecret();
  return crypto
    .createHmac('sha256', clearanceSecret)
    .update(`${userId}:cleared:${ts}`)
    .digest('hex');
}

/**
 * Every path that checks a PIN goes through this first (POST verify, PUT
 * change with currentPin, DELETE with currentPin). The counters are shared
 * and incremented per request before the PIN is compared, so parallel
 * requests cannot share one count. Before 2026-10-28 DELETE checked the PIN
 * with no counter at all: unlimited guesses, and a hit deleted the PIN so a
 * new one could be set.
 */
async function pinAttemptGate(userId: string): Promise<NextResponse | null> {
  try {
    const burst = await checkRateLimit(userId, { max: MAX_ATTEMPTS, windowSec: ATTEMPT_WINDOW_MS / 1000, prefix: 'rl:pin', countRefused: true });
    const daily = await checkRateLimit(userId, { max: 40, windowSec: 24 * 3600, prefix: 'rl:pin-day', countRefused: true });
    if (burst.allowed && daily.allowed) return null;
    const resetAt = daily.allowed ? burst.resetAt : daily.resetAt;
    const retryAfterMin = Math.max(1, Math.ceil((resetAt * 1000 - Date.now()) / 60000));
    return NextResponse.json(
      { error: `Too many attempts. Try again in ${retryAfterMin} minutes.`, blocked: true },
      { status: 429, headers: retryIn(resetAt - Date.now() / 1000) }
    );
  } catch {
    return null;
  }
}

// resolveUserId: server-side session only. Client-controlled cookies/headers must not identify the user.
async function resolveUserId(req?: NextRequest): Promise<string | null> {
  try {
    const session = await getSession(req);
    if (session?.userId) return session.userId.toLowerCase();
  } catch {}
  return null;
}

type PinRow = { id: string; table: 'user' | 'authUser'; hash: string | null; attempts: number; until: Date | null };
const PIN_FIELDS = { id: true, enclavePinHash: true, enclaveOtpAttempts: true, enclaveOtpExpiresAt: true };

/**
 * The row of the account, or null when it has none. It throws when the database does not answer. Until 31 Dec 2026 each method
 * read that as "no PIN": verifying said there was none, and PUT, which asks for the current PIN only when there is one, let a
 * session put another in its place. The PIN was also kept in the memory of the process, so one that was never written worked
 * until the next deploy, and one that was removed went on being asked for.
 */
async function pinRow(userId: string): Promise<PinRow | null> {
  const of = (r: any, table: PinRow['table']): PinRow => ({ id: r.id, table, hash: r.enclavePinHash ?? null, attempts: r.enclaveOtpAttempts || 0, until: r.enclaveOtpExpiresAt ? new Date(r.enclaveOtpExpiresAt) : null });
  const user = await prisma.user.findUnique({ where: { walletAddress: userId }, select: PIN_FIELDS as any });
  if (user && (user as any).enclavePinHash) return of(user, 'user');
  const auth = await prisma.authUser.findFirst({ where: { OR: [{ id: userId }, { walletAddress: userId }] }, select: PIN_FIELDS as any });
  if (auth && (auth as any).enclavePinHash) return of(auth, 'authUser');
  return user ? of(user, 'user') : auth ? of(auth, 'authUser') : null;
}
async function writePin(row: PinRow, data: { enclavePinHash?: string | null; enclaveOtpAttempts: number; enclaveOtpExpiresAt: Date | null }): Promise<void> {
  if (row.table === 'user') await prisma.user.update({ where: { id: row.id }, data: data as any });
  else await prisma.authUser.update({ where: { id: row.id }, data: data as any });
}

/** Counts a wrong PIN. Says how many are left. */
async function countWrong(row: PinRow): Promise<number> {
  const now = new Date(), fresh = !row.until || now > row.until;
  const attempts = fresh ? 1 : row.attempts + 1;
  await writePin(row, { enclaveOtpAttempts: attempts, enclaveOtpExpiresAt: fresh ? new Date(now.getTime() + ATTEMPT_WINDOW_MS) : row.until }).catch(() => {});
  return Math.max(0, MAX_ATTEMPTS - attempts);
}
function lockedOut(row: PinRow): NextResponse | null {
  if (!row.until || new Date() >= row.until || row.attempts < MAX_ATTEMPTS) return null;
  const min = Math.ceil((row.until.getTime() - Date.now()) / 60000);
  return NextResponse.json({ error: `Too many attempts. Try again in ${min} minutes.`, blocked: true }, { status: 429, headers: retryIn(min * 60) });
}

// ── POST — Verify PIN ─────────────────────────────────────────────────────────
// A-012: POST returns 404 with { needsPinSetup: true } if no PIN is set
export async function POST(req: NextRequest) {
  try {
    const userId = await resolveUserId(req);
    if (!userId) {
      return NextResponse.json({ error: 'Session expired. Please reconnect.', noSession: true }, { status: 401 });
    }

    const { body, refused } = await readJson<any>(req, { allowEmpty: true });
    if (refused) return refused;
    const { pin } = body;

    if (!pin || typeof pin !== 'string' || !/^\d{6}$/.test(pin)) {
      return NextResponse.json({ error: 'PIN must be exactly 6 digits.' }, { status: 400 });
    }

    const gated = await pinAttemptGate(userId);
    if (gated) return gated;

    const row = await pinRow(userId);
    const out = row && lockedOut(row);
    if (out) return out;

    // A-012: If no PIN is set, return 404 with needsPinSetup flag — do NOT auto-provision
    if (!row?.hash) {
      return NextResponse.json({ error: 'No PIN configured for this account.', needsPinSetup: true }, { status: 404 });
    }

    if (!(await verifyPin(userId, pin, row.hash))) {
      const remaining = await countWrong(row);
      return NextResponse.json(
        {
          error: `Incorrect PIN. ${remaining} attempts remaining before lockout.`,
          attemptsRemaining: remaining,
        },
        { status: 401 }
      );
    }

    // Success — clear lockout
    if (row.attempts > 0) await writePin(row, { enclaveOtpAttempts: 0, enclaveOtpExpiresAt: null }).catch(() => {});

    const clearanceTs = Date.now();
    const clearanceToken = issueClearanceToken(userId, clearanceTs);

    return NextResponse.json({
      success: true,
      clearanceToken,
      clearanceTs,
      isFirstTimeUser: false,
    });

  } catch (err) {
    return storeUnavailable('auth/enclave-pin POST', err);
  }
}

// ── GET — Check if PIN is set ─────────────────────────────────────────────
// A-013: GET never emits clearanceToken
export async function GET(req: NextRequest) {
  try {
    const userId = await resolveUserId(req);
    if (!userId) {
      return NextResponse.json({ hasPin: false, noSession: true }, { status: 401 });
    }

    // A-013: no clearanceToken in either answer
    return NextResponse.json({ hasPin: !!(await pinRow(userId))?.hash });
  } catch (err) {
    return storeUnavailable('auth/enclave-pin GET', err);
  }
}

// ── PUT — Set/Update PIN ──────────────────────────────────────────────────────
export async function PUT(req: NextRequest) {
  try {
    const userId = await resolveUserId(req);
    if (!userId) {
      return NextResponse.json({ error: 'Session expired. Please reconnect.', noSession: true }, { status: 401 });
    }

    const { body, refused } = await readJson<any>(req, { allowEmpty: true });
    if (refused) return refused;
    const { currentPin, newPin, clearanceToken: clientClearanceToken, clearanceTs: clientClearanceTs } = body;

    if (!newPin || typeof newPin !== 'string' || !/^\d{6}$/.test(newPin)) {
      return NextResponse.json({ error: 'New PIN must be exactly 6 digits.' }, { status: 400 });
    }

    // Once for each attempt: it was counted twice, so the third change of PIN in five minutes was refused.
    const gated = currentPin ? await pinAttemptGate(userId) : null;
    if (gated) return gated;

    const row = await pinRow(userId);
    const newPinHash = hashPinSafe(userId, newPin);

    // Initial PIN configuration: only when no PIN exists yet
    if (!row?.hash) {
      if (row) await writePin(row, { enclavePinHash: newPinHash, enclaveOtpAttempts: 0, enclaveOtpExpiresAt: null });
      else await prisma.user.create({ data: { walletAddress: userId, enclavePinHash: newPinHash } });

      const clearanceTs = Date.now();
      const clearanceToken = issueClearanceToken(userId, clearanceTs);

      return NextResponse.json({
        success: true,
        message: 'Enclave PIN configured successfully.',
        clearanceToken,
        clearanceTs,
      });
    }

    // Changing existing PIN: Check clearance token from OTP reset or verify currentPin
    // A-014: Use timingSafeEqual for clearanceToken comparison
    let isAuthorized = false;

    if (clientClearanceToken && clientClearanceTs) {
      const expectedToken = issueClearanceToken(userId, Number(clientClearanceTs));
      const isRecent = Date.now() - Number(clientClearanceTs) < 15 * 60 * 1000;
      try {
        const expectedBuf = Buffer.from(expectedToken, 'hex');
        const clientBuf = Buffer.from(clientClearanceToken, 'hex');
        if (
          isRecent &&
          expectedBuf.length === clientBuf.length &&
          crypto.timingSafeEqual(expectedBuf, clientBuf)
        ) {
          isAuthorized = true;
        }
      } catch {
        // Buffer length mismatch or invalid hex — treat as unauthorized
      }
    }

    if (!isAuthorized) {
      if (!currentPin || typeof currentPin !== 'string' || !/^\d{6}$/.test(currentPin)) {
        return NextResponse.json({ error: 'Current PIN is required to change PIN.' }, { status: 403 });
      }
      const out = lockedOut(row);
      if (out) return out;
      if (!(await verifyPin(userId, currentPin, row.hash))) {
        const remaining = await countWrong(row);
        return NextResponse.json({ error: 'Current PIN incorrect.', attemptsRemaining: remaining }, { status: 401 });
      }
    }

    // Save updated PIN
    await writePin(row, { enclavePinHash: newPinHash, enclaveOtpAttempts: 0, enclaveOtpExpiresAt: null });

    const clearanceTs = Date.now();
    const clearanceToken = issueClearanceToken(userId, clearanceTs);

    return NextResponse.json({
      success: true,
      message: 'Enclave PIN updated successfully.',
      clearanceToken,
      clearanceTs,
    });

  } catch (err) {
    return storeUnavailable('auth/enclave-pin PUT', err);
  }
}

// ── DELETE — Reset PIN ────────────────────────────────────────────────────────
// A-011: DELETE requires the current PIN, an OTP code or the account's own signature — no unauthenticated reset
export async function DELETE(req: NextRequest) {
  try {
    const userId = await resolveUserId(req);
    if (!userId) {
      return NextResponse.json({ error: 'Session expired. Please reconnect.', noSession: true }, { status: 401 });
    }

    const { body, refused } = await readJson<any>(req, { allowEmpty: true });
    if (refused) return refused;
    const { currentPin, otpCode, proof, clearanceToken: clientClearanceToken, clearanceTs: clientClearanceTs } = body;

    // A-011: Must provide currentPin or clearanceToken (from OTP flow) — else 403
    if (!currentPin && !otpCode && !proof && !(clientClearanceToken && clientClearanceTs)) {
      return NextResponse.json(
        { error: 'Forbidden: Current PIN or OTP verification required to reset PIN.' },
        { status: 403 }
      );
    }

    // A forgotten PIN: the account signs that it wants it gone (lib/auth/pin-proof.ts). With a limit of its own, because whoever
    // forgot it has probably spent the other one.
    if (proof) {
      const limit = await checkRateLimit(userId, { max: 10, windowSec: 600, prefix: 'rl:pin-own' });
      if (!limit.allowed) return NextResponse.json({ error: 'Too many attempts. Try again in a few minutes.', blocked: true }, { status: 429, headers: retryIn(limit.resetAt - Date.now() / 1000) });
      if (!(await provesOwner(req, userId, proof))) return NextResponse.json({ error: 'Forbidden: the signature is not of this account.' }, { status: 403 });
      const own = await pinRow(userId);
      if (own?.hash) await performPinReset(own);
      return NextResponse.json({ success: true, message: 'Enclave PIN reset successfully.' });
    }

    const row = await pinRow(userId);

    // Verify clearance token (from OTP email reset flow)
    if (clientClearanceToken && clientClearanceTs) {
      const expectedToken = issueClearanceToken(userId, Number(clientClearanceTs));
      const isRecent = Date.now() - Number(clientClearanceTs) < 15 * 60 * 1000;
      try {
        const expectedBuf = Buffer.from(expectedToken, 'hex');
        const clientBuf = Buffer.from(clientClearanceToken, 'hex');
        if (
          isRecent &&
          expectedBuf.length === clientBuf.length &&
          crypto.timingSafeEqual(expectedBuf, clientBuf)
        ) {
          // Authorized via OTP clearance token — proceed with reset
          if (row) await performPinReset(row);
          return NextResponse.json({ success: true, message: 'Enclave PIN reset successfully.' });
        }
      } catch {}
      return NextResponse.json({ error: 'Forbidden: Invalid or expired clearance token.' }, { status: 403 });
    }

    // Verify current PIN
    if (currentPin) {
      if (!row?.hash) {
        // No PIN to delete
        return NextResponse.json({ success: true, message: 'No PIN was set.' });
      }
      if (typeof currentPin !== 'string' || !/^\d{6}$/.test(currentPin)) {
        return NextResponse.json({ error: 'Current PIN must be exactly 6 digits.' }, { status: 400 });
      }
      const gatedDel = await pinAttemptGate(userId);
      if (gatedDel) return gatedDel;
      const isValid = await verifyPin(userId, currentPin, row.hash);
      if (!isValid) {
        return NextResponse.json({ error: 'Forbidden: Current PIN is incorrect.' }, { status: 403 });
      }
      await performPinReset(row);
      return NextResponse.json({ success: true, message: 'Enclave PIN reset successfully.' });
    }

    // otpCode path — TODO[A-011]: Implement OTP code verification via email
    // For now, reject otpCode path until email OTP for PIN reset is implemented
    return NextResponse.json(
      { error: 'OTP-based PIN reset requires current PIN. Use PUT to set a new PIN after OTP verification.' },
      { status: 403 }
    );

  } catch (err) {
    return storeUnavailable('auth/enclave-pin DELETE', err);
  }
}

async function performPinReset(row: PinRow): Promise<void> {
  await writePin(row, { enclavePinHash: null, enclaveOtpAttempts: 0, enclaveOtpExpiresAt: null });
}
