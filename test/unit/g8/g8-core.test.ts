import { describe, it, expect } from 'vitest';
import { privateKeyToAccount } from 'viem/accounts';
import { foundationPoseidon2, humanId, leafHash, merkleRoot, scopeId, scopedTag, contextBinding, blockFingerprint, sanctionRoot, hex32 } from '@/lib/g8/hash';
import { decideAdmission } from '@/lib/g8/admission';
import { newInvitePayload, inviteMessage, encodeInvite, decodeInvite, verifyInvite } from '@/lib/g8/invite';
import { G8Level, TREE_DEPTH } from '@/lib/g8/constants';

const zeros = () => Array(TREE_DEPTH).fill(0n) as bigint[];

describe('G8 hashing (same functions as circuits/g8_admission)', () => {
  it('one human → one tag per scope; different scopes are unlinkable', async () => {
    const p2 = await foundationPoseidon2();
    const s = 0x1234n;
    const bob = await scopeId(p2, '0x' + 'b'.repeat(40));
    const carol = await scopeId(p2, '0x' + 'c'.repeat(40));
    const t1 = await scopedTag(p2, s, bob);
    expect(await scopedTag(p2, s, bob)).toBe(t1);           // a million wallets: still this tag
    expect(await scopedTag(p2, s, carol) === t1).toBe(false); // other scope: different tag
    expect(await scopedTag(p2, s + 1n, bob) === t1).toBe(false);
    expect(await scopeId(p2, '0x' + 'B'.repeat(40))).toBe(bob); // case-insensitive target
  });

  it('the leaf has no wallet input and the Merkle path follows the index bits', async () => {
    const p2 = await foundationPoseidon2();
    const leaf = await leafHash(p2, 11n, { jurisdiction: 724, tExp: 100, attrs: 9, salt: 77n });
    const r5 = await merkleRoot(p2, leaf, 5, zeros());
    const r4 = await merkleRoot(p2, leaf, 4, zeros());
    expect(r5 === r4).toBe(false);
    expect(await merkleRoot(p2, leaf, 5, zeros())).toBe(r5);
    expect(hex32(await humanId(p2, 11n))).toMatch(/^0x[0-9a-f]{64}$/);
    expect(typeof (await sanctionRoot(p2, []))).toBe('bigint');
  });

  it('says no to a number the circuit could not hold, instead of hashing another one in its place', async () => {
    const p2 = await foundationPoseidon2();
    const l = { jurisdiction: 724, tExp: 100, attrs: 9, salt: 77n }, max = 2 ** 32 - 1;
    // Index 2^32 gave the same root as index 0, and -1 the same as the last one.
    for (const index of [2 ** 32, -1, 1.5, NaN]) await expect(merkleRoot(p2, 1n, index, zeros()), String(index)).rejects.toThrow(/out of range/);
    for (const bad of [{ jurisdiction: 2 ** 32 }, { jurisdiction: -1 }, { attrs: 2 ** 32 }, { attrs: -1 }, { tExp: -1 }, { tExp: 1.5 }, { tExp: 2 ** 53 }]) {
      await expect(leafHash(p2, 11n, { ...l, ...bad }), JSON.stringify(bad)).rejects.toThrow(/out of range/);
    }
    await expect(merkleRoot(p2, 1n, max, zeros())).resolves.toBeTypeOf('bigint');
    await expect(leafHash(p2, 11n, { ...l, jurisdiction: max, attrs: max, tExp: Number.MAX_SAFE_INTEGER })).resolves.toBeTypeOf('bigint');
  });

  it('never leaves a country out of the sanctions list in silence', async () => {
    const p2 = await foundationPoseidon2(), sixteen = Array.from({ length: 16 }, (_, i) => i + 1);
    // The seventeenth was cut off: the root was that of the first sixteen, and that country passed.
    await expect(sanctionRoot(p2, [...sixteen, 643])).rejects.toThrow(/at most 16/);
    await expect(sanctionRoot(p2, [2 ** 32])).rejects.toThrow(/out of range/);
    await expect(sanctionRoot(p2, sixteen)).resolves.toBeTypeOf('bigint');
  });

  it('context binding pins wallet, inbox, nonce and time (no replay from another account)', async () => {
    const base = { wallet: '0x' + 'a'.repeat(40), inbox: 'inbox-a', nonce: 'n1', tNow: 1_800_000_000 };
    const c = await contextBinding(base);
    expect(await contextBinding({ ...base, wallet: '0x' + 'A'.repeat(40) })).toBe(c);
    for (const change of [{ wallet: '0x' + 'f'.repeat(40) }, { inbox: 'inbox-x' }, { nonce: 'n2' }, { tNow: 1_800_000_001 }]) {
      expect(await contextBinding({ ...base, ...change }) === c).toBe(false);
    }
  });

  it('a block fingerprint follows the human, not the wallet', async () => {
    const p2 = await foundationPoseidon2();
    const owner = '0x' + 'b'.repeat(40);
    const T = await scopedTag(p2, 99n, await scopeId(p2, owner));
    const h = await blockFingerprint(owner, T);
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(await blockFingerprint(owner.toUpperCase(), T)).toBe(h);
    expect(await blockFingerprint('0x' + 'c'.repeat(40), T) === h).toBe(false);
  });
});

describe('Admission (spec §7)', () => {
  it('contacts are never affected; blocks drop; shield quarantines cold senders', () => {
    expect(decideAdmission({ consent: 'allowed', blocked: false, requiredLevel: G8Level.UniqueHuman })).toBe('deliver');
    expect(decideAdmission({ consent: 'allowed', blocked: true })).toBe('drop');
    expect(decideAdmission({ consent: 'unknown', blocked: false })).toBe('request');
    expect(decideAdmission({ consent: 'unknown', blocked: false, requiredLevel: G8Level.Hardware })).toBe('quarantine');
    expect(decideAdmission({ consent: 'unknown', blocked: false, requiredLevel: G8Level.Hardware, presented: G8Level.Invite })).toBe('quarantine');
    expect(decideAdmission({ consent: 'unknown', blocked: false, requiredLevel: G8Level.Invite, presented: G8Level.Invite })).toBe('request');
    expect(decideAdmission({ consent: 'unknown', blocked: false, requiredLevel: G8Level.Hardware, presented: G8Level.UniqueHuman })).toBe('request');
  });
});

describe('Invite Capability (Level 0)', () => {
  const issuer = privateKeyToAccount('0x' + '11'.repeat(32) as `0x${string}`);
  it('round-trips, verifies, rejects tampering and expiry', async () => {
    const payload = newInvitePayload(issuer.address, 3600, 1_800_000_000_000);
    const sig = await issuer.signMessage({ message: inviteMessage(payload) });
    const token = encodeInvite({ payload, sig });
    const back = decodeInvite(token)!;
    expect(back.payload).toEqual(payload);
    expect(await verifyInvite(back, 1_800_000_000_000)).toEqual({ ok: true });
    expect(await verifyInvite({ ...back, payload: { ...back.payload, exp: back.payload.exp + 1 } }, 1_800_000_000_000)).toEqual({ ok: false, reason: 'signature' });
    expect(await verifyInvite(back, (payload.exp + 1) * 1000)).toEqual({ ok: false, reason: 'expired' });
    expect(decodeInvite('garbage')).toBeNull();
  });
});
