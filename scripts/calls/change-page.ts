// scripts/calls/change-page.ts: runs in the page of change-engines.mjs. Two ends of a call in one page, with the app's own
// code, and the two things that change on a connection that is running: the length of the voice packets
// (lib/calls/packets.ts) and the path (lib/calls/repath.ts).
import { tuneOpusSdp } from '../../lib/calls/media';
import { sealableVideo } from '../../lib/calls/seal/codec';
import { setPacketMs, type PacketMs } from '../../lib/calls/packets';
import { askForPath, hearPathWord, readPathWord, type PathConn } from '../../lib/calls/repath';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const tune = (sdp: string) => sealableVideo(tuneOpusSdp(sdp));
const TRIP = 40;

/** Chrome gives sound to a few of these at once: each call closes its own. */
const sounds: AudioContext[] = [];
async function media() {
  const ctx = new AudioContext(); sounds.push(ctx); await Promise.race([ctx.resume(), wait(1000)]); const tone = ctx.createOscillator(); const out = ctx.createMediaStreamDestination(); tone.connect(out); tone.start();
  const c = document.createElement('canvas'); c.width = 320; c.height = 180; document.body.append(c); const g = c.getContext('2d')!; let n = 0;
  setInterval(() => { n += 1; for (let i = 0; i < 20; i++) { g.fillStyle = `hsl(${(n * 7 + i * 9) % 360} 80% 50%)`; g.fillRect((i * 16 + n * 5) % 320, (i * 37) % 180, 50, 30); } }, 40);
  return new MediaStream([...out.stream.getTracks(), ...(c as any).captureStream(25).getTracks()]);
}

const stats = async (pc: RTCPeerConnection) => {
  const o = { sent: 0, got: 0, frames: 0, made: 0, total: 0 };
  (await pc.getStats()).forEach((r: any) => {
    if (r.type === 'outbound-rtp' && r.kind === 'audio') o.sent += r.packetsSent ?? 0;
    if (r.type === 'inbound-rtp' && r.kind === 'audio') { o.got += r.packetsReceived ?? 0; o.made += (r.concealedSamples ?? 0) - (r.silentConcealedSamples ?? 0); o.total += r.totalSamplesReceived ?? 0; }
    if (r.type === 'inbound-rtp' && r.kind === 'video') o.frames += r.framesDecoded ?? 0;
  });
  return o;
};
const nameOf = (d: RTCSessionDescription | null) => /^a=ice-ufrag:(\S+)/m.exec(d?.sdp ?? '')?.[1] ?? '';

/**
 * A call that is up. `oldApp`: the side that knows nothing of new paths. `stays`: of two that ask at once, the one whose question
 * stays; the other takes its own back. `camera`: the first side asked for a call of
 * voice, and whoever answers has just turned the camera on: it has a picture that nobody agreed on.
 */
async function up(oldApp: false | 'a' | 'b' = false, camera = false, stays = 'b') {
  const [pa, pb] = [new RTCPeerConnection({ bundlePolicy: 'max-bundle' }), new RTCPeerConnection({ bundlePolicy: 'max-bundle' })];
  const troubles: string[] = []; let tracks = 0; let answered = 0;
  const conn = (me: string, other: string, pc: RTCPeerConnection): PathConn => ({ peer: other, connectionId: 'mc_1', peerConnection: pc, provider: { open: true, disconnected: false, options: { config: {} }, socket: { send: (m: any) => { const src = me; setTimeout(() => void deliver(other, { ...m, src }), TRIP); } } } });
  const ca = conn('a', 'b', pa); const cb = conn('b', 'a', pb);
  const opts = (who: string) => ({ call: 'one', tune, mineStays: who === stays });
  async function deliver(to: string, m: any) {
    const c = to === 'a' ? ca : cb;
    // What PeerJS does with it in every version of the app.
    try { await c.peerConnection!.addIceCandidate(m.payload.candidate); } catch (e) { troubles.push(`the message troubles ${to}: ${String(e).slice(0, 120)}`); }
    if (to === oldApp) return;
    const w = readPathWord(m.payload.hl); if (w) hearPathWord(c, w, opts(to), () => { answered += 1; });
  }
  pa.onicecandidate = (e) => { void pb.addIceCandidate(e.candidate ?? undefined).catch(() => {}); }; pb.onicecandidate = (e) => { void pa.addIceCandidate(e.candidate ?? undefined).catch(() => {}); };
  for (const pc of [pa, pb]) { const el = document.createElement('video'); el.volume = 0.05; el.autoplay = true; el.playsInline = true; document.body.append(el); pc.ontrack = (e) => { tracks += 1; el.srcObject = e.streams[0]; void el.play().catch(() => {}); }; }
  const [ma, mb] = [await media(), await media()];
  pa.createDataChannel('c'); for (const t of camera ? ma.getAudioTracks() : ma.getTracks()) pa.addTrack(t, ma);
  const o = await pa.createOffer(); await pa.setLocalDescription({ type: 'offer', sdp: tune(o.sdp!) });
  // In this order, as PeerJS: with the tracks put after the offer, taking a question back silences nobody and this bench saw nothing.
  for (const t of mb.getTracks()) pb.addTrack(t, mb);
  await pb.setRemoteDescription(pa.localDescription!);
  const r = await pb.createAnswer(); await pb.setLocalDescription({ type: 'answer', sdp: tune(r.sdp!) }); await pa.setRemoteDescription(pb.localDescription!);
  for (const t0 = performance.now(); (pa.connectionState !== 'connected' || pb.connectionState !== 'connected') && performance.now() - t0 < 15_000;) await wait(50);
  await wait(2500); const first = tracks;
  const flow = async (ms = 2500) => {
    const [a, b] = [await stats(pa), await stats(pb)]; const t = performance.now(); await wait(ms); const [x, y] = [await stats(pa), await stats(pb)]; const s = (performance.now() - t) / 1000;
    return { aSends: Math.round((x.sent - a.sent) / s), bSends: Math.round((y.sent - b.sent) / s), aGets: x.got - a.got, bGets: y.got - b.got, aSees: x.frames - a.frames, bSees: y.frames - b.frames, madeMs: [x.made - a.made, y.made - b.made].map((v) => Math.round(v / 48)) };
  };
  return { pa, pb, ca, cb, opts, troubles, flow, names: () => [nameOf(pa.localDescription), nameOf(pb.localDescription)], newTracks: () => tracks - first, answered: () => answered, states: () => `${pa.connectionState}/${pb.connectionState} ${pa.signalingState}/${pb.signalingState}`, end: () => { pa.close(); pb.close(); for (const s of sounds.splice(0)) void s.close(); } };
}

