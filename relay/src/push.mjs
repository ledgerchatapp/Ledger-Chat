// @ts-check
/**
 * The push relay: wake-ups for a device whose Ledger Chat is closed, without senders and without content.
 *
 * A device registers its Web Push subscription under a secret of its own, with a list of wakers: one for each chat it wants
 * to hear about. A waker is the hash of a random token. The device gives the token to the people of that chat, only inside
 * their encrypted messages; whoever has it asks for a wake-up with it and nothing else. The relay sends a push that says
 * «a message» or «a call» and which waker it was, always the same length, closed for that browser (RFC 8291). Only the device
 * knows which chat a waker is of. A call has an end: «over» when nobody picked up, «taken» when another device did.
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

/** @typedef {'message' | 'call' | 'group' | 'over' | 'taken' | 'test'} Kind */
/**
 * What a push can be. `k`: how it is written; `lasts`: how long the push service keeps it for a phone that is off (a call is
 * of now; that it was missed can wait); `topic`: what is still waiting there under the same name gives way to it, so a phone
 * that comes back hears of a missed call, and does not ring for it.
 * @type {Record<Kind, { k: string; lasts: number; topic: string }>}
 */
const KINDS = {
  message: { k: 'm', lasts: 3 * 86_400, topic: 'message' },
  call: { k: 'c', lasts: 60, topic: 'call' },
  over: { k: 'o', lasts: 3 * 86_400, topic: 'call' },
  taken: { k: 't', lasts: 60, topic: 'call' },
  group: { k: 'g', lasts: 600, topic: 'group' },
  test: { k: 'x', lasts: 60, topic: 'test' },
};
/** What anybody with a token may ask for. */
const ASKED = new Set(['message', 'call', 'group', 'over', 'taken']);
const NO_WAKER = 'A'.repeat(22), NO_CALL = 'A'.repeat(11);
/**
 * What a push says: its kind, the waker it was asked with and the number of the call. One length for all: its size does not
 * tell a call from a message. A device from before 0.4.0 (`v` 1) gets what it can read, and nothing about the end of a call.
 */
export const saying = (/** @type {Kind} */ kind, waker = NO_WAKER, call = NO_CALL, v = 2) => JSON.stringify(v < 2 ? { k: KINDS[kind].k } : { k: KINDS[kind].k, w: waker, n: call });
/** A call that ended may be said for this long after it rang. */
const RANG_MS = 120_000;
const service = (/** @type {string} */ endpoint) => { const h = new URL(endpoint).hostname; return h.endsWith('apple.com') ? 'apple' : h.endsWith('googleapis.com') ? 'google' : h.endsWith('mozilla.com') ? 'mozilla' : 'windows'; };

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
const SECRET = /^[A-Za-z0-9_-]{43}$/, POINT = /^B[A-Za-z0-9_-]{86}$/, AUTH = /^[A-Za-z0-9_-]{22}$/, ID = /^[A-Za-z0-9_-]{22}$/, TOKEN = /^[A-Za-z0-9_-]{22,64}$/, CALL = /^[A-Za-z0-9_-]{11}$/;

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
  /** How long until there is one more. */
  wait(/** @type {number} */ now) { return Math.max(0, Math.ceil((1 - Math.min(this.most, this.has + Math.max(0, now - this.at) / this.everyMs)) * this.everyMs)); }
}

/**
 * @typedef {0 | 1 | 2} Paused 1: nothing of this chat wakes the device. 2: only its calls do («Do not disturb»).
 * @typedef {{ endpoint: string; p256dh: string; auth: string; expiresAt: number; wakers: [string, Paused][]; v?: number }} Saved
 * @typedef {Saved & { messages: Bucket; calls: Bucket; tests: Bucket; owed?: NodeJS.Timeout; owedTo?: string; tested?: number }} Device
 * @typedef {{ device: string; paused: Paused; last: number; messages: Bucket; calls: Bucket; rang?: { call: string; at: number } }} Waker
 */
