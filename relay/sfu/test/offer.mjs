/** What a browser offers to publish, as the app sends it: voice in Opus, camera in three sizes and screen in two, in VP8. Made up, and with nobody behind. */
import { randomBytes } from 'node:crypto';
const LEVEL = 'a=extmap:1 urn:ietf:params:rtp-hdrext:ssrc-audio-level', EXT = ['a=extmap:2 http://www.webrtc.org/experiments/rtp-hdrext/abs-send-time', 'a=extmap:3 http://www.ietf.org/id/draft-holmer-rmcat-transport-wide-cc-extensions-01', 'a=extmap:4 urn:ietf:params:rtp-hdrext:sdes:mid', 'a=extmap:14 urn:ietf:params:rtp-hdrext:toffset'], RIDS = ['a=extmap:10 urn:ietf:params:rtp-hdrext:sdes:rtp-stream-id', 'a=extmap:11 urn:ietf:params:rtp-hdrext:sdes:repaired-rtp-stream-id'];
export function offer() {
  const head = ['a=ice-ufrag:abcd', 'a=ice-pwd:abcdefghijklmnopqrstuvwx', `a=fingerprint:sha-256 ${randomBytes(32).toString('hex').toUpperCase().match(/../g).join(':')}`, 'a=setup:actpass', 'a=rtcp-mux'];
  const picture = (mid, rids) => ['m=video 9 UDP/TLS/RTP/SAVPF 96 97', 'c=IN IP4 0.0.0.0', ...head, `a=mid:${mid}`, ...EXT, ...RIDS, 'a=sendonly', 'a=rtpmap:96 VP8/90000', 'a=rtcp-fb:96 goog-remb', 'a=rtcp-fb:96 transport-cc', 'a=rtcp-fb:96 nack', 'a=rtcp-fb:96 nack pli', 'a=rtpmap:97 rtx/90000', 'a=fmtp:97 apt=96', ...rids.map((r) => `a=rid:${r} send`), `a=simulcast:send ${rids.join(';')}`];
  return `${['v=0', 'o=- 1 2 IN IP4 127.0.0.1', 's=-', 't=0 0', 'a=group:BUNDLE 0 1 2', 'a=msid-semantic: WMS',
    'm=audio 9 UDP/TLS/RTP/SAVPF 111', 'c=IN IP4 0.0.0.0', ...head, 'a=mid:0', LEVEL, ...EXT, 'a=sendonly', 'a=rtpmap:111 opus/48000/2', 'a=rtcp-fb:111 transport-cc', 'a=fmtp:111 minptime=10;useinbandfec=1', 'a=ssrc:1234 cname:x',
    ...picture(1, ['c', 'b', 'a']), ...picture(2, ['b', 'a'])].join('\r\n')}\r\n`;
}
export const TRACKS = [['0', 'a'], ['1', 'v'], ['2', 's']].map(([mid, trackName]) => ({ location: 'local', mid, trackName }));
