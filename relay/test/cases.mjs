// @ts-check
/**
 * The relay's test cases, written once with node:assert. They run standalone with
 * `npm test` in relay/ and in the repository's suite through test/unit/relay/relay.test.ts.
 * Keys and secrets here are generated for the test and thrown away.
 */
import assert from 'node:assert/strict';
import { createDecipheriv, createECDH, createHash, generateKeyPairSync, hkdfSync, randomBytes, verify } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { readConfig, capabilities, pushNeeds } from '../src/config.mjs';
import { turnCredentials, verifyTurnCredential } from '../src/turn.mjs';
import { BlobStore, looksLikePlaintext } from '../src/blobs.mjs';
import { PeerHub } from '../src/signalling.mjs';
import { PushRegistry, isPushEndpoint, ownVapid, saying, vapidAuthorization, wakerId } from '../src/push.mjs';
import { createRelay, line, RateLimiter } from '../src/server.mjs';

const sha = (/** @type {Uint8Array} */ b) => createHash('sha256').update(b).digest('hex');
const tmp = () => mkdtempSync(path.join(tmpdir(), 'relay-test-'));
const blobOpts = (dir = tmp()) => ({ dir, maxBytes: 1024 * 1024, defaultTtlSeconds: 3600, maxTtlSeconds: 7200, quotaBytes: 4 * 1024 * 1024 });

/** A fake socket that records what it was sent. */
function sock() {
  /** @type {any[]} */
  const sent = [];
  return { sent, closed: /** @type {number | null} */ (null), send(/** @type {string} */ d) { sent.push(JSON.parse(d)); }, close(/** @type {number} */ c) { this.closed = c ?? 1000; } };
}

function vapidKeys() {
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const pub = /** @type {any} */ (publicKey.export({ format: 'jwk' }));
  const priv = /** @type {any} */ (privateKey.export({ format: 'jwk' }));
  const raw = Buffer.concat([Buffer.from([4]), Buffer.from(pub.x, 'base64url'), Buffer.from(pub.y, 'base64url')]);
  return { publicKey: raw.toString('base64url'), privateKey: priv.d, subject: 'https://relay.example', keyObject: publicKey };
}

/** A browser with its keys, and a registry whose pushes are kept instead of sent. */
function pushLab(/** @type {{ dir?: string; maxDevices?: number; registry?: PushRegistry }} */ o = {}) {
  const ecdh = createECDH('prime256v1'), pub = ecdh.generateKeys(), authSecret = randomBytes(16);
  const phone = {
    endpoint: `https://fcm.googleapis.com/fcm/send/${randomBytes(6).toString('hex')}`, p256dh: pub.toString('base64url'), auth: authSecret.toString('base64url'),
    /** RFC 8291 from the side of the browser. */
    open(/** @type {Buffer} */ b) {
      const salt = b.subarray(0, 16), theirs = b.subarray(21, 21 + b[20]), sealed = b.subarray(21 + b[20]);
      const h = (/** @type {Uint8Array} */ ikm, /** @type {Uint8Array} */ sa, /** @type {Uint8Array | string} */ info, /** @type {number} */ n) => Buffer.from(hkdfSync('sha256', ikm, sa, info, n));
      const ikm = h(ecdh.computeSecret(theirs), authSecret, Buffer.concat([Buffer.from('WebPush: info\0'), pub, theirs]), 32);
      const d = createDecipheriv('aes-128-gcm', h(ikm, salt, 'Content-Encoding: aes128gcm\0', 16), h(ikm, salt, 'Content-Encoding: nonce\0', 12));
      d.setAuthTag(sealed.subarray(-16));
      const text = Buffer.concat([d.update(sealed.subarray(0, -16)), d.final()]);
      assert.equal(text.at(-1), 2);
      return text.subarray(0, -1).toString();
    },
  };
  /** @type {any[]} */
  const calls = [], said = /** @type {string[]} */ ([]);
  const clock = { now: 1_000_000 }, answer = /** @type {{ status: number; then?: number; headers?: Headers }} */ ({ status: 201 }), secret = randomBytes(32).toString('base64url'), token = randomBytes(16).toString('base64url');
  const reg = o.registry ?? new PushRegistry({ ...vapidKeys(), subject: 'https://relay.example', ttlDays: 30, dir: o.dir ?? '', maxDevices: o.maxDevices, againMs: 1 }, /** @type {any} */ (async (/** @type {string} */ url, /** @type {any} */ init) => { calls.push({ url, init }); const status = answer.status; if (answer.then) { answer.status = answer.then; answer.then = undefined; } return { status, headers: answer.headers }; }), () => clock.now, (line) => { said.push(line); });
  const put = (/** @type {object} */ more) => reg.put({ secret, endpoint: phone.endpoint, p256dh: phone.p256dh, auth: phone.auth, v: 2, ...more });
  return { said, reg, calls, clock, answer, secret, token, phone, put };
}