export class PushRegistry {
  /**
   * @param {{ publicKey: string; privateKey: string; subject: string; ttlDays: number; dir: string; maxDevices?: number; againMs?: number }} opts
   * @param {typeof fetch} [fetchImpl]
   * @param {() => number} [clock]
   */
  constructor(opts, fetchImpl = fetch, clock = Date.now, warn = (/** @type {string} */ line) => console.warn(line)) {
    this.warn = warn;
    /** @type {Record<string, number>} */
    this.said = {};
    this.opts = opts;
    this.fetch = fetchImpl;
    this.clock = clock;
    /** @type {Map<string, Device>} by the hash of the device's secret */
    this.devices = new Map();
    /** @type {Map<string, Waker>} by the hash of the token */
    this.wakers = new Map();
    /** @type {Set<Promise<unknown>>} pushes on their way */
    this.going = new Set();
    /** What the push services answered: «apple_201», «google_403». How many, and of nobody. @type {Record<string, number>} */
    this.answers = {};
    /** @type {Set<NodeJS.Timeout>} */
    this.later = new Set();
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
    await fs.writeFile(part, JSON.stringify({ endpoint: d.endpoint, p256dh: d.p256dh, auth: d.auth, expiresAt: d.expiresAt, wakers: d.wakers, v: d.v ?? 1 }), { mode: 0o600 });
    await fs.rename(part, file);
  }

  hold(/** @type {string} */ key, /** @type {Saved} */ s) {
    const before = this.devices.get(key);
    /** @type {[string, Paused][]} */
    const wakers = [];
    const kept = new Set(s.wakers.map(([id]) => id));
    for (const [id] of before?.wakers ?? []) if (!kept.has(id)) this.wakers.delete(id);
    for (const [id, paused] of s.wakers) {
      const w = this.wakers.get(id);
      if (w && w.device !== key) continue; // of another device: it stays there
      if (w) w.paused = paused;
      else this.wakers.set(id, { device: key, paused, last: -Infinity, messages: new Bucket(10, 6_000), calls: new Bucket(3, 20_000) });
      wakers.push([id, paused]);
    }
    this.devices.set(key, { ...s, wakers, messages: before?.messages ?? new Bucket(20, 3_000), calls: before?.calls ?? new Bucket(6, 10_000), tests: before?.tests ?? new Bucket(3, 60_000), owed: before?.owed, owedTo: before?.owedTo, tested: before?.tested });
  }
  drop(/** @type {string} */ key) {
    const d = this.devices.get(key);
    if (!d) return false;
    for (const [id] of d.wakers) this.wakers.delete(id);
    if (d.owed) { clearTimeout(d.owed); this.later.delete(d.owed); }
    return this.devices.delete(key);
  }

