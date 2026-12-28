// The length of the voice packets of a running call (lib/calls/packets.ts), what is sent at each level (lib/calls/send.ts)
// and the description given back to the browser (lib/calls/sdp.ts). In real browsers: scripts/calls/change-engines.mjs.
import { describe, expect, it, vi } from 'vitest';
import chrome from '../../fixtures/calls/chrome-159-descriptions.json';
import { inTurn } from '@/lib/calls/in-turn';
import { packetMsOf, setPacketMs, withPacketMs } from '@/lib/calls/packets';
import { agreedOnly, answerWay, answerable, dtlsRole, withoutProbes } from '@/lib/calls/sdp';
import { callPacketsOn, sendAs, VOICE_PLAN } from '@/lib/calls/send';
import { sealableVideo } from '@/lib/calls/seal/codec';
import { createSendController, THIN_LOSS, THIN_QUEUE_MS } from '@/lib/calls/adapt';

const { offer, answer } = chrome;
const part = (sdp: string, kind: string) => sdp.split(/\r\n(?=m=)/).find((s) => s.startsWith(`m=${kind}`))!;
const pts = (sdp: string, kind: string) => part(sdp, kind).split('\r\n')[0].split(' ').slice(3);

describe('the description of the other side, given back', () => {
  it('asks for a length in the sound and touches nothing else', () => {
    const out = withPacketMs(withPacketMs(answer, 40), 60);
    expect(part(out, 'audio').match(/^a=(max)?ptime:.*$/gm)).toEqual(['a=ptime:60', 'a=maxptime:60']);
    expect(part(out, 'video')).toBe(part(answer, 'video'));
    expect(out.split('\r\n').filter((l) => !/ptime:/.test(l))).toEqual(answer.split('\r\n'));
  });
  it('does not bring back a codec that this side did not take', () => {
    // They offered VP9 and AV1; our answer was sealable, without them.
    const ours = sealableVideo(answer); const back = agreedOnly(offer, ours, { as: 'answer', to: ours });
    expect(pts(offer, 'video').length).toBeGreaterThan(pts(ours, 'video').length);
    expect(pts(back, 'video')).toEqual(pts(offer, 'video').filter((p) => pts(ours, 'video').includes(p)));
    expect(back).not.toMatch(/VP9|AV1/);
    expect(back).toMatch(/a=rtpmap:\d+ VP8/);
  });
  it('gives each side its own part in the encryption, or none to choose', () => {
    expect(dtlsRole(answer, offer)).toBe('active'); // we answered
    expect(dtlsRole(offer, answer)).toBe('passive'); // we offered with actpass
    expect(dtlsRole(offer, offer)).toBeNull();
    expect(agreedOnly(offer, answer, { as: 'answer', to: answer }).match(/a=setup:\w+/g)).toEqual(Array(3).fill('a=setup:passive'));
    expect(agreedOnly(offer, answer, { as: 'offer' }).match(/a=setup:\w+/g)).toEqual(Array(3).fill('a=setup:actpass'));
  });
  it('answers within what is offered', () => {
    expect(answerWay('sendrecv', 'sendrecv')).toBe('sendrecv');
    expect(answerWay('recvonly', 'sendrecv')).toBe('sendonly');
    expect(answerWay('sendonly', 'sendrecv')).toBe('recvonly');
    expect(answerWay('recvonly', 'recvonly')).toBe('inactive');
    // We answered a video call with voice only: our own offer only receives pictures.
    expect(part(agreedOnly(offer, answer, { as: 'answer', to: answer }), 'video')).toMatch(/a=sendonly/);
  });
  it('leaves the certificate, and takes no address with it', () => {
    const with1 = answer.replace('a=mid:0', 'a=candidate:1 1 udp 1 10.0.0.1 9 typ host\r\na=end-of-candidates\r\na=mid:0');
    const back = agreedOnly(with1, offer, { as: 'answer', to: offer });
    expect(back).not.toMatch(/candidate/);
    expect(back.match(/a=fingerprint:.*/g)).toEqual(answer.match(/a=fingerprint:.*/g));
  });
});

