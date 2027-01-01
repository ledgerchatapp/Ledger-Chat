// scripts/calls/sfu-lab.mjs: a media server that speaks as Cloudflare Realtime SFU does (28 Dec 2026), for the benches of
// group calls. It moves real sound and pictures, with simulcast and its own estimate of each road (mediasoup), behind the
// part of Cloudflare's HTTPS API that lib/calls/sfu/server.ts uses:
//   POST /apps/x/sessions/new · POST …/tracks/new · PUT …/renegotiate · PUT …/tracks/update · PUT …/tracks/close
//   npm install --no-save playwright mediasoup@3 sdp-transform   (together: npm takes away what an earlier --no-save left)
// It is not Cloudflare. What only Cloudflare can say is asked with scripts/calls/check-sfu.mjs and the operator's app.
import http from 'node:http';
import { createRequire } from 'node:module';
import { randomBytes } from 'node:crypto';
const from = createRequire(process.env.LAB_MODULES ? `${process.env.LAB_MODULES}/` : import.meta.url);
const { createWorker } = from('mediasoup'); const sdpTransform = from('sdp-transform');

export async function sfuLab({ ip = '127.0.0.1', token = 'lab', goneAfterMs = 30_000 } = {}) {
  const worker = await createWorker({ logLevel: 'error', rtcMinPort: 44_000, rtcMaxPort: 48_999 });
  const router = await worker.createRouter({ mediaCodecs: [
    { kind: 'audio', mimeType: 'audio/opus', clockRate: 48_000, channels: 2, preferredPayloadType: 111, parameters: { useinbandfec: 1, minptime: 10 } },
    { kind: 'video', mimeType: 'video/VP8', clockRate: 90_000, preferredPayloadType: 96 },
  ] });
  const sessions = new Map(); const calls = {};
  const listen = { listenInfos: [{ protocol: 'udp', ip }, { protocol: 'tcp', ip }], enableUdp: true, enableTcp: true, preferUdp: true, initialAvailableOutgoingBitrate: 1_000_000 };
  const err = (status, errorCode) => Object.assign(new Error(errorCode), { status, errorCode });
  const fingerprints = (m, sdp) => { const f = m.fingerprint ?? sdp.fingerprint; return [{ algorithm: f.type.toLowerCase(), value: f.hash.toUpperCase() }]; };

  const head = (s) => { const t = s.transport; const i = t.iceParameters; const d = t.dtlsParameters.fingerprints.find((f) => f.algorithm === 'sha-256');
    return { ice: [`a=ice-ufrag:${i.usernameFragment}`, `a=ice-pwd:${i.password}`], dtls: `a=fingerprint:sha-256 ${d.value}`, candidates: [...t.iceCandidates.map((c) => `a=candidate:${c.foundation} 1 ${c.protocol} ${c.priority} ${c.address ?? c.ip} ${c.port} typ host${c.tcpType ? ` tcptype ${c.tcpType}` : ''}`), 'a=end-of-candidates'] }; };
  const start = (mids) => ['v=0', 'o=lab 1 1 IN IP4 0.0.0.0', 's=-', 't=0 0', 'a=ice-lite', `a=group:BUNDLE ${mids.join(' ')}`, 'a=msid-semantic: WMS *'];
  const codecLines = (p) => p.codecs.flatMap((c) => [`a=rtpmap:${c.payloadType} ${c.mimeType.split('/')[1]}/${c.clockRate}${c.channels > 1 ? `/${c.channels}` : ''}`, ...(Object.keys(c.parameters ?? {}).length ? [`a=fmtp:${c.payloadType} ${Object.entries(c.parameters).map(([k, v]) => `${k}=${v}`).join(';')}`] : []), ...(c.rtcpFeedback ?? []).map((f) => `a=rtcp-fb:${c.payloadType} ${f.type}${f.parameter ? ` ${f.parameter}` : ''}`)]);

  async function publish(s, offer, tracks) {
    const sdp = sdpTransform.parse(offer); s.transport = await router.createWebRtcTransport(listen);
    await s.transport.connect({ dtlsParameters: { role: 'client', fingerprints: fingerprints(sdp.media[0], sdp) } });
    const lines = start(sdp.media.map((m) => m.mid)); const h = head(s); const out = [];
    for (const m of sdp.media) {
      const t = tracks.find((x) => String(x.mid) === String(m.mid)); const want = m.type === 'audio' ? /^opus$/i : /^VP8$/i;
      const codec = m.rtp.find((r) => want.test(r.codec)); if (!t || !codec) throw err(406, 'invalid_params');
      const rtx = m.fmtp.find((f) => new RegExp(`apt=${codec.payload}(\\D|$)`).test(f.config));
      const fb = (pt) => (m.rtcpFb ?? []).filter((f) => f.payload === pt && ['nack', 'ccm', 'goog-remb', 'transport-cc'].includes(f.type)).map((f) => ({ type: f.type, ...(f.subtype ? { parameter: f.subtype } : {}) }));
      const fmtp = Object.fromEntries((m.fmtp.find((f) => f.payload === codec.payload)?.config ?? '').split(';').filter(Boolean).map((kv) => kv.trim().split('=')).map(([k, v]) => [k, Number.isFinite(+v) ? +v : v]));
      const known = new Set(router.rtpCapabilities.headerExtensions.filter((x) => x.kind === m.type).map((x) => x.uri));
      const rids = m.simulcast ? m.simulcast.list1.replace(/~/g, '').split(';').sort() : null; // a is the best, in whatever order they are offered
      const rtpParameters = { mid: String(m.mid), codecs: [{ mimeType: `${m.type}/${codec.codec}`, payloadType: codec.payload, clockRate: codec.rate, ...(m.type === 'audio' ? { channels: 2 } : {}), parameters: m.type === 'audio' ? fmtp : {}, rtcpFeedback: fb(codec.payload) }, ...(rtx ? [{ mimeType: 'video/rtx', payloadType: rtx.payload, clockRate: 90_000, parameters: { apt: codec.payload }, rtcpFeedback: [] }] : [])], headerExtensions: (m.ext ?? []).filter((e) => known.has(e.uri)).map((e) => ({ uri: e.uri, id: e.value })), encodings: rids ? [...rids].reverse().map((rid) => ({ rid, scalabilityMode: 'L1T3' })) : [{ ssrc: Number(m.ssrcs[0].id) }], rtcp: { cname: 'lab' } };
      const p = await s.transport.produce({ kind: m.type, rtpParameters });
      s.local.set(t.trackName, { producer: p, rids: rids && [...rids].reverse(), at: Date.now() });
      out.push({ location: 'local', mid: String(m.mid), trackName: t.trackName });
      const keep = [codec.payload, ...(rtx ? [rtx.payload] : [])];
      lines.push(`m=${m.type} 9 UDP/TLS/RTP/SAVPF ${keep.join(' ')}`, 'c=IN IP4 0.0.0.0', ...h.ice, h.dtls, 'a=setup:passive', `a=mid:${m.mid}`, 'a=recvonly', 'a=rtcp-mux', 'a=rtcp-rsize', ...rtpParameters.headerExtensions.map((e) => `a=extmap:${e.id} ${e.uri}`), ...codecLines(rtpParameters), ...(rids ? [...rids.map((r) => `a=rid:${r} recv`), `a=simulcast:recv ${rids.join(';')}`] : []), ...h.candidates);
    }
    return { requiresImmediateRenegotiation: false, sessionDescription: { type: 'answer', sdp: `${lines.join('\r\n')}\r\n` }, tracks: out };
  }

  async function pull(s, tracks) {
    s.transport ??= await router.createWebRtcTransport(listen);
    if (s.pending) throw err(406, 'renegotiation_pending'); // the first exchange has to end before another begins
    const out = []; let some = false;
    for (const t of tracks) {
      const src = sessions.get(t.sessionId)?.local.get(t.trackName);
      if (!src || src.producer.closed || !src.producer.score.some((x) => x.score > 0)) { out.push({ location: 'remote', sessionId: t.sessionId, trackName: t.trackName, errorCode: 'empty_track_error', errorDescription: 'no media yet' }); continue; }
      const mid = String(s.mids.length);
      const c = await s.transport.consume({ producerId: src.producer.id, rtpCapabilities: router.rtpCapabilities, paused: true, mid });
      const r = { mid, consumer: c, src, name: t.trackName, open: true }; s.mids.push(r); some = true;
      await prefer(r, t.simulcast); c.on('transportclose', () => { r.open = false; }); c.on('producerclose', () => { r.open = false; });
      out.push({ location: 'remote', sessionId: t.sessionId, trackName: t.trackName, mid });
    }
    if (!some) return { requiresImmediateRenegotiation: false, tracks: out };
    s.pending = true; return { requiresImmediateRenegotiation: true, sessionDescription: { type: 'offer', sdp: offerOf(s) }, tracks: out };
  }
  const prefer = async (r, simulcast) => { if (!r.src.rids || r.consumer.type !== 'simulcast') return; const i = r.src.rids.indexOf(simulcast?.preferredRid ?? r.src.rids.at(-1)); if (i < 0) throw err(406, 'invalid_params'); r.rid = simulcast?.preferredRid; await r.consumer.setPreferredLayers({ spatialLayer: i, temporalLayer: 2 }); };

  function offerOf(s) {
    // The packets with which mediasoup measures the road are said too (relay/sfu/src/sdp.mjs, `probe`): of what is Cloudflare's, only its orders are played here.
    const at = s.mids.findIndex((r) => r.consumer.kind === 'video'), v = s.mids[at]?.consumer.rtpParameters;
    const all = at < 0 ? s.mids : s.mids.toSpliced(at + 1, 0, { mid: 'probator', open: true, consumer: { kind: 'video', rtpParameters: { codecs: [{ ...v.codecs[0], payloadType: 127 }], headerExtensions: v.headerExtensions, encodings: [{ ssrc: 1234 }] } } });
    const h = head(s); const lines = start(all.map((r) => r.mid));
    for (const r of all) {
      const p = r.consumer.rtpParameters; const e = p.encodings[0];
      lines.push(`m=${r.consumer.kind} 9 UDP/TLS/RTP/SAVPF ${p.codecs.map((c) => c.payloadType).join(' ')}`, 'c=IN IP4 0.0.0.0', ...h.ice, h.dtls, 'a=setup:actpass', `a=mid:${r.mid}`, r.open ? 'a=sendonly' : 'a=inactive', 'a=rtcp-mux', 'a=rtcp-rsize', ...p.headerExtensions.map((x) => `a=extmap:${x.id} ${x.uri}`), ...codecLines(p), `a=msid:${r.mid} t${r.mid}`, ...(e.rtx ? [`a=ssrc-group:FID ${e.ssrc} ${e.rtx.ssrc}`] : []), `a=ssrc:${e.ssrc} cname:lab`, ...(e.rtx ? [`a=ssrc:${e.rtx.ssrc} cname:lab`] : []), ...h.candidates);
    }
    return `${lines.join('\r\n')}\r\n`;
  }

  async function handle(method, path, body) {
    const m = /^\/apps\/[^/]+\/sessions\/(new|[\w-]+)(?:\/(tracks\/new|renegotiate|tracks\/update|tracks\/close))?$/.exec(path); if (!m) throw err(404, 'not_found');
    const what = m[2] ?? (m[1] === 'new' ? 'new' : 'get'); calls[what] = (calls[what] ?? 0) + 1;
    if (what === 'new') { const id = randomBytes(16).toString('hex'); sessions.set(id, { local: new Map(), mids: [], transport: null, pending: false, connected: false }); return { sessionId: id }; }
    const s = sessions.get(m[1]); if (!s || s.dead) throw err(410, 'session_error');
    if (what === 'tracks/new') return body.sessionDescription ? publish(s, body.sessionDescription.sdp, body.tracks) : pull(s, body.tracks);
    if (what === 'renegotiate') {
      const sdp = sdpTransform.parse(body.sessionDescription.sdp);
      if (!s.connected) { s.connected = true; const live = sdp.media.find((x) => x.port !== 0) ?? sdp.media[0]; await s.transport.connect({ dtlsParameters: { role: live.setup === 'active' ? 'client' : 'server', fingerprints: fingerprints(live, sdp) } }); }
      s.pending = false; for (const r of s.mids) if (r.open && r.consumer.paused) { await r.consumer.resume(); if (r.consumer.kind === 'video') await r.consumer.requestKeyFrame(); }
      return {};
    }
    const find = (mid) => s.mids.find((r) => r.mid === String(mid) && r.open);
    if (what === 'tracks/update') { const out = []; for (const t of body.tracks) { const r = find(t.mid); if (r) await prefer(r, t.simulcast); out.push(r ? { mid: t.mid } : { mid: t.mid, errorCode: 'track_not_found' }); } return { requiresImmediateRenegotiation: false, tracks: out }; }
    if (what === 'tracks/close') { const out = []; for (const t of body.tracks) { const r = find(t.mid); if (r) { r.open = false; r.consumer.close(); } out.push(r ? { mid: t.mid } : { mid: t.mid, errorCode: 'close_track_error' }); } return { requiresImmediateRenegotiation: false, tracks: out }; }
    throw err(404, 'not_found');
  }

  // Cloudflare forgets a track that sends nothing for 30 s.
  const forget = setInterval(async () => { for (const s of sessions.values()) for (const [name, l] of s.local) { if (l.producer.closed) continue; const st = await l.producer.getStats().catch(() => []); const n = st.reduce((x, y) => x + (y.packetsReceived ?? y.packetCount ?? 0), 0); if (n !== l.n) { l.n = n; l.at = Date.now(); } else if (Date.now() - l.at > goneAfterMs) { l.producer.close(); (lab.forgotten ??= []).push(name); if (process.env.TALK) console.log(`     lab: forgot ${name}, ${n} packets`, JSON.stringify(st).slice(0, 300)); } } }, 2_000);
  const server = http.createServer((q, r) => { let raw = ''; q.on('data', (d) => { raw += d; }); q.on('end', async () => {
    const say = (code, o) => { r.writeHead(code, { 'content-type': 'application/json' }); r.end(JSON.stringify(o)); };
    if (q.headers.authorization !== `Bearer ${token}`) return say(401, { errorCode: 'unauthorized', errorDescription: '' });
    try { say(/sessions\/new$/.test(q.url) ? 201 : 200, await handle(q.method, q.url, raw ? JSON.parse(raw) : {})); } catch (e) { if (!e.status) console.error('lab:', e); say(e.status ?? 500, { errorCode: e.errorCode ?? 'internal_error', errorDescription: String(e.message) }); }
  }); });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const lab = { base: `http://127.0.0.1:${server.address().port}`, token, calls, sessions, router,
    /** As if this one had sent nothing for too long. */
    forget: (id) => { for (const l of sessions.get(id)?.local.values() ?? []) l.producer.close(); },
    /** The whole server goes, with everybody's sound. */
    fall: () => { for (const s of sessions.values()) { s.transport?.close(); s.dead = true; } },
    close: () => { clearInterval(forget); server.close(); worker.close(); } };
  return lab;
}
