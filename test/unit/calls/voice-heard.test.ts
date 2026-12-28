// How the other person is really heard: what the browser had to make up, not only the packets that were lost
// (lib/calls/metrics.ts), and when a path that was asked for gives sound (lib/calls/network.ts). 26 Dec 2026.
import { describe, expect, it } from 'vitest';
import { callQualityFromStats, finishCallMetrics, noteVoice, startCallMetrics, type LossCounters } from '@/lib/calls/metrics';
import { arrivals, createSilenceMeter, createSteadyMeter, createVoiceWatch, neverQuiet, OWN_VOICE_GONE_MS, stallLimit, STALL_AFTER_CHANGE_MS, STALL_MS, STALL_VOICE_MS, VOICE_GONE_MS, voiceArrivals, voiceDepartures } from '@/lib/calls/network';

const sound = (o: Partial<Record<string, number>> = {}) => ({ type: 'inbound-rtp', kind: 'audio', id: 'a', packetsLost: 0, packetsReceived: 100, totalSamplesReceived: 96_000, concealedSamples: 0, silentConcealedSamples: 0, fecPacketsReceived: 0, jitterBufferDelay: 9_600, jitterBufferEmittedCount: 96_000, ...o });
const none: LossCounters = new Map();

describe('the voice that is heard', () => {
  it('a call full of holes is poor though no packet was lost: they came too late', () => {
    const first = callQualityFromStats([sound()], none); expect(first.poor).toBe(false); expect(first.voice).toBeNull(); // nothing to compare with yet
    const next = callQualityFromStats([sound({ packetsReceived: 200, totalSamplesReceived: 192_000, concealedSamples: 9_600, fecPacketsReceived: 50, jitterBufferDelay: 38_400, jitterBufferEmittedCount: 192_000 })], first.counters);
    expect(next.poor).toBe(true); expect(next.voice).toEqual({ invented: 0.1, fec: 0.5, bufferMs: 300 });
  });
  it('silence that the browser fills in is not a hole', () => {
    const first = callQualityFromStats([sound()], none);
    const next = callQualityFromStats([sound({ packetsReceived: 200, totalSamplesReceived: 192_000, concealedSamples: 48_000, silentConcealedSamples: 48_000 })], first.counters);
    expect(next.poor).toBe(false); expect(next.voice?.invented).toBe(0);
  });
  it('a browser that does not count it is judged by its packets, as before', () => {
    const bare = (received: number, lost = 0) => [{ type: 'inbound-rtp', kind: 'audio', id: 'a', packetsReceived: received, packetsLost: lost }];
    const first = callQualityFromStats(bare(100), none); const next = callQualityFromStats(bare(200), first.counters);
    expect(next.poor).toBe(false); expect(next.voice).toBeNull(); expect(callQualityFromStats(bare(280, 20), next.counters).poor).toBe(true);
  });
  it('is kept with the call, on this device: mean, worst and how long it waited', () => {
    const m = startCallMetrics('caller', 'audio', 0); noteVoice(m, null); expect(m.voice).toBeUndefined();
    noteVoice(m, { invented: 0.02, fec: null, bufferMs: 100 }); noteVoice(m, { invented: 0.06, fec: 0.4, bufferMs: 200 }); noteVoice(m, { invented: 0.01, fec: 0.2, bufferMs: null });
    expect(m.voice).toMatchObject({ readings: 3, invented: 3, worst: 6 });
    const kept: Record<string, string> = {}; const list = finishCallMetrics(m, { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; } }, 10); expect(list.at(-1)!.voice!.worst).toBe(6);
  });
});

