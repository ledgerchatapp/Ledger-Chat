/** The server of the group calls by its door, whole: what it takes, what it refuses, and that nothing that comes to it leaves it worse. */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { config } from '../src/config.mjs';
import { serve } from '../src/server.mjs';
import { BYTES } from '../worker.mjs';
import { readFileSync } from 'node:fs';
import { TRACKS, offer } from './offer.mjs';

const token = 'a-secret-only-for-these-tests-of-forty', plain = { token, host: '127.0.0.1', port: 0, mediaIp: '127.0.0.1', mediaPort: 41_000, announce: null, workers: 2, maxSessions: 40, maxTracks: 3 };
const said = []; let it, base;
const ask = async (method, path, body, auth = `Bearer ${token}`) => { const r = await fetch(`${base}${path}`, { method, headers: { ...(auth ? { authorization: auth } : {}), ...(body === undefined ? {} : { 'content-type': 'application/json' }) }, ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }) }); return { status: r.status, body: await r.json().catch(() => null) }; };
const open = async () => (await ask('POST', '/v1/apps/x/sessions/new')).body.sessionId;
const publish = async (sdp = offer(), tracks = TRACKS, s) => { const id = s ?? (await open()); return { id, ...(await ask('POST', `/v1/apps/x/sessions/${id}/tracks/new`, { sessionDescription: { type: 'offer', sdp }, tracks })) }; };
const pause = (ms) => new Promise((r) => { setTimeout(r, ms); });
before(async () => { it = await serve(plain, { say: (x) => said.push(x), onDied: () => said.push('died') }); base = `http://127.0.0.1:${it.port}`; });
after(() => it.close());

test('only whoever has its secret is listened to, and only for its five orders', async () => {
  for (const auth of ['', 'Bearer ', 'Bearer x', `Bearer ${token} `, token, `Bearer ${token.slice(0, -1)}`]) assert.equal((await ask('POST', '/v1/apps/x/sessions/new', undefined, auth)).status, auth.trim() === `Bearer ${token}` ? 201 : 401, auth);
  assert.equal((await ask('GET', '/health', undefined, '')).status, 200); assert.equal((await ask('GET', '/counts', undefined, '')).status, 401);
  const s = await open(); assert.match(s, /^[0-9a-f]{32}$/);
  for (const [m, p, want] of [['GET', '/v1/apps/x/sessions/new', 405], ['PUT', `/v1/apps/x/sessions/${s}/tracks/new`, 405], ['POST', `/v1/apps/x/sessions/${s}/renegotiate`, 405], ['POST', '/', 404], ['POST', `/v1/apps/x/sessions/${s}/../../x`, 404], ['PUT', `/v1/apps/x/sessions/${'0'.repeat(32)}/renegotiate`, 410], ['POST', '/v1/apps/x/sessions/nobody/tracks/new', 404]]) assert.equal((await ask(m, p)).status, want, `${m} ${p}`);
  assert.equal((await ask('POST', `/v1/apps/x/sessions/${s}/tracks/new`, '{')).status, 400);
  assert.equal(await ask('POST', `/v1/apps/x/sessions/${s}/tracks/new`, `"${'x'.repeat(1_100_000)}"`).then((r) => r.status, () => 413), 413);
});

test('takes a voice, a camera in three sizes and a screen, says where to send them, and asks for nothing that would be told in clear', async () => {
  const { status, body } = await publish(); assert.equal(status, 200); const sdp = body.sessionDescription.sdp;
  assert.match(sdp, /a=rtpmap:111 opus\/48000\/2/); assert.equal((sdp.match(/VP8\/90000/g) ?? []).length, 2); assert.match(sdp, /a=simulcast:recv a;b;c/); assert.match(sdp, /a=simulcast:recv a;b\r/);
  assert.match(sdp, /a=candidate:\S+ 1 udp \d+ 127\.0\.0\.1 4100[01] typ host/); assert.match(sdp, /4100[01] typ host tcptype passive/); assert.match(sdp, /a=ice-lite/); assert.doesNotMatch(sdp, /audio-level|toffset/);
  assert.deepEqual(body.tracks.map((t) => t.trackName), ['a', 'v', 's']);
});

