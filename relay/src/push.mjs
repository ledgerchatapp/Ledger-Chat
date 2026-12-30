// @ts-check
/**
 * The push relay: wake-ups for a device whose Ledger Chat is closed, without senders and without content.
 *
 * A device registers its Web Push subscription under a secret of its own, with a list of wakers: one for each chat it wants
 * to hear about. A waker is the hash of a random token. The device gives the token to the people of that chat, only inside
 * their encrypted messages; whoever has it asks for a wake-up with it and nothing else. The relay sends a push that says
 * «a message» or «a call», the same length both, closed for that browser (RFC 8291).
 *
 * The relay therefore sees: a push address, hashes of random tokens, and the time and the internet address of each wake.
 * It never sees an account, a name, a chat or what was said.
 *
 * The list is the device's: it sends the whole of it each time (`put`), so a chat that is muted is paused here, one that is
 * gone stops waking, and a relay that lost its disk has everything again the next time the app opens, with the same tokens.
 */
import { createCipheriv, createECDH, createHash, createPrivateKey, generateKeyPairSync, hkdfSync, randomBytes, sign } from 'node:crypto';
import { promises as fs, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

/** Push services browsers use. An endpoint elsewhere is refused, so the relay cannot be used to call arbitrary hosts. */
const PUSH_HOSTS = [
  'fcm.googleapis.com',
  'updates.push.services.mozilla.com',
  'push.services.mozilla.com',
  'web.push.apple.com',
  'notify.windows.com',
];

export function isPushEndpoint(/** @type {string} */ endpoint) {
  let u;
  try {
    u = new URL(endpoint);
  } catch {
    return false;
  }
  if (u.protocol !== 'https:' || u.username || u.password || (u.port && u.port !== '443')) return false;
  return PUSH_HOSTS.some((h) => u.hostname === h || u.hostname.endsWith(`.${h}`));
}

const b64u = (/** @type {Buffer | string} */ x) => Buffer.from(x).toString('base64url');

/**
 * A VAPID JWT (RFC 8292) signed with ES256.
 * @param {{ publicKey: string; privateKey: string; subject: string }} vapid base64url keys: the
 *   uncompressed P-256 public point (65 bytes) and the private scalar (32 bytes)
 */
export function vapidAuthorization(vapid, endpoint, now = Date.now()) {
  const pub = Buffer.from(vapid.publicKey, 'base64url');
  if (pub.length !== 65 || pub[0] !== 4) throw new Error('RELAY_VAPID_PUBLIC_KEY must be an uncompressed P-256 point');
  const key = createPrivateKey({
    key: { kty: 'EC', crv: 'P-256', d: vapid.privateKey, x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33, 65)) },
    format: 'jwk',
  });
  const header = b64u(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const claims = b64u(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: vapid.subject }));
  const input = `${header}.${claims}`;
  const sig = sign('sha256', Buffer.from(input), { key, dsaEncoding: 'ieee-p1363' });
  return `vapid t=${input}.${b64u(sig)}, k=${vapid.publicKey}`;
}

/** What a push says. Two texts of one length: its size does not tell a call from a message. */
const SAYS = { message: '{"k":"m"}', call: '{"k":"c"}' };
/** How long the push service keeps it for a phone that is off. A call is of now. */
const LASTS = { message: 3 * 86_400, call: 30 };

/** Closes a text for one browser (RFC 8291 over RFC 8188, aes128gcm). Throws when `p256dh` is not a point of the curve. */
export function sealPush(/** @type {string} */ text, /** @type {string} */ p256dh, /** @type {string} */ auth) {
  const theirs = Buffer.from(p256dh, 'base64url'), salt = randomBytes(16), ecdh = createECDH('prime256v1'), mine = ecdh.generateKeys();
  const info = (/** @type {string} */ name) => Buffer.from(`${name}\0`);
  const secret = Buffer.from(hkdfSync('sha256', ecdh.computeSecret(theirs), Buffer.from(auth, 'base64url'), Buffer.concat([info('WebPush: info'), theirs, mine]), 32));
  const key = Buffer.from(hkdfSync('sha256', secret, salt, info('Content-Encoding: aes128gcm'), 16));
  const nonce = Buffer.from(hkdfSync('sha256', secret, salt, info('Content-Encoding: nonce'), 12));
  const c = createCipheriv('aes-128-gcm', key, nonce);
  const size = Buffer.alloc(4); size.writeUInt32BE(4096);
  return Buffer.concat([salt, size, Buffer.from([mine.length]), mine, c.update(Buffer.concat([Buffer.from(text), Buffer.from([2])])), c.final(), c.getAuthTag()]);
}

/** What is kept of a token: enough to know it, and not to use it. */
export const wakerId = (/** @type {string} */ token) => createHash('sha256').update(token).digest().subarray(0, 16).toString('base64url');