describe('sound on a path', () => {
  it('a pair of candidates that the browser forgets is not something that arrived', () => {
    const pair = (id: string, bytes: number) => ({ type: 'candidate-pair', id, bytesReceived: bytes }); const m = createSilenceMeter();
    expect(m.read(0, arrivals([pair('old', 5_000), pair('new', 0)] as any))).toBe(0);
    expect(m.read(500, arrivals([pair('new', 0)] as any))).toBe(500); // it used to read as heard
    expect(m.read(1000, arrivals([pair('new', 10)] as any))).toBe(0);
  });
  it('counts the packets of voice, and of nothing else', () => {
    expect(voiceArrivals([{ type: 'inbound-rtp', kind: 'audio', packetsReceived: 7 }, { type: 'inbound-rtp', kind: 'video', packetsReceived: 90 }, { type: 'candidate-pair', packetsReceived: 5 }] as any)).toBe(7);
    expect(voiceArrivals(null)).toBe(0);
  });
  it('a voice that never paused and stops is a path that is lost, sooner than a call of which little is known', () => {
    const s = createSteadyMeter(); let v = 0; for (let i = 0; i < 9; i++) expect(s.read(v += 8, 0)).toBe(i > 7);
    expect(s.read(v, 500)).toBe(true); expect(s.read(v, 1600)).toBe(true); expect(stallLimit(1600, 0, true)).toBe(STALL_VOICE_MS);
    const other = createSteadyMeter(); for (let i = 0; i < 20; i++) expect(other.read(i % 3 ? i * 5 : (i - 1) * 5, 0)).toBe(false); // it comes and goes
    expect(stallLimit(60_000, 0, false)).toBe(STALL_MS); expect(stallLimit(2_000, 1_000, true)).toBe(STALL_AFTER_CHANGE_MS);
    expect(STALL_VOICE_MS).toBeGreaterThan(3 * 411); // the longest pause read at the edge of coverage
  });
});

describe('a voice that stops on a path that works', () => {
  const run = (w: ReturnType<typeof createVoiceWatch>, from: number, ms: number, o: { voice?: (t: number) => number; silent?: number; expected?: boolean } = {}) => {
    const at: number[] = []; for (let t = from; t <= from + ms; t += 500) if (w.read(t, o.voice?.(t) ?? 40, o.silent ?? 0, o.expected ?? true)) at.push(t - from); return at;
  };
  it('is noticed once, after six seconds, whether it came before or never did', () => {
    expect(run(createVoiceWatch(), 0, 12_000)).toEqual([VOICE_GONE_MS]);
    expect(run(createVoiceWatch(), 0, 12_000, { voice: () => 0 })).toEqual([VOICE_GONE_MS]);
  });
  it('a voice that comes, a microphone that is off and a path that is gone are not that', () => {
    expect(run(createVoiceWatch(), 0, 30_000, { voice: (t) => t / 60 })).toEqual([]);
    expect(run(createVoiceWatch(), 0, 30_000, { expected: false })).toEqual([]);
    expect(run(createVoiceWatch(), 0, 30_000, { silent: STALL_MS })).toEqual([]);
  });
  it('our own voice is known to be gone in half the time, and only while something should leave', () => {
    expect(run(createVoiceWatch(OWN_VOICE_GONE_MS), 0, 12_000)).toEqual([OWN_VOICE_GONE_MS]);
    expect(voiceDepartures([{ type: 'outbound-rtp', kind: 'audio', packetsSent: 7 }, { type: 'outbound-rtp', kind: 'video', packetsSent: 9 }, { type: 'inbound-rtp', kind: 'audio', packetsReceived: 5 }])).toBe(7); expect(voiceDepartures(null)).toBe(0);
    const mic = { readyState: 'live' as const, muted: false, enabled: true }; const chrome = 'Mozilla/5.0 Chrome/159.0 Safari/537.36'; const safari = 'Mozilla/5.0 Version/26.0 Safari/605.1.15';
    expect([neverQuiet(mic, safari), neverQuiet({ ...mic, enabled: false }, chrome), neverQuiet({ ...mic, enabled: false }, safari)]).toEqual([true, true, false]);
    for (const off of [null, undefined, { ...mic, muted: true }, { ...mic, readyState: 'ended' as const }]) expect(neverQuiet(off, chrome)).toBe(false); // another app has it, or there is none
  });
  it('a page that slept starts to count again, and a call is cured three times at most', () => {
    const w = createVoiceWatch(); run(w, 0, 4_000); expect(run(w, 60_000, 4_000)).toEqual([]);
    expect(run(createVoiceWatch(), 0, 300_000).length).toBe(3);
  });
});
