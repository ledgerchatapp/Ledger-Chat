/** The closed notes of nearby messages: one format with Ledger Zero, and what an attacker gets. */
import { describe, expect, it } from 'vitest';
import { ed25519 } from '@noble/curves/ed25519';
import { MAX_TEXT_BYTES, NOTE_BYTES, WINDOW, hintOf, loadNotes, newSession, open, saveNotes, seal, type NoteSession } from '@/lib/nearby/note';
import vectors from './zero-vectors.json';

const seeds = [new Uint8Array(32).fill(7), new Uint8Array(32).fill(9)];
const group = new TextEncoder().encode('hl.near v1 test group');
const side = (me: 0 | 1, o: Partial<{ secret: Uint8Array; epoch: bigint; group: Uint8Array; seed: Uint8Array }> = {}): NoteSession => newSession({
  group: o.group ?? group, epoch: o.epoch ?? 1n, secret: o.secret ?? new Uint8Array(48).fill(0x42), me, them: 1 - me, seed: o.seed ?? seeds[me], theirKey: ed25519.getPublicKey(seeds[1 - me]),
});
const unhex = (h: string) => Uint8Array.from(h.match(/../g)!, (x) => parseInt(x, 16));

describe('the same notes as Ledger Zero', () => {
  it('opens what the Rust program closed', async () => {
    const b = side(1), got: Array<string | null> = [];
    for (const n of vectors.notes) got.push(await open(b, unhex(n)));
    expect(got).toEqual(['hola', '¿Llegas? 🚇', null, null, 'largo '.repeat(100)]);
  });
  it('marks the notes with the same hints, in order', async () => {
    const a = side(0);
    const mine = [...await seal(a, 'hola'), ...await seal(a, 'x'), ...await seal(a, 'y'.repeat(600))];
    expect(mine.map(hintOf)).toEqual(vectors.notes.map((n) => hintOf(unhex(n))));
  });
});

describe('what a note gives', () => {
  it('goes both ways, in any order, always with the same size', async () => {
    const a = side(0), b = side(1);
    const sent = [];
    for (let i = 0; i < 40; i++) sent.push({ t: `hola ${i} 👋`, n: (await seal(a, `hola ${i} 👋`))[0] });
    expect(new Set(sent.map((x) => x.n.length))).toEqual(new Set([NOTE_BYTES]));
    for (const x of [...sent].reverse()) expect(await open(b, x.n)).toBe(x.t);
    expect(await open(a, (await seal(b, 'sí'))[0])).toBe('sí');
  });
  it('a long text needs all its notes, in any order, and has a limit', async () => {
    const a = side(0), b = side(1), t = 'ñ'.repeat(MAX_TEXT_BYTES / 2);
    const n = await seal(a, t);
    expect(n).toHaveLength(8);
    for (const x of [n[5], n[0], n[7], n[1], n[2], n[6], n[4]]) expect(await open(b, x)).toBeNull();
    const again = loadNotes(JSON.parse(JSON.stringify(saveNotes(b)))); // the app is closed in the middle
    expect(await open(again, n[3])).toBe(t);
    await expect(seal(a, t + 'x')).rejects.toThrow('length');
    await expect(seal(a, '')).rejects.toThrow('length');
  });
  it('a note that was read cannot be opened again, not even with the phone in hand', async () => {
    const a = side(0), b = side(1), [n] = await seal(a, 'la caja: 4471');
    await open(b, n);
    await expect(open(b, n)).rejects.toThrow('not-for-us');
    await expect(open(loadNotes(saveNotes(b)), n)).rejects.toThrow('not-for-us');
    await expect(open(loadNotes(saveNotes(a)), n)).rejects.toThrow('not-for-us');
    expect(JSON.stringify(saveNotes(b))).not.toContain(hintOf(n));
  });
  it('every changed bit is refused and costs nothing', async () => {
    const a = side(0), b = side(1), [n] = await seal(a, 'x');
    for (let i = 0; i < n.length; i++) { const m = n.slice(); m[i] ^= 1 << (i % 8); await expect(open(b, m)).rejects.toThrow(/note:/); }
    for (const cut of [0, 1, 25, 361]) await expect(open(b, n.slice(0, cut))).rejects.toThrow(/note:/);
    expect(await open(b, n)).toBe('x');
  });
  it('nobody else opens it: another secret, another pair, another epoch', async () => {
    const [n] = await seal(side(0), 'x');
    for (const other of [side(1, { secret: new Uint8Array(48).fill(1) }), side(1, { group: new Uint8Array(3) }), side(1, { epoch: 2n })]) await expect(open(other, n)).rejects.toThrow('not-for-us');
  });
  it('somebody with the shared keys but not the signing key cannot write as the other', async () => {
    const forged = side(0, { seed: new Uint8Array(32).fill(3) });
    await expect(open(side(1), (await seal(forged, 'soy Ana'))[0])).rejects.toThrow('not-for-us');
  });
  it('two notes of the same text have nothing in common, and a phone put back from a copy never repeats a key', async () => {
    const a = side(0), copy = loadNotes(saveNotes(a));
    const [x] = await seal(a, 'hola'), [y] = await seal(copy, 'hola');
    expect(hintOf(x)).toBe(hintOf(y)); // the same step of the chain
    expect(Buffer.from(x.slice(26)).equals(Buffer.from(y.slice(26)))).toBe(false);
  });
  it(`waits for the next ${WINDOW} notes, and lets go of what is further`, async () => {
    const a = side(0), b = side(1), all = [];
    for (let i = 0; i <= WINDOW; i++) all.push((await seal(a, String(i)))[0]);
    await expect(open(b, all[WINDOW])).rejects.toThrow('not-for-us');
    expect(await open(b, all[WINDOW - 1])).toBe(String(WINDOW - 1));
    expect(await open(b, all[WINDOW])).toBe(String(WINDOW));
    expect(await open(b, all[0])).toBe('0');
  });
  it('refuses keys that are not keys', () => {
    const base = { group, epoch: 1n, secret: new Uint8Array(48), me: 0, them: 1, seed: seeds[0] };
    expect(() => newSession({ ...base, theirKey: new Uint8Array(32) })).toThrow();
    expect(() => newSession({ ...base, theirKey: new Uint8Array(32).fill(255) })).toThrow();
    expect(() => newSession({ ...base, theirKey: ed25519.getPublicKey(seeds[0]) })).toThrow();
    expect(() => newSession({ ...base, them: 0, theirKey: ed25519.getPublicKey(seeds[1]) })).toThrow();
  });
});
