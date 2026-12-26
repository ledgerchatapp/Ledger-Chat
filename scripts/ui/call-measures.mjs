// scripts/ui/call-measures.mjs: what each person really hears in a call, measured in the real chat
// (scripts/ui/calls-two-person.mjs with MEASURE). 26 Dec 2026.
//
//   MEASURE=P5,P6 KINDS=audio TIMES=10 node scripts/ui/calls-two-person.mjs http://localhost:3100 <outDir>
//
// Both people are on the same kind of road (scripts/ui/slow-link.mjs), so what one says goes up a bad road and
// comes down another. The roads are in place before the call. SETTLE: seconds the call has to find its level.
//
// «Invented» is the part of the sound that the browser had to make up because nothing arrived in time
// (concealedSamples without the silent ones). A packet that comes too late is a hole too, and packetsLost does
// not count it.
import fs from 'node:fs';
import path from 'node:path';

const SETTLE = Number(process.env.SETTLE || 15); const LISTEN = Number(process.env.LISTEN || 20);

/** Adds up every connection that is up: during a recovery there are two. */
const read = (p) => p.evaluate(async () => {
  const o = { at: performance.now(), total: 0, concealed: 0, silent: 0, events: 0, got: 0, lost: 0, fec: 0, delay: 0, emitted: 0, sent: 0, frames: 0, frozen: 0, lines: 0, rtt: null };
  for (const pc of window.__pcs) if (pc.connectionState === 'connected') (await pc.getStats()).forEach((r) => {
    if (r.type === 'inbound-rtp' && r.kind === 'audio') {
      o.total += r.totalSamplesReceived || 0; o.concealed += r.concealedSamples || 0; o.silent += r.silentConcealedSamples || 0; o.events += r.concealmentEvents || 0;
      o.got += r.packetsReceived || 0; o.lost += r.packetsLost || 0; o.fec += r.fecPacketsReceived || 0; o.delay += r.jitterBufferDelay || 0; o.emitted += r.jitterBufferEmittedCount || 0;
    }
    if (r.type === 'inbound-rtp' && r.kind === 'video') { o.frames += r.framesDecoded || 0; o.frozen += r.totalFreezesDuration || 0; o.lines = Math.max(o.lines, r.frameHeight || 0); }
    if (r.type === 'outbound-rtp' && r.kind === 'audio') o.sent += r.packetsSent || 0;
    if (r.type === 'candidate-pair' && r.nominated && r.currentRoundTripTime) o.rtt = Math.round(r.currentRoundTripTime * 1000);
  });
  return o;
});
const share = (a, b) => (b > 0 ? +((100 * a) / b).toFixed(1) : null);
const between = (a, b, up) => {
  const s = (b.at - a.at) / 1000;
  return {
    invented: share(b.concealed - b.silent - (a.concealed - a.silent), b.total - a.total), hollow: share(b.silent - a.silent, b.total - a.total),
    lost: share(b.lost - a.lost, b.lost - a.lost + b.got - a.got), fec: share(b.fec - a.fec, b.got - a.got), bufferMs: b.emitted > a.emitted ? Math.round((1000 * (b.delay - a.delay)) / (b.emitted - a.emitted)) : null,
    packets: +((b.sent - a.sent) / s).toFixed(1), rttMs: b.rtt, fps: +((b.frames - a.frames) / s).toFixed(1), frozenS: +(b.frozen - a.frozen).toFixed(1), lines: b.lines, ...up,
  };
};

/** TRACE=1: second by second, what one side sends: kbps asked for, packets a second, loss the other reports, round trip. */
const trace = (p, seconds) => p.evaluate(async (n) => {
  const out = []; let was = 0;
  for (let i = 0; i < n; i++) {
    let sent = 0; let loss = null; let rtt = null; let cap = null;
    for (const pc of window.__pcs) if (pc.connectionState === 'connected') { cap = pc.getSenders().find((s) => s.track?.kind === 'audio')?.getParameters().encodings?.[0]?.maxBitrate ?? cap; (await pc.getStats()).forEach((r) => { if (r.type === 'outbound-rtp' && r.kind === 'audio') sent += r.packetsSent; if (r.type === 'remote-inbound-rtp' && r.kind === 'audio') { loss = r.fractionLost; rtt = r.roundTripTime; } }); }
    out.push(`${cap ? cap / 1000 : '?'}k/${sent - was}p/${loss == null ? '-' : Math.round(loss * 100)}%/${rtt == null ? '-' : Math.round(rtt * 1000)}`); was = sent; await new Promise((ok) => setTimeout(ok, 1000));
  }
  return out.join(' ');
}, seconds);

