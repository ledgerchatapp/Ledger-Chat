/**
 * lib/wire/token.ts: what lets a signed-in person reach our own message server (engine/crates/wire-server).
 *
 * It says for ten minutes that a session of ours belongs to an account, and nothing else. The server also asks the device
 * to sign a challenge, and MLS decides who reads what: with this key alone nobody enters a conversation.
 *
 * WIRE_JWT_PRIVATE_JWK is an ES256 private JWK with a `kid`, made for this and for nothing else (scripts/wire/new-key.mjs).
 * The server has the public half in its configuration, so it does not depend on this app to check a token. The server reads
 * exactly these claims: engine/crates/wire-server/src/gate.rs, and a test on each side holds them together.
 */
import { SignJWT, importJWK, type JWK } from 'jose';
import { wireAccount } from './account';

export const WIRE_TOKEN_TTL_S = 10 * 60;
export const WIRE_TOKEN_ISSUER = 'https://ledgerchat.org';
export const WIRE_TOKEN_AUDIENCE = 'wire';

export type WireKey = JWK & { kid: string };

/** The key from the environment, or null when our own server is not configured. */
export function wireKey(raw: string | undefined = process.env.WIRE_JWT_PRIVATE_JWK): WireKey | null {
  if (!raw) return null;
  let jwk: JWK;
  try {
    jwk = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!jwk || jwk.kty !== 'EC' || jwk.crv !== 'P-256' || !jwk.d || typeof jwk.kid !== 'string' || !jwk.kid) return null;
  return jwk as WireKey;
}

/** `expiresAt` in Unix seconds. Null if the wallet is not one that the engine knows. */
export async function issueWireToken(wallet: string, jwk: WireKey, now: number = Date.now()): Promise<{ token: string; expiresAt: number } | null> {
  const acc = wireAccount(wallet);
  if (!acc) return null;
  const iat = Math.floor(now / 1000);
  const expiresAt = iat + WIRE_TOKEN_TTL_S;
  const token = await new SignJWT({ acc })
    .setProtectedHeader({ alg: 'ES256', kid: jwk.kid })
    .setIssuer(WIRE_TOKEN_ISSUER)
    .setAudience(WIRE_TOKEN_AUDIENCE)
    .setIssuedAt(iat)
    .setExpirationTime(expiresAt)
    .sign(await importJWK(jwk, 'ES256'));
  return { token, expiresAt };
}