/** A connection that keeps the rules of the browser about what can follow what. */
function connection(o: { refuses?: boolean; local?: string; remote?: string; up?: boolean } = {}) {
  const pc: any = {
    signalingState: 'stable', connectionState: o.up === false ? 'connecting' : 'connected', localDescription: { type: 'offer', sdp: o.local ?? offer }, remoteDescription: { type: 'answer', sdp: o.remote ?? answer }, calls: [] as string[], sent: [] as any[],
    createOffer: async () => ({ type: 'offer', sdp: o.local ?? offer }),
    setLocalDescription: async (d: any) => { pc.calls.push(`local ${d.type}`); if (d.type === 'rollback') { pc.signalingState = 'stable'; return; } if (pc.signalingState !== 'stable') throw new Error('InvalidStateError'); pc.signalingState = 'have-local-offer'; pc.pending = d; },
    setRemoteDescription: async (d: any) => { pc.calls.push(`remote ${d.type}`); if (o.refuses) throw new Error('not here'); if (pc.signalingState !== 'have-local-offer') throw new Error('InvalidStateError'); pc.signalingState = 'stable'; pc.localDescription = pc.pending; pc.remoteDescription = d; },
    getSenders: () => [{ track: { kind: 'audio' }, replaceTrack: async () => {}, getParameters: () => ({ encodings: [{}] }), setParameters: async (p: any) => { pc.sent.push(p.encodings[0].maxBitrate); } }],
  };
  return pc;
}

describe('packets of a running call', () => {
  it('change without a word to the other side, and back', async () => {
    const pc = connection(); const tune = vi.fn((s: string) => s);
    expect(await setPacketMs(pc, 60, tune)).toBe(true);
    expect(pc.remoteDescription.sdp).toMatch(/a=ptime:60/); expect(packetMsOf(pc)).toBe(60); expect(tune).toHaveBeenCalledTimes(1);
    expect(await setPacketMs(pc, 20, tune)).toBe(true);
    expect(pc.remoteDescription.sdp).toMatch(/a=ptime:20/); expect(pc.remoteDescription.sdp).not.toMatch(/ptime:60/);
    expect(await setPacketMs(pc, 20, tune)).toBe(true); // already
    expect(pc.calls).toEqual(['local offer', 'remote answer', 'local offer', 'remote answer']);
  });
  it('stay as they were in a browser that does not take it, and the connection too', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {}); const pc = connection({ refuses: true });
    expect(await setPacketMs(pc, 60)).toBe(false);
    expect(pc.signalingState).toBe('stable'); expect(packetMsOf(pc)).toBe(20); expect(pc.calls.at(-1)).toBe('local rollback'); warn.mockRestore();
  });
  it('are left alone before there is a path, and with no connection', async () => {
    const pc = connection({ up: false }); expect(await setPacketMs(pc, 60)).toBe(false); expect(pc.calls).toEqual([]);
    expect(await setPacketMs(null, 60)).toBe(false);
  });
  it('are not asked for when this side has a camera that nobody agreed on: trying would leave the voice cut', async () => {
    const pc = connection(); const voiceOnly = answer.split(/\r\n(?=m=)/).filter((x) => !x.startsWith('m=video')).join('\r\n') + '\r\n'; pc.remoteDescription = { type: 'answer', sdp: voiceOnly };
    expect(answerable(offer, voiceOnly)).toBe(false); expect(answerable(offer, answer)).toBe(true);
    expect(await setPacketMs(pc, 60)).toBe(false); expect(pc.calls).toEqual([]); expect(packetMsOf(pc)).toBe(20);
  });
  it('two changes at once go one after the other, and the last one stays', async () => {
    const pc = connection(); const got = await Promise.all([setPacketMs(pc, 60), setPacketMs(pc, 40), setPacketMs(pc, 60)]);
    expect(got).toEqual([true, true, true]); expect(pc.signalingState).toBe('stable'); expect(packetMsOf(pc)).toBe(60);
  });
  it('one that fails does not stop the next', async () => {
    const pc = {}; const order: number[] = [];
    const a = inTurn(pc, async () => { await new Promise((r) => setTimeout(r, 5)); order.push(1); throw new Error('x'); }).catch(() => 'failed');
    const b = inTurn(pc, async () => { order.push(2); return 'ok'; });
    expect(await a).toBe('failed'); expect(await b).toBe('ok'); expect(order).toEqual([1, 2]);
  });
});