/** RECORD=<dir>: the sound that each one hears, as it comes out of the browser, to be compared with a perfect network (16 kHz, 32-bit). */
const RECORD = process.env.RECORD || '';
const record = (p) => p.evaluate(async () => {
  const track = [...document.querySelectorAll('audio')].map((a) => a.srcObject?.getAudioTracks?.()[0]).find(Boolean);
  const ctx = new AudioContext({ sampleRate: 16000 }); window.__sound = [];
  // Not a worklet: the page only runs scripts of its own (Content-Security-Policy).
  const tap = ctx.createScriptProcessor(4096, 1, 1); tap.onaudioprocess = (e) => window.__sound.push(e.inputBuffer.getChannelData(0).slice()); ctx.createMediaStreamSource(new MediaStream([track])).connect(tap); tap.connect(ctx.destination); window.__soundCtx = ctx;
});
const keepSound = async (p, name) => {
  const b64 = await p.evaluate(async () => { await window.__soundCtx.close(); const n = window.__sound.reduce((x, a) => x + a.length, 0); const all = new Float32Array(n); let i = 0; for (const a of window.__sound) { all.set(a, i); i += a.length; } const u = new Uint8Array(all.buffer); let s = ''; for (let k = 0; k < u.length; k += 32768) s += String.fromCharCode(...u.subarray(k, k + 32768)); return btoa(s); });
  fs.mkdirSync(RECORD, { recursive: true }); fs.writeFileSync(path.join(RECORD, name), Buffer.from(b64, 'base64'));
};

/** One call on one road. `h`: the hands of the bench (dial, answer, wait for the clock). */
export async function measureCall(h, road, profile, kind, { ana, bruno }) {
  road.ana.use(profile); road.bruno.use(profile);
  try {
    await h.ringing(ana, bruno, kind); await bruno.waitForTimeout(700);
    const tap = Date.now(); await h.answer(bruno);
    await h.until(ana, /<call-screen>.*TIME/, 60000); await h.until(bruno, /<call-screen>.*TIME/, 60000);
    const setupMs = Date.now() - tap;
    if (process.env.TRACE) await Promise.all([trace(ana, SETTLE), trace(bruno, SETTLE)]).then((x) => x.forEach((l, i) => console.log(`     ${i ? 'bruno' : 'ana'}: ${l}`)));
    else await ana.waitForTimeout(SETTLE * 1000);
    const roads = () => ({ ana: road.ana.stats().up, bruno: road.bruno.stats().up });
    await h.listen(ana); await h.listen(bruno); if (RECORD) { await record(ana); await record(bruno); }
    const [a0, b0, r0] = [await read(ana), await read(bruno), roads()];
    await ana.waitForTimeout(LISTEN * 1000);
    const [a1, b1, r1] = [await read(ana), await read(bruno), roads()];
    const gaps = { ana: await h.heard(ana), bruno: await h.heard(bruno) };
    if (RECORD) for (const [n, p] of [['ana', ana], ['bruno', bruno]]) await keepSound(p, `${kind}-${profile.name.replaceAll(' ', '-')}-${Date.now() % 1e8}-${n}.f32`);
    const up = (n) => ({ longestGapMs: gaps[n === 'ana' ? 'bruno' : 'ana'].gap, upKbps: +(((r1[n].bytes - r0[n].bytes) * 8) / LISTEN / 1000).toFixed(1) });
    // What Ana hears came up Bruno's road.
    return { setupMs, ana: between(a0, a1, up('bruno')), bruno: between(b0, b1, up('ana')) };
  } finally { road.ana.use(null); road.bruno.use(null); }
}

/** After a call has settled on its road, every path is gone; how long until each hears the other again. */
export async function measureReturn(h, road, profile, kind, { ana, bruno }) {
  road.ana.use(profile); road.bruno.use(profile);
  try {
    await h.ringing(ana, bruno, kind); await bruno.waitForTimeout(700); await h.answer(bruno);
    await h.until(ana, /<call-screen>.*TIME/, 60000); await h.until(bruno, /<call-screen>.*TIME/, 60000); await ana.waitForTimeout(10000);
    await h.listen(ana); await h.listen(bruno); const t = Date.now();
    await h.losePath(); await ana.waitForTimeout(24000);
    const [a, b] = [await h.heard(ana), await h.heard(bruno)];
    const said = async (p) => { const rows = await h.since(p, t); const from = rows.find((x) => /Reconnecting/.test(x[1])); const to = from && rows.find((x) => x[0] > from[0] && !/Reconnecting/.test(x[1])); return from ? [from[0] - t, to ? to[0] - t : null] : null; };
    return { ana: { silentMs: a.gap, nowMs: a.now, words: await said(ana) }, bruno: { silentMs: b.gap, nowMs: b.now, words: await said(bruno) } };
  } finally { road.ana.use(null); road.bruno.use(null); }
}

export const middle = (all) => { const x = all.filter((v) => typeof v === 'number').sort((a, b) => a - b); return x.length ? (x.length % 2 ? x[(x.length - 1) / 2] : +((x[x.length / 2 - 1] + x[x.length / 2]) / 2).toFixed(1)) : null; };
/** The middle value and the worst one of everything two people measured in several calls. */
export function summary(rows) {
  const keys = [...new Set(rows.flatMap((r) => Object.keys(r.ana ?? {})))].filter((k) => k !== 'words'); const o = { calls: rows.length };
  if (rows.some((r) => r.setupMs)) o.setupMs = [middle(rows.map((r) => r.setupMs)), Math.max(...rows.map((r) => r.setupMs || 0))];
  for (const k of keys) { const all = rows.flatMap((r) => [r.ana?.[k], r.bruno?.[k]]).filter((v) => typeof v === 'number'); if (all.length) o[k] = [middle(all), Math.max(...all)]; }
  return o;
}
export function save(dir, name, data) { fs.writeFileSync(path.join(dir, name), JSON.stringify(data, null, 1)); }
