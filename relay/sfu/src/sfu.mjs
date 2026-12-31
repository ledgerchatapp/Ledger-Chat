/**
 * The server of the group calls: it receives each person's voice and pictures once and hands them to the others.
 *
 * It speaks the five orders that the app already uses with Cloudflare (lib/calls/sfu/server.ts), so nothing changes in the browser and going
 * back is one variable. What moves the sound and the pictures is mediasoup.
 *
 * What it hands on is closed by the app before it leaves (lib/calls/sfu/frames.worker.ts): it has no key and cannot open it. It does not know
 * which account a session is of, keeps nothing on the disk and writes no address. To receive somebody one has to know their session, a random
 * name of 128 bits that they say only inside the encrypted conversation.
 */
import { randomBytes } from 'node:crypto';
import { createWorker } from 'mediasoup';
import { road } from './road.mjs';
import { Refused, answerOf, fingerprint, incoming, offerOf, read, role } from './sdp.mjs';

const CODECS = [
  { kind: 'audio', mimeType: 'audio/opus', clockRate: 48_000, channels: 2, preferredPayloadType: 111, parameters: { useinbandfec: 1, minptime: 10 } },
  { kind: 'video', mimeType: 'video/VP8', clockRate: 90_000, preferredPayloadType: 96 },
];
const NAMES = ['a', 'v', 's'], RID = /^[a-c]$/, MID = /^[A-Za-z0-9_-]{1,32}$/;
/** A connection that was agreed and that nobody ever came by. */
const COMES_MS = 30_000;
/** What was asked for and has nothing yet: somebody alone in a call. The app asks for another when this one is gone. */
const IDLE_MS = 5 * 60_000;
/** Of the same track to the same connection: the one that is there and another that takes its place. */
const MOST_SAME = 2;
/** Of one person: a camera in three sizes, a screen in two and the voice are some 4 Mbit/s. */
const MOST_IN = 8_000_000;
/** A line never goes away, only closes. The app opens another connection long before. */
const MOST_LINES = 1_500;

