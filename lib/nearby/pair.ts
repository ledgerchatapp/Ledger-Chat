/**
 * lib/nearby/pair.ts: how the phones of two people get the keys of their nearby notes (docs/protocol/NEARBY_SPEC.md §2).
 *
 * It is done once, with internet, inside the encrypted chat they already have:
 *   hl.near_key   {device, phone, sign, pub, until}  «write to me nearby»: a new key pair, P-256 and X-Wing (hybrid-seal.ts)
 *   hl.near_root  {to, phone, enc, iv, box}          the answer: 48 random bytes and a signing key, closed for `pub`
 *
 * The chat says who sent each one, and that is what ties the keys to a person. On top of its encryption, the secret is
 * behind P-256, X25519 and ML-KEM-768 at once: whoever records the chat today has to break the three.
 * Both names of the two people, both phones and every key are bound in, so an answer serves for one question only.
 */
import { sha256 } from '@noble/hashes/sha2';
import { HYBRID_ENC_BYTES, HYBRID_ENC_RE, HYBRID_PUB_BYTES, HYBRID_PUB_RE, hybridReceive, hybridSend, newHybridKeyPair, openSealed, sealBytes, type HybridKeyPair } from '@/lib/crypto/hybrid-seal';
import { b64, join, newSession, newSigner, unb64, type NoteSession } from './note';

const SCHEME = 'hl/near/v1';
export const OFFER_MS = 14 * 24 * 3600_000;
/** Clocks differ, and nobody keeps a question open for ever. */
const OFFER_AHEAD_MS = OFFER_MS + 24 * 3600_000;
const ID = /^[A-Za-z0-9_-]{22}$/, KEY = /^[A-Za-z0-9_-]{43}$/, IV = /^[A-Za-z0-9_-]{16}$/, BOX = /^[A-Za-z0-9_-]{128}$/;
const OFFER_START = '{"type":"hl.near_key"', ROOT_START = '{"type":"hl.near_root"';

const url = (b: Uint8Array) => b64(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unurl = (s: string) => unb64(s.replace(/-/g, '+').replace(/_/g, '/'));
export const newId = (): string => url(crypto.getRandomValues(new Uint8Array(16)));

export interface OfferMessage { type: 'hl.near_key'; version: 1; device: string; phone: string; sign: string; pub: string; until: number }
export interface RootMessage { type: 'hl.near_root'; version: 1; to: string; phone: string; enc: string; iv: string; box: string }

/** Any message of this kind, well made or not: the chat never shows one. */
export const isNearMessage = (c: unknown): boolean => typeof c === 'string' && /^\s*\{"type":"hl\.near_/.test(c);

function fields(c: unknown, start: string, names: string): Record<string, unknown> | null {
  if (typeof c !== 'string' || c.length > 4096 || !c.startsWith(start)) return null;
  try {
    const o = JSON.parse(c) as Record<string, unknown>;
    return Object.keys(o).sort().join() === names && o.version === 1 && JSON.stringify(o) === c ? o : null; // one way to write it
  } catch { return null; }
}
const is = (re: RegExp, v: unknown): v is string => typeof v === 'string' && re.test(v);

export function readOffer(c: unknown, now: number): OfferMessage | null {
  const o = fields(c, OFFER_START, 'device,phone,pub,sign,type,until,version');
  if (!o || !is(ID, o.device) || !is(ID, o.phone) || !is(KEY, o.sign) || !is(HYBRID_PUB_RE, o.pub)) return null;
  if (!Number.isSafeInteger(o.until) || (o.until as number) <= now || (o.until as number) > now + OFFER_AHEAD_MS) return null;
  return o as unknown as OfferMessage;
}
export function readRoot(c: unknown): RootMessage | null {
  const o = fields(c, ROOT_START, 'box,enc,iv,phone,to,type,version');
  return o && is(ID, o.to) && is(ID, o.phone) && is(HYBRID_ENC_RE, o.enc) && is(IV, o.iv) && is(BOX, o.box) ? (o as unknown as RootMessage) : null;
}

/** What the one who asks keeps until the answers come. The P-256 key cannot leave the browser. */
export interface OfferKept { device: string; phone: string; until: number; pub: string; seed: string; sign: string; p256: CryptoKey }

export async function makeOffer(phone: string, now: number): Promise<{ message: string; keep: OfferKept }> {
  const kp = await newHybridKeyPair(), signer = newSigner(), device = newId(), until = now + OFFER_MS;
  const m: OfferMessage = { type: 'hl.near_key', version: 1, device, phone, sign: url(signer.pub), pub: url(kp.pub), until };
  return { message: JSON.stringify(m), keep: { device, phone, until, pub: b64(kp.pub), seed: b64(kp.seed), sign: b64(signer.seed), p256: kp.p256 } };
}

/** `a` asked and `b` answers: their names in the encrypted chat. */
interface Names { a: string; b: string }
const contextOf = (n: Names, device: string, sign: string, phoneA: string, phoneB: string) => [SCHEME, n.a.toLowerCase(), n.b.toLowerCase(), device, sign, phoneA, phoneB].join('\n');
const groupOf = (context: string, pub: Uint8Array, enc: Uint8Array) => join(new TextEncoder().encode(context), sha256(pub), sha256(enc));

export async function answerOffer(o: OfferMessage, names: Names, phone: string): Promise<{ message: string; session: NoteSession }> {
  const pub = unurl(o.pub);
  if (pub.length !== HYBRID_PUB_BYTES) throw new Error('near: bad key');
  const context = contextOf(names, o.device, o.sign, o.phone, phone);
  const { key, enc } = await hybridSend(SCHEME, pub, context);
  const secret = crypto.getRandomValues(new Uint8Array(48)), signer = newSigner();
  const { iv, ct } = await sealBytes(key, context, join(secret, signer.pub));
  const session = newSession({ group: groupOf(context, pub, enc), epoch: 1n, secret, me: 1, them: 0, seed: signer.seed, theirKey: unurl(o.sign) });
  secret.fill(0);
  const m: RootMessage = { type: 'hl.near_root', version: 1, to: o.device, phone, enc: url(enc), iv: url(iv), box: url(ct) };
  return { message: JSON.stringify(m), session };
}

export async function finishOffer(keep: OfferKept, r: RootMessage, names: Names): Promise<NoteSession> {
  const enc = unurl(r.enc), pub = unb64(keep.pub), signer = unb64(keep.sign);
  if (enc.length !== HYBRID_ENC_BYTES || r.to !== keep.device) throw new Error('near: another question');
  const kp: HybridKeyPair = { p256: keep.p256, seed: unb64(keep.seed), pub };
  const { ed25519 } = await import('@noble/curves/ed25519');
  const context = contextOf(names, keep.device, url(ed25519.getPublicKey(signer)), keep.phone, r.phone);
  const inside = await openSealed(await hybridReceive(SCHEME, kp, enc, context), context, unurl(r.iv), unurl(r.box));
  const session = newSession({ group: groupOf(context, pub, enc), epoch: 1n, secret: inside.slice(0, 48), me: 0, them: 1, seed: signer, theirKey: inside.slice(48) });
  inside.fill(0);
  return session;
}
