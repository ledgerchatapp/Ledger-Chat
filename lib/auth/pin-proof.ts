/**
 * lib/auth/pin-proof.ts: the owner of an account takes its forgotten PIN away (31 Dec 2026). Server only.
 *
 * Most accounts have no email to send a code to (app/api/auth/enclave-pin-reset), so a forgotten PIN had no way out: the screen
 * said that signing in again cleared it, and nothing did. Now the account signs PIN_REMOVAL_STATEMENT with its own key, over a
 * nonce that this server gave out and that works once. A session alone, also a stolen one, still removes nothing.
 */
import type { NextRequest } from 'next/server';
import { verifyMessage } from 'viem';
import { createSiweMessage, parseSiweMessage } from 'viem/siwe';
import { getRedisClient } from '@/lib/redis';
import { redisOnceWithin } from '@/lib/redis/client';
import { consumeNonceLocally, NONCE_TTL_SEC, openNonce, resolveSiweDomainForVerification } from '@/lib/security/siweNonce';
import { PIN_REMOVAL_STATEMENT } from './pin-removal';

export async function provesOwner(req: NextRequest, wallet: string, proof: unknown): Promise<boolean> {
  const { message, signature } = (proof ?? {}) as { message?: unknown; signature?: unknown };
  if (typeof message !== 'string' || message.length > 2_000 || typeof signature !== 'string' || !/^0x[0-9a-f]{130}$/i.test(signature)) return false;
  const nonce = openNonce(req.cookies.get('siwe-nonce')?.value);
  if (!nonce || !consumeNonceLocally(nonce)) return false;
  try {
    const redis = await getRedisClient();
    // The same mark as /api/siwe/verify: one nonce, one use, whichever of the two it is for.
    if ((await redisOnceWithin(() => redis.set(`siwe:used:${nonce}`, '1', 'EX', NONCE_TTL_SEC, 'NX'), 1_000)) === null) return false;
  } catch { /* Redis did not answer: this process remembers it, as in signing in */ }
  try {
    const said = parseSiweMessage(message);
    if (!said.address || said.statement !== PIN_REMOVAL_STATEMENT || said.nonce !== nonce || said.address.toLowerCase() !== wallet.toLowerCase()) return false;
    if (!said.domain || !resolveSiweDomainForVerification(said.domain, req.headers.get('host'))) return false;
    // Reading is lenient, so it is written again: nothing was signed but what was read.
    if (createSiweMessage(said as Parameters<typeof createSiweMessage>[0]) !== message) return false;
    return await verifyMessage({ address: said.address, message, signature: signature as `0x${string}` });
  } catch {
    return false;
  }
}