test('nobody publishes twice in one session, nor receives by the one that publishes, and half of a person is nobody', async () => {
  const { id } = await publish(); assert.equal((await publish(offer(), TRACKS, id)).status, 406);
  assert.equal((await ask('POST', `/v1/apps/x/sessions/${id}/tracks/new`, { tracks: [{ sessionId: id, trackName: 'a' }] })).status, 406);
  assert.equal((await ask('PUT', `/v1/apps/x/sessions/${id}/renegotiate`, { sessionDescription: { sdp: offer() } })).status, 406);
  // Two pictures say that they are the same stream: the second one is refused when the first one is already in.
  const same = offer().replace('a=mid:2', 'a=mid:1').replace('BUNDLE 0 1 2', 'BUNDLE 0 1 1'), bad = await publish(same, [TRACKS[0], TRACKS[1], { ...TRACKS[2], mid: '1' }]);
  assert.equal(bad.status, 406); assert.ok(!it.sfu.sessions.has(bad.id));
});

test('whoever is not there yet is said so, and nothing is agreed', async () => {
  const s = await open(), { id } = await publish(), want = (sessionId, trackName) => ({ location: 'remote', sessionId, trackName });
  const r = await ask('POST', `/v1/apps/x/sessions/${s}/tracks/new`, { tracks: [want(id, 'a'), want('f'.repeat(32), 'a'), want(id, '__proto__'), want(null, 'constructor'), {}] });
  assert.equal(r.status, 200); assert.equal(r.body.requiresImmediateRenegotiation, false); assert.deepEqual(r.body.tracks.map((t) => t.errorCode), Array(5).fill('empty_track_error'));
  for (const tracks of [undefined, [], 'x', Array(65).fill(want(id, 'a'))]) assert.equal((await ask('POST', `/v1/apps/x/sessions/${s}/tracks/new`, { tracks })).status, 406);
  assert.deepEqual((await ask('PUT', `/v1/apps/x/sessions/${s}/tracks/update`, { tracks: [{ mid: '9', simulcast: { preferredRid: 'a' } }, { mid: '__proto__' }, null] })).body.tracks.map((t) => t.errorCode), Array(3).fill('track_not_found'));
  assert.deepEqual((await ask('PUT', `/v1/apps/x/sessions/${s}/tracks/close`, { tracks: [{ mid: '9' }] })).body.tracks[0].errorCode, 'close_track_error');
});

test('what comes changed on purpose is refused, nothing of it is written in the answer, and the server goes on', async () => {
  const o = offer(), bads = [
    '', 'v=0', 'x'.repeat(5_000), o.replace(/m=audio[\s\S]*/, ''), o.replace(/a=fingerprint[^\r]*/g, 'a=fingerprint:sha-1 AA:BB'), o.replace(/a=fingerprint[^\r]*/g, ''), o.replace('opus/48000/2', 'PCMU/8000'),
    o.replaceAll('SAVPF 111', 'SAVPF 300').replaceAll(':111', ':300'), o.replace('a=simulcast:send c;b;a', 'a=simulcast:send c;b;a;d'), o.replace('a=simulcast:send c;b;a', 'a=simulcast:send x'), o.replaceAll('extmap:4 ', 'extmap:400 '), o.replace('a=ssrc:1234 cname:x\r\n', ''), o.replace('a=ssrc:1234', 'a=ssrc:99999999999'), o.replace('a=mid:0', 'a=mid:../../x'), o.replaceAll(/a=mid:\d/g, 'a=mid:0'),
  ];
  const before = it.sfu.sessions.size;
  for (const [i, sdp] of bads.entries()) { const r = await publish(sdp); assert.ok([406, 410].includes(r.status), `${i}: ${r.status} ${JSON.stringify(r.body).slice(0, 200)}`); assert.ok(Object.keys(r.body).join() === 'errorCode'); }
  for (const tracks of [null, [], TRACKS.slice(0, 2), [...TRACKS.slice(0, 2), { mid: '2', trackName: 'a' }], [...TRACKS.slice(0, 2), { mid: '2', trackName: 'x' }], [...TRACKS.slice(0, 2), null]]) assert.equal((await publish(o, tracks)).status, 406);
  // What was refused has no place kept: an app that tries again and again would take those of the others.
  assert.equal(it.sfu.sessions.size, before);
  const odd = await publish(o.replace('minptime=10;useinbandfec=1', 'minptime=10;useinbandfec=1;evil=<b>;stereo=x').replace('a=rtcp-fb:111 transport-cc', 'a=rtcp-fb:111 evil one').replace('urn:ietf:params:rtp-hdrext:sdes:mid', 'urn:evil:one')); assert.equal(odd.status, 200); assert.doesNotMatch(odd.body.sessionDescription.sdp, /evil|<b>|stereo/);
  assert.equal((await ask('GET', '/health')).status, 200); assert.ok(!said.includes('died')); assert.ok(said.every((x) => !/[0-9a-f]{32}|\d+\.\d+\.\d+\.\d+/.test(x)), said.join(' | '));
});

