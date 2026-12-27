/**
 * lib/nearby/note.ts: the closed notes that go from phone to phone (docs/protocol/NEARBY_SPEC.md §3).
 *
 * The format is that of Ledger Zero, version 1 (github.com/ledgerchatapp/Ledger-Zero, docs/SPEC.md, `Session::from_group`):
 * a note is always 362 bytes, whatever it says. test/unit/nearby/note.test.ts opens notes closed by the Rust program of that
 * repository and the other way round, byte by byte, so there are two readers of one format and not two formats.
 *
 *   link0 = Expand(root, "chain" || who writes)
 *   hint  = Expand(link, "hint")  8 bytes, in the clear: only who has the chain knows whose it is, and it serves once
 *   key   = Expand(link, "key")   next link = Expand(link, "next")
 *   note  = version, kind, hint, salt, AES-256-GCM(text and zeros || Ed25519 signature)
 *
 * A key is erased as soon as its note is opened. One difference with the Rust reader, and only in reading: this one waits for
 * the next 512 notes and not 64, because a person without a network may write for days before anything arrives.
 */
import { ed25519 } from '@noble/curves/ed25519';
import { expand } from '@noble/hashes/hkdf';
import { sha384 } from '@noble/hashes/sha2';

export const NOTE_BYTES = 362;
const HEAD = 26, HINT = 8, CONTENT = 256, SIG = 64, PART = CONTENT - 4, MAX_PARTS = 8;
export const MAX_TEXT_BYTES = PART * MAX_PARTS;
/** Notes of the other person that may be missing. Whoever writes stops before (link.ts). */
export const WINDOW = 512;
const KEPT = WINDOW * 2;
const MAX_PARTIAL = 16;

export class NoteError extends Error {
  constructor(readonly reason: 'malformed' | 'version' | 'not-for-us' | 'length') { super(`note: ${reason}`); }
}

interface Chain { link: Uint8Array; at: number }
interface Step { at: number; hint: string; key: Uint8Array }

export interface NoteSession {
  id: Uint8Array;
  seed: Uint8Array;
  mine: Uint8Array;
  them: Uint8Array;
  out: Chain;
  inn: Chain;
  /** One after the last note of theirs that was opened. */
  top: number;
  ahead: Step[];
  partial: Array<{ first: number; parts: Array<Uint8Array | null> }>;
}

const utf8 = new TextEncoder();
const text = (s: string) => utf8.encode(s);
export function join(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
export const hex = (b: Uint8Array): string => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const u32 = (n: number) => { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, n); return b; };
const random = (n: number) => crypto.getRandomValues(new Uint8Array(n));
const ab = (u: Uint8Array): ArrayBuffer => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) as ArrayBuffer;
const derive = (prk: Uint8Array, label: string, more: Uint8Array | null, n: number) => expand(sha384, prk, more ? join(text(`ledger-zero hand v1 ${label}`), more) : text(`ledger-zero hand v1 ${label}`), n);

function step(c: Chain): Step {
  const s = { at: c.at, hint: hex(derive(c.link, 'hint', null, HINT)), key: derive(c.link, 'key', null, 48) };
  const next = derive(c.link, 'next', null, 48);
  c.link.fill(0);
  c.link = next;
  c.at++;
  return s;
}
function refill(s: NoteSession): void {
  while (s.inn.at < s.top + WINDOW) s.ahead.push(step(s.inn));
  while (s.ahead.length > KEPT) s.ahead.shift()?.key.fill(0);
}

export const newSigner = (): { seed: Uint8Array; pub: Uint8Array } => { const seed = random(32); return { seed, pub: ed25519.getPublicKey(seed) }; };

/** The same session on both sides: `secret` is 48 bytes that only the two have, `me` and `them` two different numbers. */
export function newSession(o: { group: Uint8Array; epoch: bigint; secret: Uint8Array; me: number; them: number; seed: Uint8Array; theirKey: Uint8Array }): NoteSession {
  if (o.secret.length !== 48 || o.me === o.them || o.theirKey.length !== 32) throw new NoteError('malformed');
  const mine = ed25519.getPublicKey(o.seed);
  let weak = true;
  try { weak = ed25519.ExtendedPoint.fromHex(o.theirKey).isSmallOrder(); } catch { /* not a key */ }
  if (weak || hex(mine) === hex(o.theirKey)) throw new NoteError('malformed');
  const epoch = new Uint8Array(8);
  new DataView(epoch.buffer).setBigUint64(0, o.epoch);
  const s: NoteSession = {
    id: sha384(join(text('ledger-zero group v1'), epoch, o.group)),
    seed: o.seed.slice(), mine, them: o.theirKey.slice(),
    out: { link: derive(o.secret, 'chain', u32(o.me), 48), at: 0 },
    inn: { link: derive(o.secret, 'chain', u32(o.them), 48), at: 0 },
    top: 0, ahead: [], partial: [],
  };
  refill(s);
  return s;
}

