/**
 * Redis does not answer the first question after a start. The session goes on, as it is written (sessionRevocation.ts), but the answer
 * "I do not know" is not kept as if it were "it is good": a session that was over went on for 15 seconds (31 Dec 2026).
 */
import { SignJWT } from 'jose';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const redis = vi.hoisted(() => ({ answers: true, kept: new Map<string, string>(), asked: 0 }));
vi.mock('@/lib/redis/client', () => ({
  safeRedisGet: async (k: string) => { redis.asked++; return redis.answers ? redis.kept.get(k) ?? null : 'TIMEOUT'; },
  safeRedisSet: async (k: string, v: string) => { redis.kept.set(k, v); },
}));
const { __resetRevocationCacheForTests, isSessionTokenRevoked } = await import('@/lib/security/sessionRevocation');
const WALLET = `0x${'a'.repeat(40)}`;

beforeEach(() => { vi.useFakeTimers(); __resetRevocationCacheForTests(); redis.kept.clear(); redis.answers = true; redis.asked = 0; });
afterEach(() => vi.useRealTimers());

it('it is asked again after a second', async () => {
  const t = await new SignJWT({ address: WALLET }).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime('7d').sign(new TextEncoder().encode('x'.repeat(48)));
  redis.kept.set(`jwt:ended:${WALLET}`, String(Math.floor(Date.now() / 1000) + 1));
  redis.answers = false;
  expect(await isSessionTokenRevoked(t)).toBe(false);
  redis.answers = true;
  vi.advanceTimersByTime(1_100);
  expect(await isSessionTokenRevoked(t)).toBe(true);
});
it('a real answer is kept for fifteen, so that Redis is not asked in every request', async () => {
  const t = await new SignJWT({ address: WALLET }).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime('7d').sign(new TextEncoder().encode('x'.repeat(48)));
  await isSessionTokenRevoked(t); const once = redis.asked;
  vi.advanceTimersByTime(14_000); await isSessionTokenRevoked(t);
  expect(redis.asked).toBe(once);
  vi.advanceTimersByTime(2_000); await isSessionTokenRevoked(t);
  expect(redis.asked).toBeGreaterThan(once);
});