test('says of the packets with which it measures the road what they are, once, and in a place that does not move', async () => {
  const { offerOf } = await import('../src/sdp.mjs');
  const t = { iceParameters: { usernameFragment: 'u', password: 'p' }, dtlsParameters: { fingerprints: [{ algorithm: 'sha-256', value: 'AA' }] }, iceCandidates: [] }, ext = [{ id: 4, uri: 'http://www.webrtc.org/experiments/rtp-hdrext/abs-send-time' }, { id: 5, uri: 'http://www.ietf.org/id/draft-holmer-rmcat-transport-wide-cc-extensions-01' }];
  const l = (mid, kind, open = true) => ({ mid, kind, open, rtpParameters: { codecs: [{ mimeType: kind === 'audio' ? 'audio/opus' : 'video/VP8', payloadType: kind === 'audio' ? 100 : 101, clockRate: kind === 'audio' ? 48_000 : 90_000, parameters: {}, rtcpFeedback: [{ type: 'transport-cc' }] }], headerExtensions: ext, encodings: [{ ssrc: 7 + Number(mid) }] } });
  const mids = (lines) => [...offerOf(t, lines).matchAll(/a=mid:(\S+)/g)].map((m) => m[1]);
  assert.deepEqual(mids([l('0', 'audio')]), ['0']); assert.deepEqual(mids([l('0', 'audio'), l('1', 'video')]), ['0', '1', 'probator']);
  const later = [l('0', 'audio'), l('1', 'video', false), l('2', 'audio'), l('3', 'video')]; assert.deepEqual(mids(later), ['0', '1', 'probator', '2', '3']);
  const sdp = offerOf(t, later), part = sdp.split('m=').find((x) => x.includes('a=mid:probator')); assert.match(sdp, /a=group:BUNDLE 0 1 probator 2 3\r/);
  // The numbers are of mediasoup: RtpProbationGenerator.
  assert.match(part, /^video 9 UDP\/TLS\/RTP\/SAVPF 127\r/); assert.match(part, /a=ssrc:1234 /); assert.match(part, /a=rtpmap:127 VP8\/90000/); assert.match(part, /a=rtcp-fb:127 transport-cc/); assert.match(part, /transport-wide-cc/); assert.match(part, /a=sendonly/);
});
test('whoever wants a picture and is given none gets the smallest one; the voice comes first', async () => {
  const { road, LEAST } = await import('../src/road.mjs');
  /** Second by second: what is said to the transport. */
  const play = (seconds, at) => { let s; const said = []; for (let i = 0; i < seconds; i++) { const r = road(s, at(i, said.at(-1)?.least > 0), i * 1_000); s = r.s; if (r.least !== null) said.push({ i, least: r.least }); } return said; };
  assert.deepEqual(play(60, () => ({ starved: false, voice: 10 })), []); assert.deepEqual(play(60, (i) => ({ starved: i % 2 === 0, voice: 10 })), [], 'a second of changing size is nothing');
  // Firefox after a while with only voices: it fits, and the number goes up by itself.
  assert.deepEqual(play(60, (i, on) => ({ starved: i >= 5 && i < 9, voice: 10 })), [{ i: 7, least: LEAST }, { i: 15, least: 0 }]);
  // It falls again each time that it is let go: each try is longer.
  const again = play(200, (i, on) => ({ starved: !on, voice: 10 })); assert.deepEqual(again.slice(0, 4).map((x) => x.i), [2, 10, 13, 37]);
  // A road where it does not fit: out in two seconds, and each time later. And nothing is tried while the voices do not arrive.
  const thin = play(400, (i, on) => ({ starved: true, voice: on ? 5 : 10 })), tries = thin.filter((x) => x.least); assert.ok(thin.every((x, k) => k % 2 === 0 || x.i - thin[k - 1].i <= 2)); assert.ok(tries.length <= 6, `${tries.length} tries`); assert.ok(tries.slice(1).every((x, k) => x.i - tries[k].i >= 10));
  assert.deepEqual(play(60, () => ({ starved: true, voice: 6 })), []);
});
test('there is a number of sessions that it does not go beyond, shared between its processes', async () => {
  for (const id of [...it.sfu.sessions.keys()]) it.sfu.shut(id); const { id: inIt } = await publish(), first = await open();
  // Whoever asks without end only pushes out what asked and never came: there is always a place for somebody else, and nobody who is in a call loses theirs.
  for (let i = 0; i < 60; i++) assert.equal((await ask('POST', '/v1/apps/x/sessions/new')).status, 201);
  assert.equal(it.sfu.sessions.size, plain.maxSessions); assert.ok(it.sfu.sessions.has(inIt)); assert.ok(!it.sfu.sessions.has(first));
  // Full of people who did come, it says so.
  const got = []; for (let i = 0; i < plain.maxSessions + 5; i++) { const o = await ask('POST', '/v1/apps/x/sessions/new'); got.push(o.status); if (o.status === 201) await publish(undefined, undefined, o.body.sessionId); } assert.deepEqual([...new Set(got)], [201, 503]); assert.ok(it.sfu.sessions.size <= plain.maxSessions);
  const lanes = [...it.sfu.sessions.values()].map((s) => s.lane.i); assert.ok(Math.abs(lanes.filter((x) => x === 0).length - lanes.filter((x) => x === 1).length) <= 1);
  for (const id of [...it.sfu.sessions.keys()]) it.sfu.shut(id); assert.deepEqual(it.sfu.counts(), { sessions: 0, people: 0, handed: 0 });
});