/** The key depends on the random salt too: a phone put back from an old copy never closes two texts with one key. */
async function aes(key: Uint8Array, salt: Uint8Array, use: 'encrypt' | 'decrypt', data: Uint8Array, head: Uint8Array): Promise<Uint8Array> {
  const raw = derive(key, 'note', salt, 32);
  const k = await crypto.subtle.importKey('raw', ab(raw), 'AES-GCM', false, [use]);
  raw.fill(0);
  return new Uint8Array(await crypto.subtle[use]({ name: 'AES-GCM', iv: new ArrayBuffer(12), additionalData: ab(head) }, k, ab(data)));
}
const signed = (s: NoteSession, head: Uint8Array, content: Uint8Array) => join(text('ledger-zero note v1'), s.id, head, content);

export const textBytes = (t: string): number => text(t).length;

/** Closes a text in one to eight notes. The session moves forward: keep it before the notes go anywhere. */
export async function seal(s: NoteSession, what: string): Promise<Uint8Array[]> {
  const b = text(what);
  if (b.length === 0 || b.length > MAX_TEXT_BYTES) throw new NoteError('length');
  const of = Math.ceil(b.length / PART), out: Uint8Array[] = [];
  for (let i = 0; i < of; i++) {
    const part = b.subarray(i * PART, (i + 1) * PART);
    const content = new Uint8Array(CONTENT);
    content.set([i, of, part.length >> 8, part.length & 255]);
    content.set(part, 4);
    const salt = random(16), k = step(s.out);
    const head = join(new Uint8Array([1, 3]), Uint8Array.from(k.hint.match(/../g)!, (x) => parseInt(x, 16)), salt);
    const inside = join(content, ed25519.sign(signed(s, head, content), s.seed));
    out.push(join(head, await aes(k.key, salt, 'encrypt', inside, head)));
    k.key.fill(0);
  }
  return out;
}

export const hintOf = (note: Uint8Array): string => hex(note.subarray(2, 2 + HINT));

/** Opens a note: its text, or null while others of the same text are missing. Nothing changes unless it is genuine. */
export async function open(s: NoteSession, note: Uint8Array): Promise<string | null> {
  if (note.length < 2 || note[1] !== 3) throw new NoteError('malformed');
  if (note[0] !== 1) throw new NoteError('version');
  if (note.length !== NOTE_BYTES) throw new NoteError('malformed');
  const head = note.slice(0, HEAD), hint = hintOf(note);
  const i = s.ahead.findIndex((x) => x.hint === hint);
  if (i < 0) throw new NoteError('not-for-us');
  const k = s.ahead[i];
  let inside: Uint8Array;
  try { inside = await aes(k.key, head.slice(2 + HINT), 'decrypt', note.slice(HEAD), head); } catch { throw new NoteError('not-for-us'); }
  const content = inside.slice(0, CONTENT);
  if (inside.length !== CONTENT + SIG || !ed25519.verify(inside.slice(CONTENT), signed(s, head, content), s.them, { zip215: false })) throw new NoteError('not-for-us');
  const [n, of] = content, len = (content[2] << 8) | content[3];
  if (of === 0 || of > MAX_PARTS || n >= of || len === 0 || len > PART || k.at < n) throw new NoteError('malformed');
  s.ahead.splice(i, 1);
  k.key.fill(0);
  if (k.at + 1 > s.top) { s.top = k.at + 1; refill(s); }
  const first = k.at - n, body = content.slice(4, 4 + len);
  let p = s.partial.find((x) => x.first === first);
  if (!p) {
    if (s.partial.length === MAX_PARTIAL) s.partial.shift();
    p = { first, parts: Array.from({ length: of }, () => null) };
    s.partial.push(p);
  }
  if (p.parts.length !== of) throw new NoteError('malformed');
  p.parts[n] = body;
  if (p.parts.some((x) => !x)) return null;
  s.partial = s.partial.filter((x) => x !== p);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(join(...(p.parts as Uint8Array[]))); } catch { throw new NoteError('malformed'); }
}

// ── keeping it ───────────────────────────────────────────────────────────────

export function b64(b: Uint8Array): string { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); }
export function unb64(s: string): Uint8Array { return Uint8Array.from(atob(s), (c) => c.charCodeAt(0)); }

export type SavedNotes = { v: 1; id: string; seed: string; mine: string; them: string; out: [string, number]; inn: [string, number]; top: number; ahead: Array<[number, string, string]>; partial: Array<[number, Array<string | null>]> };
export const saveNotes = (s: NoteSession): SavedNotes => ({
  v: 1, id: b64(s.id), seed: b64(s.seed), mine: b64(s.mine), them: b64(s.them),
  out: [b64(s.out.link), s.out.at], inn: [b64(s.inn.link), s.inn.at], top: s.top,
  ahead: s.ahead.map((x) => [x.at, x.hint, b64(x.key)]),
  partial: s.partial.map((p) => [p.first, p.parts.map((x) => (x ? b64(x) : null))]),
});
export const loadNotes = (j: SavedNotes): NoteSession => ({
  id: unb64(j.id), seed: unb64(j.seed), mine: unb64(j.mine), them: unb64(j.them),
  out: { link: unb64(j.out[0]), at: j.out[1] }, inn: { link: unb64(j.inn[0]), at: j.inn[1] }, top: j.top,
  ahead: j.ahead.map(([at, hint, key]) => ({ at, hint, key: unb64(key) })),
  partial: j.partial.map(([first, parts]) => ({ first, parts: parts.map((x) => (x ? unb64(x) : null)) })),
});