/** @type {{ name: string; fn: () => Promise<void> | void }[]} */
export const CASES = [
  {
    name: 'config: a bare relay offers signalling only, and reads tokens as token access',
    fn() {
      const c = readConfig({});
      assert.deepEqual(capabilities(c), { turn: false, signalling: true, blobs: false, push: false });
      assert.equal(c.access, 'open');
      assert.equal(readConfig({ RELAY_ACCESS_TOKENS: 'a,b' }).access, 'token');
      assert.deepEqual(readConfig({ RELAY_ALLOWED_ORIGINS: 'https://a.example, https://b.example' }).allowedOrigins, ['https://a.example', 'https://b.example']);
    },
  },
  {
    name: 'turn: credentials expire, carry no identity and verify the way coturn checks them',
    fn() {
      const now = Date.UTC(2026, 10, 21);
      const c = turnCredentials({ secret: 's3cret', urls: ['turn:relay.example:3478'], ttlSeconds: 600 }, now);
      assert.ok(c);
      const { username, credential } = c.iceServers[0];
      assert.match(username, /^\d+:[A-Za-z0-9_-]+$/);
      assert.equal(Number(username.split(':')[0]), now / 1000 + 600);
      assert.ok(verifyTurnCredential('s3cret', username, credential, now));
      assert.ok(!verifyTurnCredential('other', username, credential, now));
      assert.ok(!verifyTurnCredential('s3cret', username, credential, now + 601_000));
      assert.equal(turnCredentials({ secret: '', urls: [], ttlSeconds: 600 }), null);
    },
  },
  {
    name: 'blobs: ciphertext round-trips by its hash; wrong hash and plaintext are refused',
    async fn() {
      const store = new BlobStore(blobOpts());
      const bytes = randomBytes(4096);
      const put = await store.put(sha(bytes), bytes);
      assert.equal(put.status, 201);
      assert.equal(typeof put.body.deleteToken, 'string');
      assert.deepEqual(Buffer.from(/** @type {Uint8Array} */ (await store.get(sha(bytes)))), bytes);
      assert.equal((await store.put(sha(bytes), bytes)).status, 200, 'same bytes twice is idempotent');
      const other = randomBytes(64);
      assert.equal((await store.put(sha(bytes), other)).status, 422);
      const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), randomBytes(100)]);
      assert.equal((await store.put(sha(png), png)).status, 422);
      assert.ok(looksLikePlaintext(Buffer.from('{"hello": "this is a json document that is clearly not encrypted at all, plain text"}')));
      assert.ok(!looksLikePlaintext(randomBytes(2048)));
      assert.equal((await store.put('ABC', bytes)).status, 400);
    },
  },
  {
    name: 'blobs: expiry, delete tokens, size and quota',
    async fn() {
      let now = 1_000_000;
      const store = new BlobStore({ ...blobOpts(), quotaBytes: 6000 }, () => now);
      const a = randomBytes(4000);
      const put = await store.put(sha(a), a, 120);
      assert.equal(put.status, 201);
      const b = randomBytes(4000);
      assert.equal((await store.put(sha(b), b)).status, 507, 'quota');
      assert.equal(await store.delete(sha(a), 'wrong'), false);
      assert.equal(await store.delete(sha(a), String(put.body.deleteToken)), true);
      assert.equal(await store.get(sha(a)), null);
      const c = randomBytes(1000);
      await store.put(sha(c), c, 60);
      now += 61_000;
      assert.equal(await store.get(sha(c)), null, 'expired');
      assert.equal(await store.sweep(), 0, 'already removed on read');
      const big = randomBytes(2 * 1024 * 1024);
      assert.equal((await new BlobStore(blobOpts()).put(sha(big), big)).status, 413);
    },
  },
  {
    name: 'signalling: wrong key and missing id are refused; a taken id needs its token',
    fn() {
      const hub = new PeerHub({ key: 'peerjs', expireMs: 5000, aliveMs: 60000, maxClients: 10 });
      const s1 = sock();
      assert.equal(hub.connect(s1, { key: 'nope', id: 'a', token: 't' }), false);
      assert.deepEqual(s1.sent[0], { type: 'ERROR', payload: { msg: 'Invalid key provided' } });
      const s2 = sock();
      assert.equal(hub.connect(s2, { key: 'peerjs', id: '', token: 't' }), false);
      const a = sock();
      assert.equal(hub.connect(a, { key: 'peerjs', id: 'alice', token: 't1' }), true);
      assert.deepEqual(a.sent[0], { type: 'OPEN' });
      const thief = sock();
      assert.equal(hub.connect(thief, { key: 'peerjs', id: 'alice', token: 'other' }), false);
      assert.equal(thief.sent[0].type, 'ID-TAKEN');
      const again = sock();
      assert.equal(hub.connect(again, { key: 'peerjs', id: 'alice', token: 't1' }), true, 'reconnect with the same token');
      assert.equal(a.closed, 1000);
    },
  },
  {
    name: 'signalling: forwards with src set, queues for a peer not yet here, expires to the sender',
    fn() {
      let now = 0;
      const hub = new PeerHub({ key: 'peerjs', expireMs: 5000, aliveMs: 60000, maxClients: 10 }, () => now);
      const a = sock();
      const b = sock();
      hub.connect(a, { key: 'peerjs', id: 'alice', token: 't' });
      hub.connect(b, { key: 'peerjs', id: 'bob', token: 't' });
      assert.equal(hub.message('alice', JSON.stringify({ type: 'OFFER', dst: 'bob', src: 'forged', payload: { sdp: 'x' } })), true);
      assert.deepEqual(b.sent.at(-1), { type: 'OFFER', src: 'alice', dst: 'bob', payload: { sdp: 'x' } });
      assert.equal(hub.message('alice', JSON.stringify({ type: 'HEARTBEAT' })), true);
      assert.equal(hub.message('alice', JSON.stringify({ type: 'NOT-A-TYPE', dst: 'bob' })), false);
      hub.message('alice', JSON.stringify({ type: 'CANDIDATE', dst: 'carol', payload: {} }));
      const c = sock();
      now = 1000;
      hub.connect(c, { key: 'peerjs', id: 'carol', token: 't' });
      assert.deepEqual(c.sent.map((m) => m.type), ['OPEN', 'CANDIDATE'], 'queued message delivered on connect');
      hub.message('alice', JSON.stringify({ type: 'OFFER', dst: 'dave', payload: {} }));
      now = 7000;
      hub.tick();
      assert.deepEqual(a.sent.at(-1), { type: 'EXPIRE', src: 'dave', dst: 'alice' });
      now = 70_000;
      hub.tick();
      assert.equal(hub.stats().peers, 0, 'silent clients are dropped');
    },
  },
  {
    name: 'signalling: a page left in the background stays, a phone that is gone does not',
    fn() {
      let now = 0;
      const hub = new PeerHub({ key: 'peerjs', expireMs: 5000, aliveMs: 60000, maxClients: 10 }, () => now);
      const hidden = Object.assign(sock(), { ping() { hub.alive('hidden', hidden); } }); // the browser answers, the page does not
      const gone = Object.assign(sock(), { pings: 0, ping() { gone.pings += 1; } });
      hub.connect(hidden, { key: 'peerjs', id: 'hidden', token: 't' });
      hub.connect(gone, { key: 'peerjs', id: 'gone', token: 't' });
      for (now = 1000; now <= 180_000; now += 1000) hub.tick();
      assert.deepEqual([...hub.clients.keys()], ['hidden']);
      assert.equal(gone.pings, 2, 'asked every 25 s until its minute was over');
    },
  },
  {
    name: 'signalling: one address cannot take every place, and gives them back when it leaves',
    fn() {
      const hub = new PeerHub({ key: 'peerjs', expireMs: 5000, aliveMs: 60000, maxClients: 200 });
      const join = (/** @type {string} */ id, /** @type {string} */ from) => { const s = sock(); return hub.connect(s, { key: 'peerjs', id, token: 't' }, from) ? s : null; };
      const mine = Array.from({ length: 10 }, (_, i) => join(`a${i}`, '1.1.1.1'));
      assert.ok(mine.every(Boolean));
      assert.equal(join('a10', '1.1.1.1'), null, 'one place in twenty');
      assert.ok(join('b0', '2.2.2.2'), 'others still come in');
      assert.ok(join('a0', '1.1.1.1'), 'someone already in comes back');
      hub.disconnect('a1', /** @type {any} */ (mine[1]));
      assert.ok(join('a11', '1.1.1.1'), 'a place given back');
      hub.message('a2', JSON.stringify({ type: 'LEAVE' }));
      assert.equal(mine[2]?.closed, 1000, 'whoever leaves does not keep the socket');
      assert.ok(join('a12', '1.1.1.1'));
      for (const id of [...hub.clients.keys()]) hub.forget(id);
      assert.equal(hub.from.size, 0);
    },
  },
  {
    name: 'signalling: a socket that lost its id does not speak for the next one who has it',
    fn() {
      const hub = new PeerHub({ key: 'peerjs', expireMs: 5000, aliveMs: 60000, maxClients: 200 });
      const [old, now, bob] = [sock(), sock(), sock()];
      hub.connect(old, { key: 'peerjs', id: 'alice', token: 't1' });
      hub.message('alice', JSON.stringify({ type: 'LEAVE' }), old);
      hub.connect(now, { key: 'peerjs', id: 'alice', token: 't2' });
      hub.connect(bob, { key: 'peerjs', id: 'bob', token: 't3' });
      assert.equal(hub.message('alice', JSON.stringify({ type: 'OFFER', dst: 'bob', payload: {} }), old), false);
      assert.equal(bob.sent.some((m) => m.type === 'OFFER'), false);
      assert.equal(hub.message('alice', JSON.stringify({ type: 'OFFER', dst: 'bob', payload: {} }), now), true);
    },
  },
  {
    name: 'server: a thousand people of one mobile operator come back in the same minute',
    async fn() {
      let WebSocket;
      try { ({ WebSocket } = await import('ws')); } catch { return; }
      const relay = createRelay(readConfig({}));
      assert.equal(await relay.attachSignalling(), true);
      await new Promise((r) => relay.server.listen(0, () => r(undefined)));
      const port = /** @type {any} */ (relay.server.address()).port;
      const join = (/** @type {number} */ i) => new Promise((ok) => {
        const ws = new WebSocket(`ws://127.0.0.1:${port}/peerjs/peerjs?key=peerjs&id=p${i}&token=t`);
        ws.on('message', () => ok(true)); ws.on('error', () => ok(false));
      });
      try {
        let inside = 0;
        for (let i = 0; i < 1000; i += 50) inside += (await Promise.all(Array.from({ length: 50 }, (_, k) => join(i + k)))).filter(Boolean).length;
        assert.equal(inside, 1000);
      } finally { await relay.close(); }
    },
  },
  {
    name: 'push: only browser push services, and a VAPID signature that verifies',
    fn() {
      assert.ok(isPushEndpoint('https://fcm.googleapis.com/fcm/send/abc'));
      assert.ok(isPushEndpoint('https://web.push.apple.com/QABC'));
      assert.ok(!isPushEndpoint('http://fcm.googleapis.com/x'));
      assert.ok(!isPushEndpoint('https://evil.example/fcm.googleapis.com'));
      assert.ok(!isPushEndpoint('https://169.254.169.254/latest'));
      const keys = vapidKeys();
      const auth = vapidAuthorization(keys, 'https://fcm.googleapis.com/fcm/send/abc', 1_000_000);
      const m = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(auth);
      assert.ok(m);
      const claims = JSON.parse(Buffer.from(m[2], 'base64url').toString());
      assert.equal(claims.aud, 'https://fcm.googleapis.com');
      assert.ok(verify('sha256', Buffer.from(`${m[1]}.${m[2]}`), { key: keys.keyObject, dsaEncoding: 'ieee-p1363' }, Buffer.from(m[3], 'base64url')));
    },
  },
  {
    name: 'push: a browser opens what the relay sends, a call and a message weigh the same, and neither says who',
    async fn() {
      const { reg, calls, phone, token, put } = pushLab();
      assert.equal((await put({ wakers: [[wakerId(token), 0]] })).status, 201);
      assert.deepEqual(await reg.wake({ tokens: [token], kind: 'message' }), { status: 202, body: { gone: [] } });
      assert.equal((await reg.wake({ tokens: [token], kind: 'call' })).status, 202);
      await reg.idle();
      const w = wakerId(token), none = 'A'.repeat(11);
      assert.deepEqual(calls.map((c) => phone.open(c.init.body)), [`{"k":"m","w":"${w}","n":"${none}"}`, `{"k":"c","w":"${w}","n":"${none}"}`]);
      assert.equal(calls[0].init.body.length, calls[1].init.body.length);
      assert.deepEqual(calls.map((c) => [c.url, c.init.headers.TTL, c.init.headers.Urgency, c.init.headers.Topic]), [[phone.endpoint, '259200', 'high', 'message'], [phone.endpoint, '60', 'high', 'call']]);
      assert.ok(!JSON.stringify(calls.map((c) => c.init.headers)).includes(token));
    },
  },
  {
    name: 'push: muted, gone and unknown; whoever is muted is not told',
    async fn() {
      const { reg, calls, token, put } = pushLab();
      const other = randomBytes(16).toString('base64url');
      await put({ wakers: [[wakerId(token), 1], [wakerId(other), 0]] });
      const muted = await reg.wake({ tokens: [token], kind: 'message' }), heard = await reg.wake({ tokens: [other], kind: 'message' });
      assert.deepEqual(muted, heard);
      await reg.idle();
      assert.equal(calls.length, 1);
      // The list is the whole of it: what is not on it any more is nobody.
      await put({ wakers: [[wakerId(token), 0]] });
      assert.deepEqual((await reg.wake({ tokens: [other, 'x'.repeat(22)], kind: 'message' })).body, { gone: [other, 'x'.repeat(22)] });
      assert.deepEqual((await reg.wake({ tokens: [token], kind: 'message' })).body, { gone: [] });
    },
  },
  {
    name: 'push: «Do not disturb» rests the messages of a chat and not its calls; muted rests both',
    async fn() {
      const { reg, calls, phone, token, put } = pushLab(), n = 'callnumber1';
      const heard = async (/** @type {0 | 1 | 2} */ paused) => {
        calls.length = 0; await put({ wakers: [[wakerId(token), paused]] });
        for (const kind of ['message', 'group', 'call', 'over']) await reg.wake({ tokens: [token], kind, call: n });
        await reg.idle();
        return calls.map((c) => JSON.parse(phone.open(c.init.body)).k).join('');
      };
      assert.equal(await heard(0), 'mgco');
      assert.equal(await heard(1), '');
      assert.equal(await heard(2), 'co');
      reg.stop();
    },
  },
  {
    name: 'push: a burst is one alert, a flood ends, and a call still rings',
    async fn() {
      const { reg, calls, token, put, clock } = pushLab();
      await put({ wakers: [[wakerId(token), 0]] });
      for (let i = 0; i < 5; i++) await reg.wake({ tokens: [token], kind: 'message' });
      await reg.idle();
      assert.equal(calls.length, 1);
      for (let i = 0; i < 100; i++) { clock.now += 2_000; await reg.wake({ tokens: [token], kind: 'message' }); } // 200 s without a rest
      await reg.idle();
      assert.ok(calls.length > 20 && calls.length < 50, String(calls.length));
      reg.stop();
      const before = calls.length;
      await reg.wake({ tokens: [token], kind: 'call' });
      await reg.idle();
      assert.equal(calls.length, before + 1);
    },
  },
  {
    name: 'push: a subscription that ended is forgotten, a bad moment of the push service is tried again',
    async fn() {
      const { reg, calls, token, put, clock, answer } = pushLab();
      await put({ wakers: [[wakerId(token), 0]] });
      answer.status = 503;
      await reg.wake({ tokens: [token], kind: 'message' }); await reg.idle();
      assert.equal(calls.length, 4, 'four times, and no more');
      clock.now += 5_000; answer.status = 429; answer.then = 201; answer.headers = new Headers({ 'retry-after': '0' });
      await reg.wake({ tokens: [token], kind: 'message' }); await reg.idle();
      assert.equal(calls.length, 6, '«too many» is asked again too');
      clock.now += 5_000; answer.status = 429; answer.headers = new Headers({ 'retry-after': '30' });
      await reg.wake({ tokens: [token], kind: 'call' }); await reg.idle();
      assert.equal(calls.length, 7, 'a call that would come in half a minute is of no use');
      clock.now += 5_000; answer.status = 410;
      assert.deepEqual((await reg.wake({ tokens: [token], kind: 'message' })).body, { gone: [] });
      await reg.idle();
      assert.deepEqual((await reg.wake({ tokens: [token], kind: 'message' })).body, { gone: [token] });
      assert.equal(reg.wakers.size, 0);
    },
  },
  {
    name: 'push: a call has an end: its own, once, and only where it rang',
    async fn() {
      const { reg, calls, phone, token, put, clock } = pushLab();
      const one = 'callnumber1', two = 'callnumber2', other = randomBytes(16).toString('base64url');
      const says = () => calls.map((c) => { const p = JSON.parse(phone.open(c.init.body)); return [p.k, p.n]; });
      await put({ wakers: [[wakerId(token), 0], [wakerId(other), 0]] });
      // Nobody rang: there is nothing to end.
      await reg.wake({ tokens: [token], kind: 'over', call: one }); await reg.idle();
      assert.equal(calls.length, 0);
      await reg.wake({ tokens: [token], kind: 'call', call: one }); await reg.idle();
      // Another person of this phone, or another call: not theirs to end.
      await reg.wake({ tokens: [other], kind: 'over', call: one });
      await reg.wake({ tokens: [token], kind: 'over', call: two }); await reg.idle();
      assert.deepEqual(says(), [['c', one]]);
      await reg.wake({ tokens: [token], kind: 'over', call: one });
      await reg.wake({ tokens: [token], kind: 'over', call: one }); await reg.idle();
      assert.deepEqual(says(), [['c', one], ['o', one]]);
      assert.deepEqual([calls[1].init.headers.TTL, calls[1].init.headers.Topic], ['259200', 'call'], 'it takes the place of the call that a phone without network never got');
      assert.equal(calls[1].init.body.length, calls[0].init.body.length);
      await reg.wake({ tokens: [token], kind: 'call', call: two });
      await reg.wake({ tokens: [token], kind: 'taken', call: two }); await reg.idle();
      assert.deepEqual(says().slice(2), [['c', two], ['t', two]]);
      clock.now += 60_000;
      await reg.wake({ tokens: [token], kind: 'call', call: one }); clock.now += 120_001;
      await reg.wake({ tokens: [token], kind: 'over', call: one }); await reg.idle();
      assert.equal(calls.length, 5, 'two minutes later it is no news');
      // Muted meanwhile: neither the ring nor its end.
      await put({ wakers: [[wakerId(token), 1]] });
      await reg.wake({ tokens: [token], kind: 'call', call: two }); await reg.wake({ tokens: [token], kind: 'over', call: two }); await reg.idle();
      assert.equal(calls.length, 5);
    },
  },
  {
    name: 'push: every kind weighs the same, and a device from before gets only what it can read',
    async fn() {
      const w = wakerId('x'), n = 'callnumber1';
      assert.equal(new Set(/** @type {const} */ (['message', 'call', 'group', 'over', 'taken', 'test']).map((k) => saying(k, w, n).length)).size, 1);
      const { reg, calls, phone, token, put } = pushLab();
      await put({ v: undefined, wakers: [[wakerId(token), 0]] });
      for (const kind of ['message', 'call', 'over', 'group']) await reg.wake({ tokens: [token], kind, call: n });
      await reg.idle();
      assert.deepEqual(calls.map((c) => phone.open(c.init.body)), ['{"k":"m"}', '{"k":"c"}'], '«over» would have been read as a new message');
    },
  },
  {
    name: 'push: after a flood the last message is told too, once, and of whoever wrote it',
    async fn() {
      const { reg, calls, phone, token, put, clock } = pushLab();
      const last = randomBytes(16).toString('base64url');
      await put({ wakers: [[wakerId(token), 0], [wakerId(last), 0]] });
      for (const b of [reg.wakers.get(wakerId(token)), reg.wakers.get(wakerId(last)), ...reg.devices.values()]) { if (b) { b.messages.most = 1; b.messages.has = 1; b.messages.everyMs = 20; b.messages.at = clock.now; } }
      await reg.wake({ tokens: [token], kind: 'message' }); clock.now += 2_000;
      for (const d of reg.devices.values()) { d.messages.has = 0; d.messages.at = clock.now; }
      await reg.wake({ tokens: [token], kind: 'message' }); await reg.wake({ tokens: [last], kind: 'message' });
      await reg.idle(); assert.equal(calls.length, 1);
      clock.now += 1_000; await new Promise((r) => setTimeout(r, 150)); await reg.idle();
      assert.deepEqual(calls.map((c) => JSON.parse(phone.open(c.init.body)).w), [wakerId(token), wakerId(last)]);
      await new Promise((r) => setTimeout(r, 120)); assert.equal(calls.length, 2);
    },
  },
  {
    name: 'push: a no of Apple or Google is counted and said, with nothing of anybody',
    async fn() {
      const { reg, calls, token, put, answer, phone, said, clock } = pushLab();
      await put({ endpoint: 'https://web.push.apple.com/QSECRET', wakers: [[wakerId(token), 0]] });
      answer.status = 403;
      await reg.wake({ tokens: [token], kind: 'message' }); clock.now += 3_000; await reg.wake({ tokens: [token], kind: 'message' }); await reg.idle();
      assert.equal(calls.length, 2, 'a no is not asked again');
      assert.deepEqual(reg.answers, { apple_403: 2 });
      assert.deepEqual(said, ['[relay] apple refused a notification: 403'], 'once a minute');
      assert.ok(!said.join().includes('QSECRET') && !said.join().includes(token));
      assert.equal(reg.devices.size, 1, 'it is our fault, and not of that phone');
      void phone;
    },
  },
  {
    name: 'push: a device tries its own alert, and nobody tries it for them',
    async fn() {
      const { reg, calls, phone, secret, token, put, answer } = pushLab();
      assert.equal((await reg.test({ secret })).status, 404);
      await put({ wakers: [[wakerId(token), 1]] });
      for (const bad of [null, {}, { secret: 'x' }, { secret: randomBytes(32).toString('base64url') }]) assert.equal((await reg.test(bad)).status, 404);
      assert.deepEqual(await reg.test({ secret, wait: 0 }), { status: 202, body: { wait: 0 } });
      assert.deepEqual((await reg.test({ secret, look: true })).body, { answer: null });
      await new Promise((r) => setTimeout(r, 20)); await reg.idle();
      assert.equal(JSON.parse(phone.open(calls[0].init.body)).k, 'x');
      assert.deepEqual((await reg.test({ secret, look: true })).body, { answer: 201 });
      answer.status = 403; await reg.test({ secret, wait: 0 }); await new Promise((r) => setTimeout(r, 20)); await reg.idle();
      assert.deepEqual((await reg.test({ secret, look: true })).body, { answer: 403 });
      assert.equal((await reg.test({ secret, wait: 99 })).body.wait, 15);
      assert.equal((await reg.test({ secret })).status, 429);
      reg.stop();
    },
  },
  {
    name: 'push: survives a restart, a device is its secret, and nobody takes the waker of another',
    async fn() {
      const dir = tmp();
      const { reg, token, put, secret } = pushLab({ dir });
      await put({ wakers: [[wakerId(token), 0]] });
      const thief = pushLab({ registry: reg });
      assert.equal((await thief.put({ wakers: [[wakerId(token), 1]] })).status, 201);
      assert.equal(reg.wakers.get(wakerId(token))?.paused, 0);
      const files = readdirSync(dir).map((f) => readFileSync(path.join(dir, f), 'utf8')).join();
      assert.ok(!files.includes(token) && !files.includes(secret), 'neither the token nor the secret is on the disk');
      const again = pushLab({ dir });
      assert.deepEqual((await again.reg.wake({ tokens: [token], kind: 'message' })).body, { gone: [] });
      await again.reg.idle();
      assert.equal(again.calls.length, 1);
      assert.equal(await again.reg.forget(randomBytes(32).toString('base64url')), false);
      assert.equal(await again.reg.forget(secret), true);
      assert.deepEqual((await again.reg.wake({ tokens: [token], kind: 'message' })).body, { gone: [token] });
      assert.equal(readdirSync(dir).length, 1, 'only the other device is left');
    },
  },
  {
    name: 'push: what is not well made is refused',
    async fn() {
      const { reg, put, token } = pushLab({ maxDevices: 1 });
      const ok = [[wakerId(token), 0]];
      for (const bad of [{ secret: 'short' }, { endpoint: 'https://evil.example/x' }, { p256dh: `B${'A'.repeat(86)}` }, { auth: 'x' }, { wakers: 'all' }, { wakers: [['x', 0]] }, { wakers: [[wakerId(token), 3]] }, { wakers: [[wakerId(token), true]] }, { wakers: Array.from({ length: 601 }, () => ok[0]) }]) {
        assert.equal((await put({ wakers: ok, ...bad })).status, 400, JSON.stringify(bad).slice(0, 60));
      }
      for (const bad of [null, {}, { tokens: [], kind: 'message' }, { tokens: [token], kind: 'x' }, { tokens: [token], kind: '__proto__' }, { tokens: Array(65).fill(token), kind: 'call' }, { tokens: [1], kind: 'call' }, { tokens: [token], kind: 'test' }, { tokens: [token], kind: 'call', call: 'short' }, { tokens: [token], kind: 'call', call: 7 }]) assert.equal((await reg.wake(bad)).status, 400);
      assert.equal((await put({ wakers: ok })).status, 201);
      assert.equal((await pushLab({ registry: reg }).put({ wakers: ok })).status, 507);
    },
  },
  {
    name: 'push: it makes its own key once, and says what is missing instead of promising',
    async fn() {
      const dir = tmp();
      const key = ownVapid(dir);
      assert.deepEqual(ownVapid(dir), key);
      assert.match(key.publicKey, /^B[A-Za-z0-9_-]{86}$/);
      const needs = (/** @type {Record<string, string>} */ env) => pushNeeds(readConfig(env));
      assert.equal(needs({}), null);
      assert.equal(needs({ RELAY_PUSH: '1' }), 'RELAY_PUSH_DIR');
      assert.equal(needs({ RELAY_PUSH: '1', RELAY_PUSH_DIR: '/data/push', RAILWAY_PROJECT_ID: 'p' }), 'volume');
      assert.equal(needs({ RELAY_PUSH: '1', RELAY_PUSH_DIR: path.join(dir, 'push'), RAILWAY_PROJECT_ID: 'p', RAILWAY_VOLUME_MOUNT_PATH: dir }), null);
      assert.equal(needs({ RELAY_PUSH: '1', RELAY_PUSH_DIR: path.join(dir, 'vapid.json', 'x') }), 'write permission');
      assert.equal(needs({ RELAY_PUSH: '1', RELAY_PUSH_DIR: dir, RELAY_VAPID_PUBLIC_KEY: 'x' }), 'RELAY_VAPID_PUBLIC_KEY and RELAY_VAPID_PRIVATE_KEY');
      assert.equal(capabilities(readConfig({ RELAY_PUSH: '1', RELAY_PUSH_DIR: dir })).push, true);
      assert.equal(capabilities(readConfig({ RELAY_PUSH_DIR: dir })).push, false, 'off until it is asked for');

      const { phone, token, secret, calls } = pushLab();
      const relay = createRelay(readConfig({ RELAY_PUSH: '1', RELAY_PUSH_DIR: dir, RELAY_ACCESS_TOKENS: 'not-for-browsers' }), { fetchImpl: /** @type {any} */ (async (/** @type {string} */ url, /** @type {any} */ init) => { calls.push({ url, init }); return { status: 201 }; }) });
      await new Promise((r) => relay.server.listen(0, '127.0.0.1', () => r(undefined)));
      const base = `http://127.0.0.1:${/** @type {any} */ (relay.server.address()).port}`;
      const ask = (/** @type {string} */ p, /** @type {string} */ method, /** @type {unknown} */ body) => fetch(base + p, { method, body: JSON.stringify(body) });
      try {
        assert.equal((await (await fetch(`${base}/v0/info`)).json()).pushPublicKey, key.publicKey);
        assert.equal((await ask('/v0/push/device', 'PUT', { secret, endpoint: phone.endpoint, p256dh: phone.p256dh, auth: phone.auth, wakers: [[wakerId(token), 0]] })).status, 201, 'a browser has no access token');
        assert.equal((await ask('/v0/push/wake', 'POST', { tokens: [token], kind: 'message' })).status, 202);
        await relay.push?.idle();
        assert.equal(calls.length, 1);
        assert.equal((await ask('/v0/push/device', 'DELETE', { secret })).status, 204);
        assert.deepEqual(await (await ask('/v0/push/wake', 'POST', { tokens: [token], kind: 'message' })).json(), { gone: [token] });
      } finally { await relay.close(); }
      const closed = createRelay(readConfig({ RELAY_PUSH: 'token', RELAY_PUSH_DIR: dir, RELAY_ACCESS_TOKENS: 'ours' }));
      await new Promise((r) => closed.server.listen(0, '127.0.0.1', () => r(undefined)));
      try { assert.equal((await fetch(`http://127.0.0.1:${/** @type {any} */ (closed.server.address()).port}/v0/push/device`, { method: 'PUT', body: '{}' })).status, 401); } finally { await closed.close(); }
    },
  },
  {
    name: 'rate limiter: a burst is allowed, a flood is not, and it refills',
    fn() {
      let now = 0;
      const rl = new RateLimiter(60, () => now);
      for (let i = 0; i < 60; i++) assert.ok(rl.take('x'));
      assert.ok(!rl.take('x'));
      now = 2000;
      assert.ok(rl.take('x'));
    },
  },
  {
    name: 'server: health, info, TURN, CORS, blobs over HTTP, and token access',
    async fn() {
      const config = readConfig({
        RELAY_TURN_SECRET: 'test-secret',
        RELAY_TURN_URLS: 'turn:relay.example:3478?transport=udp',
        RELAY_BLOB_DIR: tmp(),
        RELAY_ALLOWED_ORIGINS: 'https://ledgerchat.org',
      });
      const relay = createRelay(config);
      await new Promise((r) => relay.server.listen(0, () => r(undefined)));
      const port = /** @type {any} */ (relay.server.address()).port;
      const base = `http://127.0.0.1:${port}`;
      try {
        assert.equal((await fetch(`${base}/health`)).status, 200);
        const info = await (await fetch(`${base}/v0/info`)).json();
        assert.equal(info.protocol, 'ledger-relay/0');
        assert.deepEqual(info.capabilities, { turn: true, signalling: true, blobs: true, push: false });
        assert.ok(info.never.includes('payments'));
        const turn = await fetch(`${base}/v0/turn`, { headers: { Origin: 'https://ledgerchat.org' } });
        assert.equal(turn.headers.get('access-control-allow-origin'), 'https://ledgerchat.org');
        assert.equal((await turn.json()).iceServers[0].urls[0], 'turn:relay.example:3478?transport=udp');
        const other = await fetch(`${base}/v0/info`, { headers: { Origin: 'https://evil.example' } });
        assert.equal(other.headers.get('access-control-allow-origin'), null);
        const bytes = randomBytes(2048);
        const put = await fetch(`${base}/v0/blobs/${sha(bytes)}`, { method: 'PUT', body: bytes });
        assert.equal(put.status, 201);
        const got = await fetch(`${base}/v0/blobs/${sha(bytes)}`);
        assert.equal(got.headers.get('content-type'), 'application/octet-stream');
        assert.equal(got.headers.get('x-content-type-options'), 'nosniff');
        assert.deepEqual(Buffer.from(await got.arrayBuffer()), bytes);
        assert.equal((await fetch(`${base}/v0/blobs/not-a-hash`)).status, 400);
        assert.equal((await fetch(`${base}/v0/push/wake`, { method: 'POST', body: '{}' })).status, 404, 'push not configured');
        assert.equal((await fetch(`${base}/nope`)).status, 404);
        // PeerJS compatibility: an id on request, never the list of peers.
        const id = await fetch(`${base}/peerjs/peerjs/id`);
        assert.equal(id.status, 200);
        assert.match(await id.text(), /^[0-9a-f-]{36}$/);
        assert.equal((await fetch(`${base}/peerjs/peerjs/peers`)).status, 401);
      } finally {
        await relay.close();
      }
      const locked = createRelay(readConfig({ RELAY_TURN_SECRET: 's', RELAY_TURN_URLS: 'turn:x', RELAY_ACCESS_TOKENS: 'org-token' }));
      await new Promise((r) => locked.server.listen(0, () => r(undefined)));
      const lp = /** @type {any} */ (locked.server.address()).port;
      try {
        assert.equal((await fetch(`http://127.0.0.1:${lp}/v0/turn`)).status, 401);
        assert.equal((await fetch(`http://127.0.0.1:${lp}/v0/turn`, { headers: { Authorization: 'Bearer org-token' } })).status, 200);
      } finally {
        await locked.close();
      }
    },
  },
  {
    name: 'server: two PeerJS clients reach each other through the relay over WebSocket',
    async fn() {
      let WebSocket;
      try {
        ({ WebSocket } = await import('ws'));
      } catch {
        return; // signalling needs the ws package; the hub itself is tested above
      }
      const relay = createRelay(readConfig({}));
      assert.equal(await relay.attachSignalling(), true);
      await new Promise((r) => relay.server.listen(0, () => r(undefined)));
      const port = /** @type {any} */ (relay.server.address()).port;
      const open = (/** @type {string} */ id) => new Promise((resolve, reject) => {
        const ws = new WebSocket(`ws://127.0.0.1:${port}/peerjs/peerjs?key=peerjs&id=${id}&token=t${id}`);
        /** @type {any[]} */
        const inbox = [];
        ws.on('message', (d) => inbox.push(JSON.parse(String(d))));
        ws.on('error', reject);
        const t = setInterval(() => {
          if (inbox.some((m) => m.type === 'OPEN')) { clearInterval(t); resolve({ ws, inbox }); }
        }, 10);
        setTimeout(() => { clearInterval(t); reject(new Error(`no OPEN for ${id}`)); }, 3000);
      });
      try {
        const a = /** @type {any} */ (await open('alice-device'));
        const b = /** @type {any} */ (await open('bob-device'));
        a.ws.send(JSON.stringify({ type: 'OFFER', dst: 'bob-device', payload: { sdp: 'v=0' } }));
        const got = await new Promise((resolve, reject) => {
          const t = setInterval(() => {
            const m = b.inbox.find((x) => x.type === 'OFFER');
            if (m) { clearInterval(t); resolve(m); }
          }, 10);
          setTimeout(() => { clearInterval(t); reject(new Error('offer not delivered')); }, 3000);
        });
        assert.equal(/** @type {any} */ (got).src, 'alice-device');
        assert.deepEqual(/** @type {any} */ (got).payload, { sdp: 'v=0' });
        a.ws.close();
        b.ws.close();
      } finally {
        await relay.close();
      }
    },
  },
  {
    name: 'a client cannot choose the address its limit is counted on (AT-008)',
    async fn() {
      const ask = async (/** @type {any} */ env, /** @type {(i: number) => string} */ xff) => {
        const relay = createRelay(readConfig({ RELAY_TRUST_PROXY: '1', RELAY_SIGNALLING: '0', ...env }), { clock: () => 1_000_000 });
        await new Promise((r) => relay.server.listen(0, '127.0.0.1', () => r(undefined)));
        const { port } = /** @type {any} */ (relay.server.address());
        let refused = 0;
        try {
          for (let i = 0; i < 260; i++) {
            const res = await fetch(`http://127.0.0.1:${port}/v0/info`, { headers: { 'X-Forwarded-For': xff(i) } });
            if (res.status === 429) refused++;
            await res.arrayBuffer();
          }
        } finally { await relay.close(); }
        return refused;
      };
      // 240 a minute: a header that changes every time used to pass all 260.
      assert.equal(await ask({}, (i) => `10.0.${i >> 8}.${i & 255}, 203.0.113.7`), 20);
      // Two different people behind the proxy still have a limit each.
      assert.equal(await ask({}, (i) => (i % 2 ? '203.0.113.7' : '203.0.113.8')), 0);
      // Behind a CDN and a load balancer, the person is the one before last.
      assert.equal(await ask({ RELAY_PROXY_HOPS: '2' }, (i) => `10.0.0.${i & 255}, 203.0.113.7, 198.51.100.${i & 255}`), 20);
    },
  },
  {
    name: 'on Railway each person has their own limit, and an IPv6 line has one',
    async fn() {
      const relay = createRelay(readConfig({ RAILWAY_ENVIRONMENT_ID: 'x', RELAY_SIGNALLING: '0' }), { clock: () => 1_000_000 });
      await new Promise((r) => relay.server.listen(0, '127.0.0.1', () => r(undefined)));
      const { port } = /** @type {any} */ (relay.server.address());
      const refused = async (/** @type {(i: number) => string} */ who) => {
        let n = 0;
        for (let i = 0; i < 260; i++) { const res = await fetch(`http://127.0.0.1:${port}/v0/info`, { headers: { 'X-Real-IP': who(i), 'X-Forwarded-For': '172.69.9.12, 79.127.178.81' } }); if (res.status === 429) n++; await res.arrayBuffer(); }
        return n;
      };
      try {
        assert.equal(await refused((i) => `198.51.${100 + (i >> 8)}.${i & 255}`), 0);
        assert.equal(await refused((i) => `2001:db8:1:2::${i.toString(16)}`), 20);
      } finally { await relay.close(); }
      assert.deepEqual(['2001:db8::1', '1:2:3:4:5:6:7:8', '::ffff:203.0.113.7', '203.0.113.7', '::1'].map(line), ['2001:db8:0:0::/64', '1:2:3:4::/64', '203.0.113.7', '203.0.113.7', '0:0:0:0::/64']);
      // Without Railway in front the header is the client's, and it is not read.
      assert.equal(readConfig({}).realIp, false);
    },
  },
  {
    name: 'offers to recipients who never come cannot fill the memory',
    async fn() {
      let now = 0;
      const hub = new PeerHub({ key: 'peerjs', expireMs: 5000, aliveMs: 600000, maxClients: 100 }, () => now);
      const payload = 'x'.repeat(60_000);
      let kept = 0;
      for (let c = 0; c < 10; c++) {
        hub.connect(sock(), { key: 'peerjs', id: `flood-${c}`, token: 't' });
        for (let i = 0; i < 100; i++) if (hub.message(`flood-${c}`, JSON.stringify({ type: 'OFFER', dst: `nobody-${c}-${i}`, payload }))) kept++;
      }
      assert.ok(kept > 100 && hub.waitingBytes <= 32 * 1024 * 1024, `${kept} kept, ${hub.waitingBytes} bytes`);
      assert.ok(kept < 1000);
      now = 6000; hub.tick();
      assert.equal(hub.waitingBytes, 0);
      // And what waited for somebody who does come is delivered and no longer counted.
      hub.message('flood-0', JSON.stringify({ type: 'OFFER', dst: 'late', payload: 'hi' }));
      const late = sock(); hub.connect(late, { key: 'peerjs', id: 'late', token: 't' });
      assert.equal(late.sent.at(-1).payload, 'hi');
      assert.equal(hub.waitingBytes, 0);
    },
  },
];
