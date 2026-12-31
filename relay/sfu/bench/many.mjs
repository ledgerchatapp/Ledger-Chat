#!/usr/bin/env node
/**
 * How many people the server of the group calls holds: what it uses of the processor to hand on what a call of that size sends.
 *
 *   node bench/many.mjs                       the calls of the table in README.md
 *   PEOPLE=8 VIDEO=b node bench/many.mjs      one: eight with camera, and each one receives the middle size of the others
 *   PEOPLE=50 TALKING=5 …                     fifty with voice alone, five of them talking
 *
 * Real: the program that moves the sound (mediasoup), as many tracks, packets and sizes as the app sends, and each packet closed for each one who
 * gets it (SRTP). Played: the people. There is no browser, so the way in is short and nobody says how their network is: scripts/calls/group-engines.mjs
 * with CLOUD=own does that with a few, and it costs the server more.
 */
import dgram from 'node:dgram';
import { randomBytes } from 'node:crypto';
import { createWorker } from 'mediasoup';

const SECONDS = Number(process.env.SECONDS || 8), SIZES = [{ rid: 'c', bytes: 1_150, fps: 15 }, { rid: 'b', bytes: 2_000, fps: 30 }, { rid: 'a', bytes: 5_000, fps: 30 }];
const CODECS = [{ kind: 'audio', mimeType: 'audio/opus', clockRate: 48_000, channels: 2, preferredPayloadType: 111 }, { kind: 'video', mimeType: 'video/VP8', clockRate: 90_000, preferredPayloadType: 96 }];
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
const socket = async () => { const s = dgram.createSocket({ type: 'udp4', recvBufferSize: 4 << 20 }); await new Promise((r) => { s.bind(0, '127.0.0.1', r); }); return s; };
const began = performance.now(), stamp = (b, at) => b.writeDoubleBE(performance.now() - began, at);
function header(b, pt, seq, ts, ssrc, last) { b[0] = 0x80; b[1] = pt | (last ? 0x80 : 0); b.writeUInt16BE(seq & 0xffff, 2); b.writeUInt32BE(ts >>> 0, 4); b.writeUInt32BE(ssrc, 8); }