describe('a call without pictures', () => {
  const voiceOnly = (sdp: string) => sdp.split(/\r\n(?=m=)/).filter((x) => !x.startsWith('m=video')).join('\r\n');
  it('does not ask the browser to probe the network, and nothing else is taken away', () => {
    const sdp = voiceOnly(offer); const out = withoutProbes(sdp);
    expect(sdp).toMatch(/transport-cc/); expect(out).not.toMatch(/transport-(wide-)?cc/);
    expect(sdp.split('\r\n').filter((l) => !out.split('\r\n').includes(l)).every((l) => /transport-(wide-)?cc/.test(l))).toBe(true);
    expect(out).toMatch(/useinbandfec=1/); expect(out).toMatch(/ssrc-audio-level/);
  });
  it('with pictures it does: the browser needs it to choose their size', () => { expect(withoutProbes(offer)).toBe(offer); });
});

describe('what is sent at each level', () => {
  it('longer packets carry more voice; where they cannot be longer, the voice is the one of before', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const pc = connection(); await sendAs(pc, { level: 'voice', packets: true }); expect(packetMsOf(pc)).toBe(60); expect(pc.sent.at(-1)).toBe(24_000);
    await sendAs(pc, { level: 'voice', thin: true, packets: true }); expect(pc.sent.at(-1)).toBe(16_000);
    await sendAs(pc, { level: 'light', packets: true }); expect(packetMsOf(pc)).toBe(40); expect(pc.sent.at(-1)).toBe(24_000);
    await sendAs(pc, { level: 'full', packets: true }); expect(packetMsOf(pc)).toBe(20); expect(pc.sent.at(-1)).toBe(32_000);
    const no = connection({ refuses: true }); await sendAs(no, { level: 'voice', packets: true }); expect(packetMsOf(no)).toBe(20); expect(no.sent.at(-1)).toBe(16_000);
    const off = connection(); await sendAs(off, { level: 'voice', packets: false }); expect(off.calls).toEqual([]); expect(off.sent).toEqual([16_000]);
    warn.mockRestore();
  });
  it('each step down takes less of the road than the one before', () => {
    const onTheRoad = (p: { bitrate: number; ms: number }) => p.bitrate + (95 * 8 * 1000) / p.ms;
    const all = [VOICE_PLAN.full, VOICE_PLAN.light, VOICE_PLAN.voice, VOICE_PLAN.thin].map(onTheRoad);
    expect([...all].sort((a, b) => b - a)).toEqual(all);
    expect(onTheRoad(VOICE_PLAN.voice)).toBeLessThan(onTheRoad({ bitrate: 16_000, ms: 20 }));
  });
  it('can be taken away without touching the code', () => {
    expect(callPacketsOn('0xabc', undefined)).toBe(true); expect(callPacketsOn('0xabc', '0')).toBe(false);
  });
  it('the least voice only when the voice alone still does not arrive, and not for what the picture drowned', () => {
    const c = createSendController(0); const r = (at: number, loss: number) => ({ estimateKbps: 30, voiceLoss: loss, videoLoss: null, reportAt: at });
    let t = 0; for (; c.level() !== 'voice'; t += 1000) c.read(t, r(t, 0.5));
    for (const end = t + 4000; t < end; t += 1000) c.read(t, r(t, 0.5));
    expect(c.thin()).toBe(false);
    for (const end = t + 9000; t < end; t += 1000) c.read(t, { ...r(t, THIN_LOSS + 0.05), rttMs: 700 });
    expect(c.thin()).toBe(false); // the radio loses that; it is not that it does not fit
    for (const end = t + 6000; t < end; t += 1000) c.read(t, { ...r(t, THIN_LOSS + 0.05), rttMs: 700 + THIN_QUEUE_MS });
    expect(c.thin()).toBe(true); expect(c.level()).toBe('voice');
    for (; c.level() === 'voice' && t < 400_000; t += 1000) c.read(t, { estimateKbps: 300, voiceLoss: 0, videoLoss: 0, rttMs: 60, reportAt: t });
    expect(c.level()).toBe('light'); expect(c.thin()).toBe(false);
  });
});
