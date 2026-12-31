import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { privateKeyToAccount } from 'viem/accounts';
import { createSiweMessage } from 'viem/siwe';

/**
 * The PIN on the server, 31 Dec 2026. A database that does not answer is not «there is no PIN»: a chat closed with a PIN opens when
 * the account has none. A PIN that was not written is not «saved». And whoever forgot it takes it away with the key of the account.
 */
const { db, owner } = vi.hoisted(() => ({ owner: { address: '' }, db: { row: null as any, down: false, writeDown: false } }));
const me = privateKeyToAccount(`0x${'11'.repeat(32)}`), other = privateKeyToAccount(`0x${'22'.repeat(32)}`);
owner.address = me.address.toLowerCase();

vi.mock('@/lib/session', () => ({ getSession: vi.fn(async () => ({ userId: owner.address })) }));
vi.mock('@/lib/redis', () => ({ getRedisClient: vi.fn(async () => { throw new Error('no redis'); }) }));
vi.mock('@/lib/security/rateLimiter', () => ({ checkRateLimit: vi.fn(async () => ({ allowed: true, remaining: 1, resetAt: 0 })), getClientIP: () => '203.0.113.9' }));
vi.mock('@/lib/prisma', () => {
  const user = {
    findUnique: async () => { if (db.down) throw new Error('down'); return db.row ? { ...db.row } : null; },
    update: async ({ data }: any) => { if (db.writeDown) throw new Error('down'); Object.assign(db.row, data); return db.row; },
    create: async ({ data }: any) => { if (db.writeDown) throw new Error('down'); db.row = { id: 'u1', enclaveOtpAttempts: 0, enclaveOtpExpiresAt: null, ...data }; return db.row; },
  };
  const prisma = { user, authUser: { findFirst: async () => { if (db.down) throw new Error('down'); return null; }, update: async () => ({}) } };
  return { prisma, default: prisma };
});

import { DELETE, GET, POST, PUT } from '@/app/api/auth/enclave-pin/route';
import { sealNonce } from '@/lib/security/siweNonce';
import { PIN_REMOVAL_STATEMENT } from '@/lib/auth/pin-removal';

const call = (method: string, body?: unknown, cookie?: string) => new NextRequest('http://localhost/api/auth/enclave-pin', { method, ...(body ? { body: JSON.stringify(body) } : {}), headers: { 'content-type': 'application/json', host: 'localhost', ...(cookie ? { cookie } : {}) } });
let n = 0;
async function proof(by = me, o: { statement?: string; address?: `0x${string}`; domain?: string } = {}) {
  const nonce = `nonce${String(++n).padStart(12, '0')}`;
  const message = createSiweMessage({ domain: o.domain ?? 'localhost', address: o.address ?? by.address, statement: o.statement ?? PIN_REMOVAL_STATEMENT, uri: 'http://localhost', version: '1', chainId: 1, nonce });
  return { body: { proof: { message, signature: await by.signMessage({ message }) } }, cookie: `siwe-nonce=${sealNonce(nonce)}` };
}
beforeEach(() => {
  process.env.JWT_SECRET ??= 'a-test-secret-of-more-than-32-characters';
  delete process.env.NEXT_PUBLIC_DOMAIN; delete process.env.NEXT_PUBLIC_APP_URL;
  db.row = { id: 'u1', enclavePinHash: null, enclaveOtpAttempts: 0, enclaveOtpExpiresAt: null }; db.down = false; db.writeDown = false;
});

describe('the PIN is what the database says', () => {
  it('created, asked for, changed', async () => {
    expect((await PUT(call('PUT', { newPin: '246810' }))).status).toBe(200);
    expect(await (await GET(call('GET'))).json()).toEqual({ hasPin: true });
    expect((await POST(call('POST', { pin: '246810' }))).status).toBe(200);
    expect((await PUT(call('PUT', { newPin: '135791' }))).status).toBe(403);
    expect((await PUT(call('PUT', { newPin: '135791', currentPin: '000000' }))).status).toBe(401);
    expect((await PUT(call('PUT', { newPin: '135791', currentPin: '246810' }))).status).toBe(200);
    expect((await POST(call('POST', { pin: '135791' }))).status).toBe(200);
  });
  it('a wrong one says how many are left, which is how the screen knows it from an ended session', async () => {
    await PUT(call('PUT', { newPin: '246810' }));
    const res = await POST(call('POST', { pin: '111111' }));
    expect(res.status).toBe(401);
    expect((await res.json()).attemptsRemaining).toBe(4);
  });
  it('when it does not answer nothing is said of the PIN, and nobody puts another in its place', async () => {
    await PUT(call('PUT', { newPin: '246810' }));
    const was = db.row.enclavePinHash;
    db.down = true;
    for (const res of [await GET(call('GET')), await POST(call('POST', { pin: '246810' })), await PUT(call('PUT', { newPin: '135791' })), await DELETE(call('DELETE', { currentPin: '246810' }))]) {
      expect(res.status).toBe(503);
      expect(await res.json()).not.toHaveProperty('needsPinSetup');
    }
    expect(db.row.enclavePinHash).toBe(was);
  });
  it('one that was not written is not saved', async () => {
    db.writeDown = true;
    expect((await PUT(call('PUT', { newPin: '246810' }))).status).toBe(503);
    db.writeDown = false;
    expect(await (await GET(call('GET'))).json()).toEqual({ hasPin: false });
  });
  it('one that was removed is not asked for again', async () => {
    await PUT(call('PUT', { newPin: '246810' }));
    expect((await DELETE(call('DELETE', { currentPin: '246810' }))).status).toBe(200);
    expect(await (await GET(call('GET'))).json()).toEqual({ hasPin: false });
  });
});

describe('a forgotten PIN', () => {
  beforeEach(async () => { await PUT(call('PUT', { newPin: '246810' })); });
  it('goes with the signature of the account', async () => {
    const p = await proof();
    expect((await DELETE(call('DELETE', p.body, p.cookie))).status).toBe(200);
    expect(db.row.enclavePinHash).toBeNull();
  });
  it('stays with anything else', async () => {
    const used = await proof();
    const again = await proof();
    const tries: [string, unknown, string | undefined][] = [
      ['another account', (await proof(other)).body, (await proof(other)).cookie],
      ...(await Promise.all([proof(other, { address: me.address }), proof(me, { statement: 'Sign in to Ledger Chat.' }), proof(me, { domain: 'evil.example' })])).map((p, i) => [`case ${i}`, p.body, p.cookie] as [string, unknown, string]),
      ['no nonce of ours', used.body, undefined],
      ['the nonce of another', used.body, again.cookie],
      ['a line of more', { proof: { ...used.body.proof, message: `${used.body.proof.message}\nsomething else` } }, used.cookie],
      ['no signature', { proof: { message: 'hi' } }, again.cookie],
      ['a session alone', {}, undefined],
    ];
    for (const [name, body, cookie] of tries) expect((await DELETE(call('DELETE', body, cookie))).status, name).toBe(403);
    expect(db.row.enclavePinHash).not.toBeNull();
  });
  it('one signature works once', async () => {
    const p = await proof();
    await DELETE(call('DELETE', p.body, p.cookie));
    await PUT(call('PUT', { newPin: '135791' }));
    expect((await DELETE(call('DELETE', p.body, p.cookie))).status).toBe(403);
    expect(db.row.enclavePinHash).not.toBeNull();
  });
});
