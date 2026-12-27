import { beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import { NextRequest } from 'next/server';
import { createLocalJWKSet, decodeJwt, decodeProtectedHeader, jwtVerify } from 'jose';
import { wireAccount } from '@/lib/wire/account';
import { issueWireToken, wireKey, WIRE_TOKEN_AUDIENCE, WIRE_TOKEN_ISSUER, WIRE_TOKEN_TTL_S } from '@/lib/wire/token';
import { newKey } from '../../../scripts/wire/new-key.mjs';

const h = vi.hoisted(() => ({ caller: null as string | null, limited: false }));
vi.mock('@/lib/security/requireWallet', () => ({
  requireWallet: async () => (h.caller ? { walletAddress: h.caller } : { errorResponse: new Response('{}', { status: 401 }) }),
}));
vi.mock('@/lib/security/rateLimiter', () => ({ checkRateLimit: async () => ({ allowed: !h.limited }), getClientIP: () => '203.0.113.7' }));

const WALLET = '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045';
/** A token of this file and the keys to check it. The Rust server opens it too: engine/crates/wire-server/tests/door.rs */
const fixture = JSON.parse(fs.readFileSync('engine/crates/wire-server/tests/fixtures/app-token.json', 'utf8'));

beforeEach(() => {
  h.caller = WALLET;
  h.limited = false;
  delete process.env.WIRE_JWT_PRIVATE_JWK;
});

describe('the number of an account', () => {
  it('is the inbox id that the app already has for that person', () => {
    expect(wireAccount(WALLET)).toMatch(/^673c5ae5f584c8f1[0-9a-f]{48}$/);
    expect(wireAccount(WALLET.toLowerCase())).toBe(wireAccount(WALLET));
    for (const bad of ['', 'vitalik.eth', '0x12', WALLET + '0']) expect(wireAccount(bad)).toBeNull();
  });
});

describe('permission to reach our message server', () => {
  it('verifies with the public half, for that account, and for ten minutes', async () => {
    const { secret, open } = await newKey(undefined);
    const now = Date.now();
    const t = await issueWireToken(WALLET, wireKey(JSON.stringify(secret))!, now);
    const { payload } = await jwtVerify(t!.token, createLocalJWKSet(open), { issuer: WIRE_TOKEN_ISSUER, audience: WIRE_TOKEN_AUDIENCE });
    expect(payload.acc).toBe(wireAccount(WALLET));
    expect(t!.expiresAt).toBe(Math.floor(now / 1000) + WIRE_TOKEN_TTL_S);
    expect(JSON.stringify(payload).toLowerCase()).not.toContain(WALLET.slice(2).toLowerCase());
  });

  it('has the same shape as the one that the test of the server opens', async () => {
    const { secret } = await newKey(undefined);
    const { token } = (await issueWireToken(WALLET, wireKey(JSON.stringify(secret))!))!;
    const names = (o: object) => Object.keys(o).sort();
    expect(names(decodeJwt(token))).toEqual(names(decodeJwt(fixture.token)));
    expect(names(decodeProtectedHeader(token))).toEqual(names(decodeProtectedHeader(fixture.token)));
    expect(decodeJwt(fixture.token)).toMatchObject({ acc: wireAccount(WALLET), aud: WIRE_TOKEN_AUDIENCE, iss: WIRE_TOKEN_ISSUER });
  });

  it('is off without a whole ES256 key', async () => {
    const { secret } = await newKey(undefined);
    const { d: _d, ...open } = secret;
    const { kid: _kid, ...unnamed } = secret;
    for (const bad of [undefined, '', '{', '[]', 'null', JSON.stringify(open), JSON.stringify(unnamed)]) expect(wireKey(bad)).toBeNull();
  });
});

describe('POST /api/wire/token', () => {
  const ask = async () => (await import('@/app/api/wire/token/route')).POST(new NextRequest('https://ledgerchat.org/api/wire/token', { method: 'POST' }));

  it('answers 503 until there is a key, and is never kept', async () => {
    const res = await ask();
    expect(res.status).toBe(503);
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it('gives it to the wallet of the session, and to nobody else', async () => {
    process.env.WIRE_JWT_PRIVATE_JWK = JSON.stringify((await newKey(undefined)).secret);
    const res = await ask();
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(decodeJwt((await res.json()).token).acc).toBe(wireAccount(WALLET));
    h.limited = true;
    expect((await ask()).status).toBe(429);
    h.caller = null;
    expect((await ask()).status).toBe(401);
  });
});

describe('the key of the server', () => {
  it('is changed for another without a cut: for a while both are good', async () => {
    const first = await newKey(undefined, 1);
    const second = await newKey(first.open, 2);
    expect(second.open.keys.map((k: any) => k.kid)).toEqual(['wire-2', 'wire-1']);
    expect(JSON.stringify(second.open)).not.toContain('"d"');
    await expect(newKey({ keys: [first.secret] })).rejects.toThrow();
  });
});