async function packets() {
  const c = await up(); const out: any[] = [{ step: 'before', ...(await c.flow()) }];
  for (const [who, ms] of [['a', 60], ['b', 60], ['a', 40], ['b', 20], ['a', 20]] as [string, PacketMs][]) {
    const ok = await setPacketMs(who === 'a' ? c.pa : c.pb, ms, tune); out.push({ step: `${who} ${ms}`, ok, ...(await c.flow()) });
  }
  const r = { steps: out, tracks: c.newTracks(), states: c.states(), troubles: c.troubles }; c.end(); return r;
}

async function path(who: 'a' | 'b' | 'both' | 'both, b takes it back' | 'old' | 'old, asked by b' | 'mixed') {
  const c = await up(who === 'old' ? 'b' : who === 'old, asked by b' ? 'a' : false, false, who === 'both, b takes it back' ? 'a' : 'b'); const before = c.names(); const t = performance.now(); let ok: boolean[] = [];
  const ask = (x: string) => askForPath(x === 'a' ? c.ca : c.cb, c.opts(x));
  if (who.startsWith('both')) ok = await Promise.all([ask('a'), ask('b')]);
  else if (who === 'mixed') { // everything at once, and again
    const jobs: Promise<boolean>[] = [];
    for (const [i, ms] of ([60, 40, 60, 20, 60] as PacketMs[]).entries()) { jobs.push(setPacketMs(c.pa, ms, tune), setPacketMs(c.pb, ms, tune)); if (i % 2 === 0) jobs.push(ask(i ? 'b' : 'a')); await wait(60); }
    ok = await Promise.all(jobs);
  } else ok = [await ask(who === 'old' ? 'a' : who === 'old, asked by b' ? 'b' : who)];
  const tookMs = Math.round(performance.now() - t); await wait(1200);
  const r = { ok, tookMs, changed: c.names().map((n, i) => n !== before[i]), flow: await c.flow(), tracks: c.newTracks(), states: c.states(), troubles: c.troubles }; c.end(); return r;
}
/** A camera that was turned on while the other side dialled a call of voice: whatever is not taken, the voice goes on. */
async function camera() {
  const c = await up(false, true); const out: any[] = [{ step: 'before', ...(await c.flow()) }];
  for (const ms of [60, 20] as PacketMs[]) { const ok = await setPacketMs(c.pb, ms, tune); out.push({ step: `packets of ${ms}`, ok, ...(await c.flow()) }); }
  for (const who of ['b', 'a']) { const ok = await askForPath(who === 'a' ? c.ca : c.cb, c.opts(who)); await wait(1200); out.push({ step: `a path, asked by ${who === 'a' ? 'who called' : 'who answered'}`, ok, ...(await c.flow()) }); }
  const r = { steps: out, states: c.states(), troubles: c.troubles }; c.end(); return r;
}
(window as any).bench = { packets, path, camera };
