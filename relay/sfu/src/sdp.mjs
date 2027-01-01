/**
 * The words of WebRTC (SDP) for what the app uses and nothing else: an offer with one voice in Opus and one or two pictures in VP8, each in
 * several sizes, and offers of ours with what each one receives. It comes from a browser that anybody may have changed, so what is not as
 * expected is refused here, and what mediasoup is given is made again from its parts.
 */
import sdpTransform from 'sdp-transform';

export class Refused extends Error { constructor(status, code) { super(code); this.status = status; this.code = code; } }
const wrong = (code = 'invalid_sdp') => { throw new Refused(406, code); };
const MID = /^[A-Za-z0-9_-]{1,32}$/, RID = /^[a-c]$/;
const FEEDBACK = new Set(['nack', 'nack pli', 'ccm fir', 'goog-remb', 'transport-cc']);
const num = (v, least, most) => (Number.isInteger(v) && v >= least && v <= most ? v : wrong());

export function read(text) {
  let sdp; try { sdp = sdpTransform.parse(text); } catch { return wrong(); }
  if (!Array.isArray(sdp.media) || !sdp.media.length || sdp.media.length > 2_000) return wrong();
  return sdp;
}
export function fingerprint(sdp, m = sdp.media.find((x) => x.port !== 0) ?? sdp.media[0]) {
  const f = m.fingerprint ?? sdp.fingerprint, hash = String(f?.hash ?? '').toUpperCase();
  if (String(f?.type).toLowerCase() !== 'sha-256' || !/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(hash)) return wrong('invalid_fingerprint');
  return [{ algorithm: 'sha-256', value: hash }];
}
/** Who begins the DTLS, by what the browser answers. */
export const role = (sdp) => ((sdp.media.find((x) => x.port !== 0) ?? sdp.media[0]).setup === 'active' ? 'client' : 'server');

/** One line of an offer, as what mediasoup asks for to receive it. `known`: what it understands of what goes at the beginning of each packet. */
export function incoming(m, session, known) {
  if (!['audio', 'video'].includes(m.type) || !MID.test(String(m.mid))) return wrong();
  const codec = (m.rtp ?? []).find((r) => (m.type === 'audio' ? /^opus$/i : /^VP8$/i).test(r.codec)); if (!codec) return wrong('unsupported_codec');
  const pt = num(codec.payload, 96, 127), fmtp = (m.fmtp ?? []).map((f) => ({ pt: f.payload, kv: Object.fromEntries(String(f.config).slice(0, 400).split(';').map((x) => x.trim().split('=')).filter(([k]) => /^[a-z-]{1,30}$/i.test(k)).map(([k, v]) => [k, /^\d{1,9}$/.test(v ?? '') ? Number(v) : String(v ?? '').slice(0, 40)])) }));
  const rtx = m.type === 'video' ? fmtp.find((f) => f.kv.apt === pt && f.pt !== pt)?.pt : undefined; if (rtx !== undefined) num(rtx, 96, 127);
  const rtcpFeedback = (m.rtcpFb ?? []).filter((f) => f.payload === pt).map((f) => `${f.type}${f.subtype ? ` ${f.subtype}` : ''}`).filter((f) => FEEDBACK.has(f)).map((f) => { const [type, parameter] = f.split(' '); return { type, ...(parameter ? { parameter } : {}) }; });
  const headerExtensions = (m.ext ?? []).filter((e) => known(m.type, e.uri)).map((e) => ({ uri: e.uri, id: num(e.value, 1, 14) }));
  // `a` is the largest, in whatever order they are offered.
  const rids = m.simulcast ? [...new Set(String(m.simulcast.list1 ?? '').replace(/~/g, '').split(';'))].sort() : null;
  if (rids && (!rids.length || rids.length > 3 || !rids.every((r) => RID.test(r)))) return wrong();
  const ssrc = rids ? null : num(Number(m.ssrcs?.[0]?.id), 1, 0xffffffff);
  const cname = `${session.slice(0, 8)}`;
  return {
    mid: String(m.mid), kind: m.type, pt, rtx, rids,
    rtpParameters: {
      mid: String(m.mid), headerExtensions, rtcp: { cname },
      codecs: [{ mimeType: m.type === 'audio' ? 'audio/opus' : 'video/VP8', payloadType: pt, clockRate: m.type === 'audio' ? 48_000 : 90_000, ...(m.type === 'audio' ? { channels: 2 } : {}), parameters: m.type === 'audio' ? opus(fmtp.find((f) => f.pt === pt)?.kv) : {}, rtcpFeedback },
        ...(rtx === undefined ? [] : [{ mimeType: 'video/rtx', payloadType: rtx, clockRate: 90_000, parameters: { apt: pt }, rtcpFeedback: [] }])],
      encodings: rids ? [...rids].reverse().map((rid) => ({ rid, scalabilityMode: 'L1T3' })) : [{ ssrc, ...(m.type === 'audio' ? { dtx: true } : {}) }],
    },
  };
}
const opus = (kv = {}) => Object.fromEntries(Object.entries({ minptime: 10, useinbandfec: 1, ...kv }).filter(([k, v]) => ['minptime', 'useinbandfec', 'usedtx', 'maxaveragebitrate', 'maxplaybackrate', 'stereo'].includes(k) && Number.isInteger(v)));

