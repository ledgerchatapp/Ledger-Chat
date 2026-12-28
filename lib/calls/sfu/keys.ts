/**
 * lib/calls/sfu/keys.ts: who can open what in a group call through a server (28 Dec 2026).
 *
 * Each person closes what they send with a secret of their own, and gives it to each of the others in the call, one by one.
 * It is never said to the group: whoever is in the group and not in the call would hear without being seen.
 *
 *   join   carries a public key made for this call (P-256 and X-Wing, that is X25519 with ML-KEM-768).
 *   here   from each of those inside to who joins: a key agreed with that public key, and their secret closed with it.
 *   keys   the secret of who joined, for all of them, each closed with the key of its pair.
 *
 * When somebody comes in, everybody takes their own secret one step on (`stepOn`), which can be done forwards and not
 * backwards: the others follow by themselves, and who came in cannot open what was said before. When somebody goes, everybody
 * makes a new one and gives it to those who are left. The messages are of the group's encrypted conversation, which says
 * who sent each one: that is what ties a key to a person.
 *
 * No external review yet.
 */
import { HYBRID_ENC_RE, HYBRID_PUB_RE, hybridReceive, hybridSend, newHybridKeyPair, openSealed, sealBytes, type HybridKeyPair } from '@/lib/crypto/hybrid-seal';

const SCHEME = 'hl/group-call/v1';
export const SECRET_BYTES = 32;
export interface SenderKey { epoch: number; secret: Uint8Array }

const b64 = (u: Uint8Array) => { let s = ''; for (const b of u) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
export const BOX_RE = /^[A-Za-z0-9_-]{86}$/; // 12 of nonce, 36 closed, 16 of tag

/** The next secret of a sender. From it nobody gets back to this one. */
export async function stepOn(secret: Uint8Array): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey('raw', secret as BufferSource, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0) as BufferSource, info: new TextEncoder().encode(`${SCHEME} step`) as BufferSource }, k, SECRET_BYTES * 8));
}

export class GroupKeys {
  private pairs = new Map<string, CryptoKey[]>();
  private constructor(private readonly call: string, private readonly me: string, private readonly own: HybridKeyPair, private mine: SenderKey) {}

  static async make(call: string, me: string): Promise<GroupKeys> {
    return new GroupKeys(call, me, await newHybridKeyPair(), { epoch: 0, secret: crypto.getRandomValues(new Uint8Array(SECRET_BYTES)) });
  }
  get pub(): string { return b64(this.own.pub); }
  get current(): SenderKey { return { epoch: this.mine.epoch, secret: this.mine.secret.slice() }; }

  async step(): Promise<SenderKey> { this.mine = { epoch: this.mine.epoch + 1, secret: await stepOn(this.mine.secret) }; return this.current; }
  renew(): SenderKey { this.mine = { epoch: this.mine.epoch + 1, secret: crypto.getRandomValues(new Uint8Array(SECRET_BYTES)) }; return this.current; }

  private about = (from: string, to: string) => `${this.call}|${from}|${to}`;
  private remember(peer: string, key: CryptoKey) { this.pairs.set(peer, [key, ...(this.pairs.get(peer) ?? [])].slice(0, 3)); }
  forget(peer: string) { this.pairs.delete(peer); }
  knows(peer: string) { return this.pairs.has(peer); }

  /** For somebody whose public key has just been heard: a key for the two, and my secret closed with it. */
  async meet(peer: string, pub: string): Promise<{ enc: string; box: string }> {
    if (!HYBRID_PUB_RE.test(pub)) throw new Error('BAD_KEY');
    const { key, enc } = await hybridSend(SCHEME, unb64(pub), this.about(this.me, peer));
    this.remember(peer, key);
    return { enc: b64(enc), box: await this.close(key, peer) };
  }
  /** Their answer to my public key. */
  async met(peer: string, enc: string, box: string): Promise<SenderKey> {
    if (!HYBRID_ENC_RE.test(enc)) throw new Error('BAD_KEY');
    const key = await hybridReceive(SCHEME, this.own, unb64(enc), this.about(peer, this.me));
    const got = await this.open(key, peer, box);
    this.remember(peer, key);
    return got;
  }
  /** My secret of now, for somebody I already have a key with. */
  async boxFor(peer: string): Promise<string | null> { const key = this.pairs.get(peer)?.[0]; return key ? this.close(key, peer) : null; }
  /** Two people who joined at once made two keys: it is closed with one of them. */
  async openBox(peer: string, box: string): Promise<SenderKey | null> {
    for (const key of this.pairs.get(peer) ?? []) { try { return await this.open(key, peer, box); } catch { /* the other one */ } }
    return null;
  }

  private async close(key: CryptoKey, to: string): Promise<string> {
    const value = new Uint8Array(4 + SECRET_BYTES); new DataView(value.buffer).setUint32(0, this.mine.epoch); value.set(this.mine.secret, 4);
    const { iv, ct } = await sealBytes(key, this.about(this.me, to), value); value.fill(0);
    const out = new Uint8Array(iv.length + ct.length); out.set(iv); out.set(ct, iv.length);
    return b64(out);
  }
  private async open(key: CryptoKey, from: string, box: string): Promise<SenderKey> {
    if (!BOX_RE.test(box)) throw new Error('BAD_BOX');
    const raw = unb64(box); const value = await openSealed(key, this.about(from, this.me), raw.slice(0, 12), raw.slice(12));
    if (value.length !== 4 + SECRET_BYTES) throw new Error('BAD_BOX');
    return { epoch: new DataView(value.buffer, value.byteOffset).getUint32(0), secret: value.slice(4) };
  }
}