/** The relay's own key for the push services, made once and kept with the devices: without it no subscription works. */
export function ownVapid(/** @type {string} */ dir) {
  const file = path.join(dir, 'vapid.json');
  if (existsSync(file)) {
    const k = JSON.parse(readFileSync(file, 'utf8'));
    if (typeof k.publicKey === 'string' && typeof k.privateKey === 'string') return { publicKey: k.publicKey, privateKey: k.privateKey };
  }
  const jwk = /** @type {{ x: string; y: string; d: string }} */ (generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ format: 'jwk' }));
  const keys = { publicKey: Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')]).toString('base64url'), privateKey: jwk.d };
  writeFileSync(file, JSON.stringify(keys), { mode: 0o600 });
  return keys;
}
/** Whether this place can be written, before anybody is promised a wake-up. */
export function canKeep(/** @type {string} */ dir) {
  try {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const probe = path.join(dir, `.probe-${process.pid}`);
    writeFileSync(probe, '1');
    rmSync(probe);
    return true;
  } catch { return false; }
}

export const MAX_WAKERS = 600;
const SECRET = /^[A-Za-z0-9_-]{43}$/, POINT = /^B[A-Za-z0-9_-]{86}$/, AUTH = /^[A-Za-z0-9_-]{22}$/, ID = /^[A-Za-z0-9_-]{22}$/, TOKEN = /^[A-Za-z0-9_-]{22,64}$/;

/** So many at once, and then one every so often. */
class Bucket {
  constructor(/** @type {number} */ most, /** @type {number} */ everyMs) { this.most = most; this.everyMs = everyMs; this.has = most; this.at = 0; }
  take(/** @type {number} */ now) {
    this.has = Math.min(this.most, this.has + Math.max(0, now - this.at) / this.everyMs);
    this.at = now;
    if (this.has < 1) return false;
    this.has -= 1;
    return true;
  }
}

/**
 * @typedef {{ endpoint: string; p256dh: string; auth: string; expiresAt: number; wakers: [string, 0 | 1][] }} Saved
 * @typedef {Saved & { messages: Bucket; calls: Bucket }} Device
 * @typedef {{ device: string; paused: boolean; last: number; messages: Bucket; calls: Bucket }} Waker
 */
export class PushRegistry {
  /**
   * @param {{ publicKey: string; privateKey: string; subject: string; ttlDays: number; dir: string; maxDevices?: number; againMs?: number }} opts
   * @param {typeof fetch} [fetchImpl]
   * @param {() => number} [clock]
   */
  constructor(opts, fetchImpl = fetch, clock = Date.now) {
    this.opts = opts;
    this.fetch = fetchImpl;
    this.clock = clock;
    /** @type {Map<string, Device>} by the hash of the device's secret */
    this.devices = new Map();
    /** @type {Map<string, Waker>} by the hash of the token */
    this.wakers = new Map();
    /** @type {Set<Promise<unknown>>} pushes on their way */
    this.going = new Set();
    this.ready = this.load();
  }

  async load() {
    if (!this.opts.dir) return;
    for (const name of await fs.readdir(this.opts.dir).catch(() => /** @type {string[]} */ ([]))) {
      const key = /^([0-9a-f]{64})\.json$/.exec(name)?.[1];
      if (!key) continue;
      try {
        const s = /** @type {Saved} */ (JSON.parse(await fs.readFile(path.join(this.opts.dir, name), 'utf8')));
        if (s.expiresAt > this.clock() && isPushEndpoint(s.endpoint) && Array.isArray(s.wakers)) this.hold(key, s);
      } catch { /* cut while it was written: the device sends it again */ }
    }
  }
  /** One file for each device: writing one does not write the rest. */
  async keep(/** @type {string} */ key) {
    if (!this.opts.dir) return;
    const d = this.devices.get(key), file = path.join(this.opts.dir, `${key}.json`);
    if (!d) { await fs.rm(file, { force: true }); return; }
    const part = `${file}.${randomBytes(4).toString('hex')}`;
    await fs.writeFile(part, JSON.stringify({ endpoint: d.endpoint, p256dh: d.p256dh, auth: d.auth, expiresAt: d.expiresAt, wakers: d.wakers }), { mode: 0o600 });
    await fs.rename(part, file);
  }

  hold(/** @type {string} */ key, /** @type {Saved} */ s) {
    const before = this.devices.get(key);
    /** @type {[string, 0 | 1][]} */
    const wakers = [];
    const kept = new Set(s.wakers.map(([id]) => id));
    for (const [id] of before?.wakers ?? []) if (!kept.has(id)) this.wakers.delete(id);
    for (const [id, paused] of s.wakers) {
      const w = this.wakers.get(id);
      if (w && w.device !== key) continue; // of another device: it stays there
      if (w) w.paused = Boolean(paused);
      else this.wakers.set(id, { device: key, paused: Boolean(paused), last: -Infinity, messages: new Bucket(10, 6_000), calls: new Bucket(3, 20_000) });
      wakers.push([id, paused ? 1 : 0]);
    }
    this.devices.set(key, { ...s, wakers, messages: before?.messages ?? new Bucket(20, 3_000), calls: before?.calls ?? new Bucket(6, 10_000) });
  }
  drop(/** @type {string} */ key) {
    const d = this.devices.get(key);
    if (!d) return false;
    for (const [id] of d.wakers) this.wakers.delete(id);
    return this.devices.delete(key);
  }

