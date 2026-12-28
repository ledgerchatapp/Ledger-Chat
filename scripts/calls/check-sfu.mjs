// scripts/calls/check-sfu.mjs: are the two keys of Cloudflare Realtime SFU right, and does it take what the app offers?
//   CLOUDFLARE_SFU_APP_ID=… CLOUDFLARE_SFU_APP_TOKEN=… node scripts/calls/check-sfu.mjs
// On Windows PowerShell: $env:CLOUDFLARE_SFU_APP_ID='…'; $env:CLOUDFLARE_SFU_APP_TOKEN='…'; node scripts/calls/check-sfu.mjs
// It opens one session with nobody in it, which goes by itself, and moves no sound: it costs nothing. It prints no key.
import { randomBytes } from 'node:crypto';
const id = (process.env.CLOUDFLARE_SFU_APP_ID || '').trim(); const token = (process.env.CLOUDFLARE_SFU_APP_TOKEN || '').trim(); const base = process.env.SFU_BASE || 'https://rtc.live.cloudflare.com/v1';
if (!id || !token) { console.error('Put CLOUDFLARE_SFU_APP_ID and CLOUDFLARE_SFU_APP_TOKEN in the environment.'); process.exit(1); }
let bad = 0; const say = (ok, words) => { if (!ok) bad += 1; console.log(`${ok ? 'ok  ' : 'FAIL'} ${words}`); return ok; };
async function ask(method, path, body) {
  const from = Date.now();
  try { const r = await fetch(`${base}/apps/${id}${path}`, { method, headers: { authorization: `Bearer ${token}`, ...(body ? { 'content-type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(10_000) }); return { status: r.status, ms: Date.now() - from, body: await r.json().catch(() => ({})) }; } catch (e) { return { status: 0, ms: Date.now() - from, body: { errorCode: String(e?.cause?.code ?? e?.name ?? e) } }; }
}
/** What the app offers: voice in Opus, camera in three sizes and screen in two, in VP8 (lib/calls/sfu/room.ts). */
const hex = randomBytes(32).toString('hex').toUpperCase().match(/../g).join(':'); const ice = [`a=ice-ufrag:${randomBytes(3).toString('hex')}`, `a=ice-pwd:${randomBytes(16).toString('hex')}`, `a=fingerprint:sha-256 ${hex}`, 'a=setup:actpass'];
const video = (mid, rids) => ['m=video 9 UDP/TLS/RTP/SAVPF 96 97', 'c=IN IP4 0.0.0.0', ...ice, `a=mid:${mid}`, 'a=extmap:3 http://www.ietf.org/id/draft-holmer-rmcat-transport-wide-cc-extensions-01', 'a=extmap:4 urn:ietf:params:rtp-hdrext:sdes:mid', 'a=extmap:10 urn:ietf:params:rtp-hdrext:sdes:rtp-stream-id', 'a=extmap:11 urn:ietf:params:rtp-hdrext:sdes:repaired-rtp-stream-id', 'a=sendonly', `a=msid:- track${mid}`, 'a=rtcp-mux', 'a=rtcp-rsize', 'a=rtpmap:96 VP8/90000', 'a=rtcp-fb:96 transport-cc', 'a=rtcp-fb:96 ccm fir', 'a=rtcp-fb:96 nack', 'a=rtcp-fb:96 nack pli', 'a=rtpmap:97 rtx/90000', 'a=fmtp:97 apt=96', ...rids.map((r) => `a=rid:${r} send`), `a=simulcast:send ${rids.join(';')}`];
const sdp = `${['v=0', 'o=- 1 2 IN IP4 127.0.0.1', 's=-', 't=0 0', 'a=group:BUNDLE 0 1 2', 'a=msid-semantic: WMS', 'm=audio 9 UDP/TLS/RTP/SAVPF 111', 'c=IN IP4 0.0.0.0', ...ice, 'a=mid:0', 'a=extmap:3 http://www.ietf.org/id/draft-holmer-rmcat-transport-wide-cc-extensions-01', 'a=extmap:4 urn:ietf:params:rtp-hdrext:sdes:mid', 'a=sendonly', 'a=msid:- track0', 'a=rtcp-mux', 'a=rtpmap:111 opus/48000/2', 'a=rtcp-fb:111 transport-cc', 'a=fmtp:111 minptime=10;useinbandfec=1', 'a=ssrc:1234567 cname:check', ...video(1, ['c', 'b', 'a']), ...video(2, ['b', 'a'])].join('\r\n')}\r\n`;

const open = await ask('POST', '/sessions/new'); const session = open.body.sessionId;
if (!say(!!session, session ? `the keys are right: a session was opened in ${open.ms} ms` : `no session (HTTP ${open.status}${open.body.errorCode ? `, ${open.body.errorCode}` : ''}). ${open.status === 401 || open.status === 403 ? 'The token is not of this app: copy it again from Realtime › SFU, and not from TURN.' : open.status === 404 ? 'There is no app with this ID.' : 'Is there internet?'}`)) process.exit(1);
const made = await ask('POST', `/sessions/${session}/tracks/new`, { sessionDescription: { type: 'offer', sdp }, tracks: [['0', 'a'], ['1', 'v'], ['2', 's']].map(([mid, trackName]) => ({ location: 'local', mid, trackName })) });
const answer = made.body.sessionDescription?.sdp ?? '';
if (say(answer.startsWith('v=0') && !made.body.tracks?.some((t) => t.errorCode), `voice, camera and screen are taken${made.body.errorCode ? `: ${made.body.errorCode}` : ''} (${made.ms} ms)`)) {
  say(/a=rtpmap:\d+ opus\/48000/i.test(answer), 'the voice in Opus'); say((answer.match(/a=rtpmap:\d+ VP8\/90000/gi) ?? []).length === 2, 'the pictures in VP8'); say(/a=simulcast:recv [^\r\n]*[abc];[^\r\n]*[abc];[^\r\n]*[abc]/.test(answer), 'the camera in its three sizes');
  say((answer.match(/^a=candidate:/gm) ?? []).length > 0, 'and it says where to send them');
}
const down = await ask('POST', '/sessions/new'); const pull = await ask('POST', `/sessions/${down.body.sessionId}/tracks/new`, { tracks: [{ location: 'remote', sessionId: session, trackName: 'a' }] }); const t = pull.body.tracks?.[0];
say(!!t, `a track that sends nothing yet is answered with "${t?.errorCode ?? 'its line'}", and the app asks again`);
console.log(bad ? '\nSomething is not as the app expects. Send these lines, they hold no key.' : '\nReady. Put the two variables in Railway and deploy: group calls go through Cloudflare from the next one on.');
process.exit(bad ? 1 : 0);