  /**
   * All of a device: where it is and who may wake it. What it had before is gone.
   * @returns {Promise<{ status: number; body: Record<string, unknown> }>}
   */
  async put(/** @type {any} */ input) {
    await this.ready;
    const { secret, endpoint, p256dh, auth, wakers } = input ?? {}, v = input?.v === 2 ? 2 : 1;
    if (typeof secret !== 'string' || !SECRET.test(secret)) return { status: 400, body: { error: 'A secret of 32 bytes is required.' } };
    if (typeof endpoint !== 'string' || endpoint.length > 1024 || !isPushEndpoint(endpoint)) return { status: 400, body: { error: 'A Web Push endpoint of a browser push service is required.' } };
    if (!POINT.test(p256dh) || !AUTH.test(auth)) return { status: 400, body: { error: 'The keys of the subscription are required.' } };
    try { sealPush('', p256dh, auth); } catch { return { status: 400, body: { error: 'The keys of the subscription are required.' } }; }
    if (!Array.isArray(wakers) || wakers.length > MAX_WAKERS || !wakers.every((w) => Array.isArray(w) && w.length === 2 && ID.test(w[0]) && (w[1] === 0 || w[1] === 1 || w[1] === 2))) {
      return { status: 400, body: { error: `Up to ${MAX_WAKERS} wakers, each with its hash and whether it is paused.` } };
    }
    const key = createHash('sha256').update(secret).digest('hex'), first = !this.devices.has(key);
    if (first && this.devices.size >= (this.opts.maxDevices ?? 50_000)) return { status: 507, body: { error: 'This relay is full.' } };
    const expiresAt = this.clock() + this.opts.ttlDays * 86_400_000;
    this.hold(key, { endpoint, p256dh, auth, expiresAt, wakers, v });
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
   * `call`: the number of the call, which only its two sides know what it is of. Its end reaches only a device it rang on.
   * @returns {Promise<{ status: number; body: Record<string, unknown> }>}
   */
  async wake(/** @type {any} */ input) {
    await this.ready;
    const tokens = input?.tokens, kind = /** @type {Kind} */ (input?.kind), call = input?.call ?? NO_CALL, ends = kind === 'over' || kind === 'taken';
    if (!Array.isArray(tokens) || !tokens.length || tokens.length > 64 || !tokens.every((t) => typeof t === 'string' && TOKEN.test(t)) || !ASKED.has(kind) || typeof call !== 'string' || !CALL.test(call)) {
      return { status: 400, body: { error: 'Tokens and a kind are required.' } };
    }
    const now = this.clock(), gone = [], woken = new Set();
    for (const token of new Set(tokens)) {
      const id = wakerId(token), w = this.wakers.get(id), d = w && this.devices.get(w.device);
      if (!w || !d || d.expiresAt <= now) { gone.push(token); continue; }
      if (w.paused === 1 || (w.paused === 2 && (kind === 'message' || kind === 'group')) || woken.has(w.device)) continue;
      if (ends) {
        // Only of a call that rang there, once, and for a device that knows what it is.
        const rang = w.rang;
        if (!rang || rang.call !== call || now - rang.at > RANG_MS || (d.v ?? 1) < 2) continue;
        w.rang = undefined;
      } else if (kind === 'message') {
        // A burst of messages is one alert, and nobody can drain a battery: each waker and each device has its measure.
        if (now - w.last < 2_000) continue;
        if (!w.messages.take(now) || !d.messages.take(now)) { this.owe(w.device, d, id); continue; }
        w.last = now;
      } else {
        if (kind === 'group' && (d.v ?? 1) < 2) continue;
        if (!w.calls.take(now) || !d.calls.take(now)) continue;
        if (kind === 'call') w.rang = { call, at: now };
      }
      woken.add(w.device);
      this.go(w.device, d, kind, id, call);
    }
    return { status: 202, body: { gone } };
  }

  /** The last message of a flood is told too, once, as soon as its measure lets it. */
  owe(/** @type {string} */ key, /** @type {Device} */ d, /** @type {string} */ id) {
    const w = this.wakers.get(id);
    d.owedTo = id;
    if (d.owed || !w) return;
    const now = this.clock(), t = setTimeout(() => {
      this.later.delete(t);
      const at = this.devices.get(key), to = at?.owedTo ?? '', still = this.wakers.get(to);
      if (!at) return;
      at.owed = undefined;
      if (!still || still.device !== key || still.paused || !still.messages.take(this.clock()) || !at.messages.take(this.clock())) return;
      still.last = this.clock();
      this.go(key, at, 'message', to);
    }, Math.max(w.messages.wait(now), d.messages.wait(now)) + 50);
    t.unref?.();
    d.owed = t;
    this.later.add(t);
  }

  /**
   * A push for the device itself, in a moment, to see that it arrives with the phone locked. `look`: how the last one went,
   * as the push service answered it (201 is «taken», not «seen»).
   * @returns {Promise<{ status: number; body: Record<string, unknown> }>}
   */
  async test(/** @type {any} */ input) {
    await this.ready;
    const { secret, look } = input ?? {};
    const key = typeof secret === 'string' && SECRET.test(secret) ? createHash('sha256').update(secret).digest('hex') : '', d = this.devices.get(key);
    if (!d) return { status: 404, body: { error: 'This relay does not know this device.' } };
    if (look === true) return { status: 200, body: { answer: d.tested ?? null } };
    if (!d.tests.take(this.clock())) return { status: 429, body: { error: 'Too many tests. Wait a minute.' } };
    const wait = Number.isInteger(input?.wait) ? Math.min(15, Math.max(0, input.wait)) : 10;
    d.tested = undefined;
    const t = setTimeout(() => { this.later.delete(t); const at = this.devices.get(key); if (at) this.go(key, at, 'test'); }, wait * 1_000);
    t.unref?.();
    this.later.add(t);
    return { status: 202, body: { wait } };
  }

  go(/** @type {string} */ key, /** @type {Device} */ d, /** @type {Kind} */ kind, waker = NO_WAKER, call = NO_CALL) {
    const going = this.send(key, d, kind, waker, call).catch(() => {}).finally(() => this.going.delete(going));
    this.going.add(going);
  }

  async send(/** @type {string} */ key, /** @type {Device} */ d, /** @type {Kind} */ kind, waker = NO_WAKER, call = NO_CALL) {
    const { lasts, topic } = KINDS[kind], where = service(d.endpoint), started = this.clock();
    const body = sealPush(saying(kind, waker, call, d.v ?? 1), d.p256dh, d.auth);
    const post = () => this.fetch(d.endpoint, {
      method: 'POST', body, redirect: 'error', signal: AbortSignal.timeout(10_000),
      headers: {
        Authorization: vapidAuthorization(this.opts, d.endpoint, this.clock()), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', 'Content-Length': String(body.length),
        TTL: String(lasts), Urgency: 'high', Topic: topic, // the next of its kind takes its place while the phone is off
      },
    });
    /** @type {Response | null} */
    let res = null;
    // Their bad moment is asked again, as long as it is of any use: a call, for a few seconds.
    for (let n = 0; n < 4; n++) {
      res = await post().catch(() => null);
      const said = `${where}_${res ? res.status : 'none'}`;
      this.answers[said] = (this.answers[said] ?? 0) + 1;
      if (kind === 'test') d.tested = res ? res.status : 0;
      if (res && res.status < 500 && res.status !== 429) break;
      const asks = Number(res?.headers?.get?.('retry-after')), again = Math.max((this.opts.againMs ?? 1_500) * 2 ** n, Number.isFinite(asks) ? asks * 1_000 : 0);
      await res?.body?.cancel?.().catch(() => {});
      if (n === 3 || this.clock() - started + again > (kind === 'message' || kind === 'over' ? 60_000 : 8_000)) break;
      await new Promise((r) => setTimeout(r, again));
    }
    await res?.body?.cancel?.().catch(() => {});
    if (!res) return;
    if ((res.status === 404 || res.status === 410) && this.devices.get(key)?.endpoint === d.endpoint) { this.drop(key); await this.keep(key); }
    // Anything else that is not a yes is of ours and not of that phone: said once a minute, with no address and no token.
    else if (res.status >= 400 && started - (this.said[where] ?? -Infinity) > 60_000) { this.said[where] = started; this.warn(`[relay] ${where} refused a notification: ${res.status}`); }
  }
  /** Until every push has been answered. For the tests and for stopping. */
  stop() { for (const t of this.later) clearTimeout(t); this.later.clear(); }
  async idle() { while (this.going.size) await Promise.all(this.going); }

  async sweep() {
    await this.ready;
    const now = this.clock();
    let n = 0;
    for (const [key, d] of this.devices) if (d.expiresAt <= now) { this.drop(key); await this.keep(key); n++; }
    return n;
  }
}