  /**
   * All of a device: where it is and who may wake it. What it had before is gone.
   * @returns {Promise<{ status: number; body: Record<string, unknown> }>}
   */
  async put(/** @type {any} */ input) {
    await this.ready;
    const { secret, endpoint, p256dh, auth, wakers } = input ?? {};
    if (typeof secret !== 'string' || !SECRET.test(secret)) return { status: 400, body: { error: 'A secret of 32 bytes is required.' } };
    if (typeof endpoint !== 'string' || endpoint.length > 1024 || !isPushEndpoint(endpoint)) return { status: 400, body: { error: 'A Web Push endpoint of a browser push service is required.' } };
    if (!POINT.test(p256dh) || !AUTH.test(auth)) return { status: 400, body: { error: 'The keys of the subscription are required.' } };
    try { sealPush('', p256dh, auth); } catch { return { status: 400, body: { error: 'The keys of the subscription are required.' } }; }
    if (!Array.isArray(wakers) || wakers.length > MAX_WAKERS || !wakers.every((w) => Array.isArray(w) && w.length === 2 && ID.test(w[0]) && (w[1] === 0 || w[1] === 1))) {
      return { status: 400, body: { error: `Up to ${MAX_WAKERS} wakers, each with its hash and whether it is paused.` } };
    }
    const key = createHash('sha256').update(secret).digest('hex'), first = !this.devices.has(key);
    if (first && this.devices.size >= (this.opts.maxDevices ?? 50_000)) return { status: 507, body: { error: 'This relay is full.' } };
    const expiresAt = this.clock() + this.opts.ttlDays * 86_400_000;
    this.hold(key, { endpoint, p256dh, auth, expiresAt, wakers });
    await this.keep(key);
    return { status: first ? 201 : 200, body: { expiresAt: new Date(expiresAt).toISOString() } };
  }

  async forget(/** @type {unknown} */ secret) {
    await this.ready;
    if (typeof secret !== 'string' || !SECRET.test(secret)) return false;
    const key = createHash('sha256').update(secret).digest('hex'), had = this.drop(key);
    await this.keep(key);
    return had;
  }

  /**
   * Wakes the devices of these tokens. It answers before the push services do, and says only which tokens are no longer of
   * anybody. One that is paused is answered as any other: whoever was muted or blocked does not learn it here.
   * @returns {Promise<{ status: number; body: Record<string, unknown> }>}
   */
  async wake(/** @type {any} */ input) {
    await this.ready;
    const tokens = input?.tokens, kind = input?.kind;
    if (!Array.isArray(tokens) || !tokens.length || tokens.length > 64 || !tokens.every((t) => typeof t === 'string' && TOKEN.test(t)) || (kind !== 'message' && kind !== 'call')) {
      return { status: 400, body: { error: 'Tokens and a kind are required.' } };
    }
    const now = this.clock(), gone = [], woken = new Set();
    for (const token of new Set(tokens)) {
      const w = this.wakers.get(wakerId(token)), d = w && this.devices.get(w.device);
      if (!w || !d || d.expiresAt <= now) { gone.push(token); continue; }
      if (w.paused || woken.has(w.device)) continue;
      // A burst of messages is one alert, and nobody can drain a battery: each waker and each device has its measure.
      if (kind === 'message' && now - w.last < 2_000) continue;
      if (!(kind === 'call' ? w.calls : w.messages).take(now) || !(kind === 'call' ? d.calls : d.messages).take(now)) continue;
      if (kind === 'message') w.last = now;
      woken.add(w.device);
      const going = this.send(w.device, d, kind).catch(() => {}).finally(() => this.going.delete(going));
      this.going.add(going);
    }
    return { status: 202, body: { gone } };
  }

  async send(/** @type {string} */ key, /** @type {Device} */ d, /** @type {'message' | 'call'} */ kind) {
    const body = sealPush(SAYS[kind], d.p256dh, d.auth);
    const post = () => this.fetch(d.endpoint, {
      method: 'POST', body, redirect: 'error', signal: AbortSignal.timeout(10_000),
      headers: {
        Authorization: vapidAuthorization(this.opts, d.endpoint, this.clock()), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', 'Content-Length': String(body.length),
        TTL: String(LASTS[kind]), Urgency: 'high', Topic: kind, // the next of its kind takes its place while the phone is off
      },
    });
    let res = await post().catch(() => null);
    if (!res || res.status >= 500) { await new Promise((r) => setTimeout(r, this.opts.againMs ?? 1_500)); res = await post(); } // once more: it was their bad moment
    await res.body?.cancel?.().catch(() => {});
    if ((res.status === 404 || res.status === 410) && this.devices.get(key)?.endpoint === d.endpoint) { this.drop(key); await this.keep(key); }
  }
  /** Until every push has been answered. For the tests and for stopping. */
  async idle() { while (this.going.size) await Promise.all(this.going); }

  async sweep() {
    await this.ready;
    const now = this.clock();
    let n = 0;
    for (const [key, d] of this.devices) if (d.expiresAt <= now) { this.drop(key); await this.keep(key); n++; }
    return n;
  }
}