const codecs = (p) => p.codecs.flatMap((c) => [
  `a=rtpmap:${c.payloadType} ${c.mimeType.split('/')[1]}/${c.clockRate}${c.channels > 1 ? `/${c.channels}` : ''}`,
  ...(Object.keys(c.parameters ?? {}).length ? [`a=fmtp:${c.payloadType} ${Object.entries(c.parameters).map(([k, v]) => `${k}=${v}`).join(';')}`] : []),
  ...(c.rtcpFeedback ?? []).map((f) => `a=rtcp-fb:${c.payloadType} ${f.type}${f.parameter ? ` ${f.parameter}` : ''}`),
]);
const begin = (mids) => ['v=0', 'o=ledger 1 1 IN IP4 0.0.0.0', 's=-', 't=0 0', 'a=ice-lite', `a=group:BUNDLE ${mids.join(' ')}`, 'a=msid-semantic: WMS *'];
/** Where this server is. Everything travels together, so only the first line says it. */
function place(t) {
  const i = t.iceParameters, f = t.dtlsParameters.fingerprints.find((x) => x.algorithm === 'sha-256');
  return { ice: [`a=ice-ufrag:${i.usernameFragment}`, `a=ice-pwd:${i.password}`, `a=fingerprint:sha-256 ${f.value}`],
    ways: [...t.iceCandidates.map((c) => `a=candidate:${c.foundation} 1 ${c.protocol} ${c.priority} ${c.address ?? c.ip} ${c.port} typ host${c.tcpType ? ` tcptype ${c.tcpType}` : ''}`), 'a=end-of-candidates'] };
}
const line = (kind, pts) => [`m=${kind} 9 UDP/TLS/RTP/SAVPF ${pts.join(' ')}`, 'c=IN IP4 0.0.0.0'];

export function answerOf(transport, all) {
  const p = place(transport), out = begin(all.map((x) => x.mid));
  all.forEach((x, n) => out.push(...line(x.kind, [x.pt, ...(x.rtx === undefined ? [] : [x.rtx])]), ...p.ice, 'a=setup:passive', `a=mid:${x.mid}`, 'a=recvonly', 'a=rtcp-mux', 'a=rtcp-rsize',
    ...x.rtpParameters.headerExtensions.map((e) => `a=extmap:${e.id} ${e.uri}`), ...codecs(x.rtpParameters), ...(x.rids ? [...x.rids.map((r) => `a=rid:${r} recv`), `a=simulcast:recv ${x.rids.join(';')}`] : []), ...(n ? [] : p.ways)));
  return `${out.join('\r\n')}\r\n`;
}
/**
 * To know how much fits, mediasoup sends packets that are of nobody, always with these numbers. A browser that has not been told of them throws them away without
 * saying that they came: in Firefox the server believed that everything was lost, brought the road down to 30 kbps, and that person saw nobody in the whole
 * call (1 January 2027). After the first picture, because there it is always in the same place.
 */
const probe = ({ rtpParameters: r }) => ({ mid: 'probator', kind: 'video', open: true, rtpParameters: { codecs: [{ ...r.codecs[0], payloadType: 127 }], headerExtensions: r.headerExtensions, encodings: [{ ssrc: 1234 }] } });
/** `lines`: [{ mid, kind, open, rtpParameters }], every one that there has ever been, because a line never goes away: it stays closed. */
export function offerOf(transport, given) {
  const video = given.findIndex((x) => x.kind === 'video'), lines = video < 0 ? given : given.toSpliced(video + 1, 0, probe(given[video]));
  const p = place(transport), out = begin(lines.map((x) => x.mid));
  lines.forEach((x, n) => {
    const r = x.rtpParameters, e = r.encodings[0];
    out.push(...line(x.kind, r.codecs.map((c) => c.payloadType)), ...p.ice, 'a=setup:actpass', `a=mid:${x.mid}`, x.open ? 'a=sendonly' : 'a=inactive', 'a=rtcp-mux', 'a=rtcp-rsize', ...r.headerExtensions.map((h) => `a=extmap:${h.id} ${h.uri}`), ...codecs(r),
      `a=msid:${x.mid} t${x.mid}`, ...(e.rtx ? [`a=ssrc-group:FID ${e.ssrc} ${e.rtx.ssrc}`] : []), `a=ssrc:${e.ssrc} cname:s`, ...(e.rtx ? [`a=ssrc:${e.rtx.ssrc} cname:s`] : []), ...(n ? [] : p.ways));
  });
  return `${out.join('\r\n')}\r\n`;
}