export async function createSfu(o, { say = () => {}, onDied = () => {}, now = Date.now } = {}) {
  const lanes = [], times = { comes: COMES_MS, idle: IDLE_MS, ...o.times };
  for (let i = 0; i < o.workers; i++) {
    const worker = await createWorker({ logLevel: 'error', disableLiburing: true }), at = { ip: o.mediaIp, port: o.mediaPort && o.mediaPort + i, ...(o.announce ? { announcedAddress: o.announce, exposeInternalIp: true } : {}) };
    worker.on('died', (e) => onDied(e));
    lanes.push({ i, worker, router: await worker.createRouter({ mediaCodecs: CODECS }), listen: await worker.createWebRtcServer({ listenInfos: [{ protocol: 'udp', ...at }, { protocol: 'tcp', ...at }] }), load: 0 });
  }
  /** How loud somebody speaks travels outside of what is closed, and nobody here asks for it. */
  const known = (kind, uri) => lanes[0].router.rtpCapabilities.headerExtensions.some((x) => x.kind === kind && x.uri === uri) && !/audio-level/.test(uri);
  const sessions = new Map(); let ended = false;

  function shut(s) {
    if (s.gone) return; s.gone = true; clearTimeout(s.timer); sessions.delete(s.id); s.lane.load--;
    s.transport?.close(); // and with it what it sent, and what the others got of it
  }
  const later = (s, ms) => { clearTimeout(s.timer); s.timer = setTimeout(() => shut(s), ms); s.timer.unref?.(); };

  function open() {
    // Full, the oldest that asked and never came leaves its place. Nobody who is in a call loses theirs, and asking without end shuts nobody out.
    if (sessions.size >= o.maxSessions) { const idle = [...sessions.values()].find((s) => !s.transport && !s.coming); if (!idle) throw new Refused(503, 'full'); shut(idle); }
    const lane = lanes.reduce((x, y) => (y.load < x.load ? y : x)), s = { id: randomBytes(16).toString('hex'), lane, transport: null, coming: false, local: new Map(), lines: [], pending: false, connected: false, gone: false, turn: Promise.resolve(), made: now() };
    lane.load++; sessions.set(s.id, s); later(s, times.idle);
    return { sessionId: s.id };
  }
  /** One thing at a time in each session. */
  const inTurn = (s, work) => { const r = s.turn.then(async () => { if (s.gone) throw new Refused(410, 'session_error'); s.coming = true; try { return await work(); } finally { s.coming = false; } }); s.turn = r.catch(() => {}); return r; };

  async function connection(s) {
    const t = await s.lane.router.createWebRtcTransport({ webRtcServer: s.lane.listen, enableUdp: true, enableTcp: true, preferUdp: true, initialAvailableOutgoingBitrate: 1_000_000, iceConsentTimeout: 20 });
    if (s.gone) { t.close(); throw new Refused(410, 'session_error'); }
    s.transport = t; later(s, times.comes);
    t.on('dtlsstatechange', (x) => { if (x === 'connected') clearTimeout(s.timer); else if (x === 'failed' || x === 'closed') shut(s); });
    // Nobody has answered from the other side for twenty seconds: their app has opened another one by now, or is gone.
    t.on('icestatechange', (x) => { if (x === 'disconnected' || x === 'closed') shut(s); });
    return t;
  }

  async function publish(s, text, tracks) {
    if (s.transport) throw new Refused(406, 'already_connected');
    // All or nothing: half of a person is nobody, and what is refused leaves its place.
    try {
      const sdp = read(text), names = new Map();
      if (!Array.isArray(tracks) || tracks.length !== sdp.media.length || tracks.length > NAMES.length) throw new Refused(406, 'invalid_params');
      for (const t of tracks) { if (!NAMES.includes(t?.trackName) || [...names.values()].includes(t.trackName)) throw new Refused(406, 'invalid_params'); names.set(String(t.mid), t.trackName); }
      const all = sdp.media.map((m) => ({ ...incoming(m, s.id, known), name: names.get(String(m.mid)) ?? (() => { throw new Refused(406, 'invalid_params'); })() }));
      const t = await connection(s); await t.setMaxIncomingBitrate(MOST_IN);
      await t.connect({ dtlsParameters: { role: 'client', fingerprints: fingerprint(sdp, sdp.media[0]) } });
      for (const x of all) s.local.set(x.name, { producer: await t.produce({ kind: x.kind, rtpParameters: x.rtpParameters }), rids: x.rids && [...x.rids].reverse(), there: new Map() });
      return { requiresImmediateRenegotiation: false, sessionDescription: { type: 'answer', sdp: answerOf(t, all) }, tracks: all.map((x) => ({ location: 'local', mid: x.mid, trackName: x.name })) };
    } catch (e) { const mine = !s.gone; shut(s); if (e instanceof Refused || !mine) throw e; say(`refused: publish ${e?.name ?? 'Error'}`); if (process.env.SFU_DEBUG) console.error(e); throw new Refused(406, 'invalid_params'); }
  }

  /** The same track in the process where whoever receives it is. Once for each. */
  function near(src, from, to) {
    if (from === to) return src.producer.id;
    let there = src.there.get(to.i);
    if (!there) src.there.set(to.i, (there = from.router.pipeToRouter({ producerId: src.producer.id, router: to.router }).then((p) => p.pipeProducer.id)));
    return there.catch((e) => { src.there.delete(to.i); throw e; });
  }
  async function prefer(line, simulcast) {
    if (!line.src.rids || line.consumer.type !== 'simulcast') return;
    const rid = simulcast?.preferredRid; if (rid !== undefined && !RID.test(rid)) throw new Refused(406, 'invalid_params');
    // One that they do not send, as the screen has two: the nearest of the ones there are.
    const i = rid === undefined ? line.src.rids.length - 1 : line.src.rids.indexOf(rid);
    await line.consumer.setPreferredLayers({ spatialLayer: i < 0 ? 0 : i, temporalLayer: 2 });
  }

  async function pull(s, tracks) {
    if (!Array.isArray(tracks) || !tracks.length || tracks.length > 64) throw new Refused(406, 'invalid_params');
    if (s.pending) throw new Refused(406, 'renegotiation_pending'); // the first exchange has to end before another begins
    if (s.local.size) throw new Refused(406, 'invalid_params');
    if (s.lines.length > MOST_LINES) throw new Refused(410, 'session_error');
    if (!s.transport) await connection(s);
    const out = []; let some = false;
    for (const t of tracks) {
      const said = { location: 'remote', sessionId: String(t?.sessionId ?? ''), trackName: String(t?.trackName ?? '') };
      const from = sessions.get(said.sessionId), src = from?.local.get(said.trackName);
      // Somebody who is only just coming has nothing here yet, and the app asks again.
      if (!src || src.producer.closed || !src.producer.score.some((x) => x.score > 0)) { out.push({ ...said, errorCode: 'empty_track_error' }); continue; }
      if (s.lines.filter((x) => x.open).length >= o.maxTracks) { out.push({ ...said, errorCode: 'too_many_tracks' }); continue; }
      const mid = String(s.lines.length); let consumer;
      try { consumer = await s.transport.consume({ producerId: await near(src, from.lane, s.lane), rtpCapabilities: s.lane.router.rtpCapabilities, paused: true, mid }); } catch (e) { if (s.gone) throw new Refused(410, 'session_error'); out.push({ ...said, errorCode: 'empty_track_error' }); continue; }
      const line = { mid, kind: consumer.kind, rtpParameters: consumer.rtpParameters, consumer, src, open: true }; s.lines.push(line); some = true;
      const same = s.lines.filter((x) => x.open && x.src === src); if (same.length > MOST_SAME) { same[0].open = false; same[0].consumer.close(); }
      const over = () => { line.open = false; }; consumer.on('transportclose', over); consumer.on('producerclose', over);
      await prefer(line, t.simulcast); out.push({ ...said, mid });
    }
    if (!some) return { requiresImmediateRenegotiation: false, tracks: out };
    s.pending = true;
    return { requiresImmediateRenegotiation: true, sessionDescription: { type: 'offer', sdp: offerOf(s.transport, s.lines) }, tracks: out };
  }

  async function renegotiate(s, text) {
    if (!s.transport || s.local.size) throw new Refused(406, 'invalid_params');
    const sdp = read(text);
    if (!s.connected) { await s.transport.connect({ dtlsParameters: { role: role(sdp), fingerprints: fingerprint(sdp) } }); s.connected = true; }
    s.pending = false;
    await Promise.all(s.lines.filter((x) => x.open && x.consumer.paused).map(async (x) => { await x.consumer.resume(); if (x.kind === 'video') await x.consumer.requestKeyFrame(); }));
    return {};
  }
  /** Each second, of each one that receives: whether they want pictures and are given none. */
  const seeing = setInterval(() => {
    for (const s of sessions.values()) {
      if (!s.connected || !s.transport) continue; const on = s.lines.filter((x) => x.open && !x.consumer.paused && !x.consumer.producerPaused && x.src.producer.score.some((y) => y.score > 0));
      const starved = on.some((x) => x.consumer.type === 'simulcast' && x.consumer.currentLayers == null), voice = Math.min(10, ...on.filter((x) => x.kind === 'audio').map((x) => x.consumer.score.score));
      const { s: next, least } = road(s.road, { starved, voice }, now()); s.road = next; if (least !== null) s.transport.setMinOutgoingBitrate(least).catch(() => { /* it closed */ });
    }
  }, 1_000); seeing.unref();
  const lineOf = (s, mid) => (MID.test(String(mid)) ? s.lines.find((x) => x.mid === String(mid) && x.open) : undefined);
  const list = (x) => { if (!Array.isArray(x) || x.length > 64) throw new Refused(406, 'invalid_params'); return x; };
  async function update(s, tracks) { const out = []; for (const t of list(tracks)) { const l = lineOf(s, t?.mid); if (l) await prefer(l, t.simulcast); out.push({ mid: String(t?.mid), ...(l ? {} : { errorCode: 'track_not_found' }) }); } return { requiresImmediateRenegotiation: false, tracks: out }; }
  async function close(s, tracks) { const out = []; for (const t of list(tracks)) { const l = lineOf(s, t?.mid); if (l) { l.open = false; l.consumer.close(); } out.push({ mid: String(t?.mid), ...(l ? {} : { errorCode: 'close_track_error' }) }); } return { requiresImmediateRenegotiation: false, tracks: out }; }

  /** What the app asks for, in the words of Cloudflare. */
  async function handle(method, path, body = {}) {
    const m = /^(?:\/v1)?\/apps\/[A-Za-z0-9_-]{1,128}\/sessions\/(?:(new)|([0-9a-f]{32})\/(tracks\/new|renegotiate|tracks\/update|tracks\/close))$/.exec(path);
    if (!m || ended) throw new Refused(404, 'not_found');
    if (method !== (m[1] || m[3] === 'tracks/new' ? 'POST' : 'PUT')) throw new Refused(405, 'method_not_allowed');
    if (m[1]) return open();
    const s = sessions.get(m[2]); if (!s) throw new Refused(410, 'session_error');
    try {
      return await inTurn(s, () => (m[3] === 'renegotiate' ? renegotiate(s, String(body?.sessionDescription?.sdp ?? '')) : m[3] === 'tracks/update' ? update(s, body?.tracks) : m[3] === 'tracks/close' ? close(s, body?.tracks) : body?.sessionDescription ? publish(s, String(body.sessionDescription.sdp ?? ''), body.tracks) : pull(s, body?.tracks)));
    } catch (e) {
      if (e instanceof Refused) throw e;
      if (s.gone) throw new Refused(410, 'session_error');
      // mediasoup says at length what it did not like, and it may quote what it was sent. Only the kind of mistake is written.
      say(`refused: ${m[3]} ${e?.name ?? 'Error'}`); throw new Refused(406, 'invalid_params');
    }
  }

  /** Every process answers. One that hangs still takes connections, and hands on nothing. */
  const well = async () => (await Promise.all(lanes.map((l) => Promise.race([l.worker.getResourceUsage().then(() => true, () => false), new Promise((r) => { setTimeout(r, 3_000, false).unref(); })])))).every(Boolean);
  const counts = () => { const all = [...sessions.values()]; return { sessions: all.length, people: all.filter((s) => s.local.size).length, handed: all.reduce((n, s) => n + s.lines.filter((x) => x.open).length, 0) }; };
  const use = async () => Promise.all(lanes.map((l) => l.worker.getResourceUsage().then((r) => ({ cpu_ms: Math.round(r.ru_utime + r.ru_stime), memory_kb: r.ru_maxrss }))));
  return { handle, well, counts, use, ports: lanes.map((l) => o.mediaPort && o.mediaPort + l.i), sessions, pids: lanes.map((l) => l.worker.pid), shut: (id) => { const s = sessions.get(id); if (s) shut(s); }, close: () => { ended = true; clearInterval(seeing); for (const s of sessions.values()) shut(s); for (const l of lanes) l.worker.close(); } };
}