test('a connection that nobody comes by goes away, and so does one that nobody uses', async () => {
  const small = await serve({ ...plain, workers: 1, mediaPort: 41_010, times: { comes: 300, idle: 700 } }, { say: () => {} });
  try {
    const at = `http://127.0.0.1:${small.port}/v1/apps/x/sessions`, h = { authorization: `Bearer ${token}` }, a = (await (await fetch(`${at}/new`, { method: 'POST', headers: h })).json()).sessionId; await fetch(`${at}/new`, { method: 'POST', headers: h });
    await fetch(`${at}/${a}/tracks/new`, { method: 'POST', headers: h, body: JSON.stringify({ sessionDescription: { sdp: offer() }, tracks: TRACKS }) });
    assert.equal(small.sfu.sessions.size, 2); await pause(450); assert.deepEqual([...small.sfu.sessions.keys()].includes(a), false); assert.equal(small.sfu.sessions.size, 1); await pause(500); assert.equal(small.sfu.sessions.size, 0);
  } finally { await small.close(); }
});

test('a process that hangs is said, and one that dies is known at once', async () => {
  let died = 0; const one = await serve({ ...plain, workers: 1, mediaPort: 41_020 }, { say: () => {}, onDied: () => { died++; } }), pid = one.sfu.pids[0];
  try {
    process.kill(pid, 'SIGSTOP'); assert.equal((await fetch(`http://127.0.0.1:${one.port}/health`)).status, 503); process.kill(pid, 'SIGCONT'); assert.equal((await fetch(`http://127.0.0.1:${one.port}/health`)).status, 200);
    process.kill(pid, 'SIGKILL'); await pause(300); assert.equal(died, 1);
  } finally { await one.close(); }
});

test('what it is told: a mistake stops it and says which', () => {
  const ok = { SFU_TOKEN: token };
  assert.deepEqual([config(ok).port, config(ok).mediaPort, config(ok).workers, config(ok).announce], [8090, 40_000, 1, null]);
  for (const [bad, words] of [[{}, /SFU_TOKEN/], [{ SFU_TOKEN: 'short' }, /32/], [{ ...ok, SFU_WORKERS: '0' }, /SFU_WORKERS/], [{ ...ok, SFU_WORKERS: '1.5' }, /SFU_WORKERS/], [{ ...ok, SFU_LISTEN: 'x:99999' }, /SFU_LISTEN/], [{ ...ok, SFU_ANNOUNCE: 'a b' }, /SFU_ANNOUNCE/], [{ ...ok, SFU_MEDIA_PORT: '80' }, /SFU_MEDIA_PORT/]]) assert.throws(() => config(bad), words);
  assert.ok(config({ ...ok, SFU_WORKERS: 'auto' }).workers >= 1);
  assert.equal(JSON.parse(readFileSync(new URL('../package.json', import.meta.url))).dependencies.mediasoup, BYTES.version);
});