export async function many({ people, video = '', talking = people }) {
  const worker = await createWorker({ logLevel: 'error', disableLiburing: true, rtcMinPort: 42_000, rtcMaxPort: 43_999 }), router = await worker.createRouter({ mediaCodecs: CODECS });
  const all = [], listen = { listenInfo: { protocol: 'udp', ip: '127.0.0.1' }, rtcpMux: true };
  for (let i = 0; i < people; i++) {
    const t = await router.createPlainTransport({ ...listen, comedia: true }), out = await socket(), ssrc = 1_000 * (i + 1);
    const voice = await t.produce({ kind: 'audio', rtpParameters: { codecs: [{ mimeType: 'audio/opus', payloadType: 111, clockRate: 48_000, channels: 2, parameters: {}, rtcpFeedback: [] }], encodings: [{ ssrc }] } });
    const camera = video && await t.produce({ kind: 'video', rtpParameters: { codecs: [{ mimeType: 'video/VP8', payloadType: 96, clockRate: 90_000, parameters: {}, rtcpFeedback: [{ type: 'nack', parameter: 'pli' }] }], encodings: SIZES.map((_, k) => ({ ssrc: ssrc + 1 + k, scalabilityMode: 'L1T3' })) } });
    const p = { i, ssrc, out, voice, camera, port: t.tuple.localPort, whole: [true, true, true], seq: [0, 0, 0, 0], pic: [0, 0, 0], n: [0, 0, 0] }; all.push(p);
    // The server asks for a whole picture (PLI) when someone begins to look, and a browser gives it.
    out.on('message', (b) => { for (let at = 0; at + 12 <= b.length; at += 4 * (b.readUInt16BE(at + 2) + 1)) if (b[at + 1] === 206 && (b[at] & 31) === 1) { const k = b.readUInt32BE(at + 8) - ssrc - 1; if (k in p.whole) p.whole[k] = true; } });
  }
  // What each one says and shows, one clock for all.
  let sent = 0; const go = (p, b) => { sent++; p.out.send(b, p.port, '127.0.0.1'); };
  const speak = (p, ts) => { const b = Buffer.alloc(12 + 130); header(b, 111, p.seq[0]++, ts, p.ssrc, false); stamp(b, b.length - 8); go(p, b); };
  const film = (p, k, ts) => {
    const s = SIZES[k], whole = p.whole[k]; p.whole[k] = false; if (whole) p.n[k] = 0; const size = whole ? s.bytes * 4 : s.bytes, tid = [0, 2, 1, 2][p.n[k]++ % 4]; p.pic[k] = (p.pic[k] + 1) & 0x7fff;
    for (let at = 0; at < size; at += 1_100) {
      const l = Math.min(1_100, size - at), b = Buffer.alloc(12 + 6 + l); header(b, 96, p.seq[k + 1]++, ts, p.ssrc + 1 + k, at + l >= size);
      b[12] = 0x80 | (at ? 0 : 0x10); b[13] = 0xe0; b.writeUInt16BE(p.pic[k] | 0x8000, 14); b[16] = (p.n[k] >> 2) & 255; b[17] = tid << 6;
      if (!at) { if (whole) Buffer.from([0x10, 0, 0, 0x9d, 0x01, 0x2a, 0x80, 0x02, 0x68, 0x01]).copy(b, 18); else b[18] = 0x11; } go(p, b);
    }
  };
  // The clock of each size, once a second: without it the server does not go from one size to another.
  const clockOf = (p, k, ts) => { const b = Buffer.alloc(28), now = Date.now(), s = SIZES[k]; b[0] = 0x80; b[1] = 200; b.writeUInt16BE(6, 2); b.writeUInt32BE(p.ssrc + 1 + k, 4); b.writeUInt32BE(Math.floor(now / 1000) + 2_208_988_800, 8); b.writeUInt32BE(Math.floor((now % 1000) / 1000 * 2 ** 32), 12); b.writeUInt32BE(ts >>> 0, 16); b.writeUInt32BE(p.seq[k + 1], 20); b.writeUInt32BE(p.seq[k + 1] * s.bytes, 24); p.out.send(b, p.port, '127.0.0.1'); };
  let ticks = 0; const start = performance.now(), clock = setInterval(() => {
    while (performance.now() - start > ticks * 10) {
      const n = ticks++; for (const p of all) { const at = n + p.i; if (at % (p.i < talking ? 2 : 40) === 0) speak(p, n * 480); if (video) SIZES.forEach((s, k) => { if (at % (s.fps === 30 ? 3 : 6) === 0) film(p, k, n * 900); if (at % 100 === 50) clockOf(p, k, n * 900); }); }
    }
  }, 4);
  await wait(500);
  // Who gets it. The first one is looked at, so theirs is not closed; the rest go to a door that nobody opens.
  const first = await socket(), nobody = await socket(); let got = 0, lost = 0, seen = 0; const late = [], last = new Map(); nobody.on('message', () => {}); nobody.close(); const shut = await socket(); shut.removeAllListeners('message');
  first.on('message', (b) => { if (b[1] >= 192 && b[1] < 224) return; if ((b[1] & 0x7f) !== 111) { got++; if (b[1] & 0x80) seen++; return; } got++; const ssrc = b.readUInt32BE(8), seq = b.readUInt16BE(2), was = last.get(ssrc); if (was !== undefined) { const d = (seq - was) & 0xffff; if (d > 1 && d < 1_000) lost += d - 1; } last.set(ssrc, seq); if (seq % 20 === 0) late.push(performance.now() - began - b.readDoubleBE(b.length - 8)); });
  let tracks = 0;
  for (const p of all) {
    const t = await router.createPlainTransport({ ...listen, comedia: false, enableBwe: false, ...(p.i ? { enableSrtp: true, srtpCryptoSuite: 'AES_CM_128_HMAC_SHA1_80' } : {}) });
    await t.connect({ ip: '127.0.0.1', port: (p.i ? shut : first).address().port, ...(p.i ? { srtpParameters: { cryptoSuite: 'AES_CM_128_HMAC_SHA1_80', keyBase64: randomBytes(30).toString('base64') } } : {}) });
    for (const q of all) { if (q === p) continue; await t.consume({ producerId: q.voice.id, rtpCapabilities: router.rtpCapabilities }); tracks++;
      if (video) { const c = await t.consume({ producerId: q.camera.id, rtpCapabilities: router.rtpCapabilities }); await c.setPreferredLayers({ spatialLayer: SIZES.findIndex((s) => s.rid === video), temporalLayer: 2 }); tracks++; } }
  }
  await wait(3_000);
  const a = await worker.getResourceUsage(), s0 = sent, g0 = got, l0 = lost, v0 = seen, t0 = performance.now(); late.length = 0; await wait(SECONDS * 1_000);
  const b = await worker.getResourceUsage(), took = (performance.now() - t0) / 1_000; clearInterval(clock); late.sort((x, y) => x - y);
  const cpu = (b.ru_utime + b.ru_stime - a.ru_utime - a.ru_stime) / took / 10, each = (got - g0) / took;
  const r = { people, video, talking, tracks, picturesEach: video ? +((seen - v0) / took / (people - 1)).toFixed(1) : 0, inPerSecond: Math.round((sent - s0) / took), outPerSecond: Math.round(each * people), lostPercent: +(100 * (lost - l0) / Math.max(1, got - g0 + lost - l0)).toFixed(3), halfMs: +late[late.length >> 1]?.toFixed(1), slowMs: +late[Math.floor(late.length * 0.99)]?.toFixed(1), processorPercent: +cpu.toFixed(0), memoryMb: Math.round(b.ru_maxrss / 1024) };
  worker.close(); for (const p of all) p.out.close(); first.close(); shut.close(); return r;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const cases = process.env.PEOPLE ? [{ people: Number(process.env.PEOPLE), video: process.env.VIDEO || '', talking: Number(process.env.TALKING || process.env.PEOPLE) }]
    : [{ people: 4, video: 'a' }, { people: 8, video: 'b' }, { people: 8, video: 'a' }, { people: 16, video: 'c' }, { people: 25, talking: 3 }, { people: 50, talking: 5 }, { people: 50 }, { people: 100, talking: 5 }];
  for (const c of cases) { const r = await many(c); console.log(`${r.people} people, ${r.video ? `camera in size ${r.video}` : 'voice alone'}, ${r.talking} talking: ${r.outPerSecond} packets a second handed on in ${r.tracks} tracks; ${r.processorPercent} % of one processor, ${r.memoryMb} MB; ${r.video ? `${r.picturesEach} pictures a second of each, ` : ''}${r.lostPercent} % of the voice lost, half in ${r.halfMs} ms, 99 of 100 in ${r.slowMs} ms`); }
}
