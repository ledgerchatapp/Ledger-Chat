/**
 * lib/calls/metrics.ts
 *
 * Measurements of real calls, kept on this device only (nothing is sent anywhere):
 *   - setupMs:      tap on Call / Answer → the other person's stream arrives
 *   - firstAudioMs: tap on Call / Answer → their voice starts playing
 *   - route, rttMs: direct or through a TURN relay, and the round trip
 *   - path:         the candidate type of the selected pair (host, srflx, prflx or relay)
 *   - resumes:      recoveries after a network change (lib/calls/resume.ts)
 *   - voice:        what was heard of the other person (VoiceHeard below), in readings of 2 s
 *   - heapMb:       JavaScript memory during the call, every 30 s (Chrome and Edge only)
 *
 * The last 10 calls are in sessionStorage ("hl.call.metrics") and in the console as
 * window.__ledgerCalls, for the two-device checks in docs/CALLS.md.
 */

export interface CallMetrics {
  role: 'caller' | 'callee';
  kind: 'audio' | 'video';
  startedAt: number;
  setupMs?: number;
  firstAudioMs?: number;
  route?: 'direct' | 'relay' | 'unknown';
  path?: CandidatePath;
  rttMs?: number | null;
  resumes: number;
  heapMb: number[];
  voice?: VoiceTotals;
  endedAt?: number;
}

/**
 * How the other person was heard. `invented`: the fraction of the sound this browser had to make up, because nothing
 * arrived in time to be played. A packet that comes too late is a hole like one that never came, and packetsLost
 * counts only the second (26 Dec 2026). `fec`: packets that carried a copy of the one before. `bufferMs`: how long the
 * sound waits here before it is played. Null where a browser does not say it.
 */
export interface VoiceHeard { invented: number | null; fec: number | null; bufferMs: number | null }
export interface VoiceTotals { readings: number; /** Mean and worst, in percent. */ invented: number; worst: number; bufferMs: number | null; fec: number | null }

/** Adds a reading to the call's own. */
export function noteVoice(m: CallMetrics | null, v: VoiceHeard | null | undefined): void {
  if (!m || v?.invented == null) return;
  const was = m.voice ?? { readings: 0, invented: 0, worst: 0, bufferMs: null, fec: null };
  const n = was.readings + 1; const pct = v.invented * 100; const tenth = (x: number) => Math.round(x * 100) / 100;
  const mean = (before: number | null, x: number | null) => (x == null ? before : before == null ? tenth(x) : tenth(before + (x - before) / n));
  m.voice = { readings: n, invented: mean(was.invented, pct)!, worst: tenth(Math.max(was.worst, pct)), bufferMs: mean(was.bufferMs, v.bufferMs), fec: mean(was.fec, v.fec == null ? null : v.fec * 100) };
}

export type CandidatePath = 'host' | 'srflx' | 'prflx' | 'relay';

export interface CallRoute {
  kind: 'direct' | 'relay' | 'unknown';
  /** The candidate type that decides the route: relay if either side relays, else the local one. */
  path: CandidatePath | null;
  /** Round trip in 20 ms steps (a jittery number would re-render on every check), or null. */
  rttMs: number | null;
}

const PATHS: CandidatePath[] = ['host', 'srflx', 'prflx', 'relay'];

/**
 * The route of a call from RTCPeerConnection.getStats(): the selected (or nominated, succeeded)
 * candidate pair and its two candidates. Null when no pair has succeeded yet.
 */
export function routeFromStats(stats: { forEach(cb: (r: any) => void): void }): CallRoute | null {
  const candidates: Record<string, any> = {};
  let selectedId: string | null = null;
  let pair: any = null;
  stats.forEach((r: any) => {
    if (r?.type === 'local-candidate' || r?.type === 'remote-candidate') candidates[r.id] = r;
    // Chrome and Safari: transport.selectedCandidatePairId. Firefox: pair.selected.
    if (r?.type === 'transport' && typeof r.selectedCandidatePairId === 'string') selectedId = r.selectedCandidatePairId;
    if (r?.type === 'candidate-pair' && r.state === 'succeeded' && (r.selected || (r.nominated && !pair))) pair = r;
  });
  if (selectedId) {
    stats.forEach((r: any) => { if (r?.type === 'candidate-pair' && r.id === selectedId) pair = r; });
  }
  if (!pair) return null;
  const l = candidates[pair.localCandidateId];
  const r = candidates[pair.remoteCandidateId];
  const lt = PATHS.includes(l?.candidateType) ? (l.candidateType as CandidatePath) : null;
  const rt = PATHS.includes(r?.candidateType) ? (r.candidateType as CandidatePath) : null;
  const path: CandidatePath | null = lt === 'relay' || rt === 'relay' ? 'relay' : lt ?? rt;
  const kind = path === null ? 'unknown' : path === 'relay' ? 'relay' : 'direct';
  const rttMs = typeof pair.currentRoundTripTime === 'number' ? Math.round(pair.currentRoundTripTime * 50) * 20 : null;
  return { kind, path, rttMs };
}

/** Short text for the minimized call: route and how long the call took to connect. */
export function callMetricsLabel(route: Pick<CallRoute, 'path'> | null, m: Pick<CallMetrics, 'setupMs' | 'firstAudioMs'> | null): string {
  const where = route?.path === 'relay' ? 'Relay' : route?.path === 'host' ? 'Local' : route?.path ? 'Direct' : '';
  const secs = (ms?: number) => (typeof ms === 'number' ? `${(ms / 1000).toFixed(1)} s` : '');
  return [where, secs(m?.setupMs)].filter(Boolean).join(' · ');
}

/** Full text for screen readers and the tooltip of the minimized call. */
export function callMetricsDetail(route: Pick<CallRoute, 'path' | 'rttMs'> | null, m: Pick<CallMetrics, 'setupMs' | 'firstAudioMs'> | null): string {
  const parts: string[] = [];
  if (typeof m?.setupMs === 'number') parts.push(`Connected in ${(m.setupMs / 1000).toFixed(1)} s`);
  if (typeof m?.firstAudioMs === 'number') parts.push(`first audio at ${(m.firstAudioMs / 1000).toFixed(1)} s`);
  if (route?.path) parts.push(`route ${route.path === 'relay' ? 'relay (TURN)' : route.path === 'host' ? 'local network (host)' : `direct (${route.path})`}`);
  if (typeof route?.rttMs === 'number') parts.push(`${route.rttMs} ms round trip`);
  return parts.join(', ');
}

const KEY = 'hl.call.metrics';
const MAX = 10;

export function startCallMetrics(role: CallMetrics['role'], kind: CallMetrics['kind'], now = Date.now()): CallMetrics {
  return { role, kind, startedAt: now, resumes: 0, heapMb: [] };
}

export function markSetup(m: CallMetrics | null, now = Date.now()) {
  if (m && m.setupMs === undefined) m.setupMs = now - m.startedAt;
}

export function markFirstAudio(m: CallMetrics | null, now = Date.now()) {
  if (m && m.firstAudioMs === undefined) m.firstAudioMs = now - m.startedAt;
}

export function sampleHeap(m: CallMetrics | null, perf: any = typeof performance !== 'undefined' ? performance : null) {
  const used = perf?.memory?.usedJSHeapSize;
  if (m && typeof used === 'number' && m.heapMb.length < 240) m.heapMb.push(Math.round(used / 1_048_576));
}

export function recentCallMetrics(storage: Pick<Storage, 'getItem'> | null = typeof sessionStorage !== 'undefined' ? sessionStorage : null): CallMetrics[] {
  try {
    const v = JSON.parse(storage?.getItem(KEY) || '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

/** Ends a call's measurements: kept (last 10) and printed once. Calls that never connected are kept too. */
export function finishCallMetrics(
  m: CallMetrics | null,
  storage: Pick<Storage, 'getItem' | 'setItem'> | null = typeof sessionStorage !== 'undefined' ? sessionStorage : null,
  now = Date.now(),
): CallMetrics[] {
  if (!m || m.endedAt) return recentCallMetrics(storage);
  m.endedAt = now;
  const list = [...recentCallMetrics(storage), m].slice(-MAX);
  try {
    storage?.setItem(KEY, JSON.stringify(list));
  } catch {
    /* storage full or unavailable */
  }
  if (typeof window !== 'undefined') {
    (window as any).__ledgerCalls = list;
    console.info('[call-metrics]', { setupMs: m.setupMs, firstAudioMs: m.firstAudioMs, route: m.route, path: m.path, rttMs: m.rttMs, resumes: m.resumes, voice: m.voice, heapMb: m.heapMb.slice(-3) });
  }
  return list;
}

/** Counters of each inbound stream at the last reading. The last ones are only of sound, where the browser gives them. */
export interface StreamCounters { lost: number; received: number; samples?: number; invented?: number; fec?: number; waited?: number; played?: number }
export type LossCounters = Map<string, StreamCounters>;

/** Of the sound of two seconds, the part made up that makes a call read as poor. */
const POOR_VOICE = 0.05;
const number = (x: unknown): number | undefined => (typeof x === 'number' && Number.isFinite(x) ? x : undefined);

/**
 * L13 (18 Dec 2026): is the call's network poor right now? Loss is measured between two readings
 * (it was counted from the start of the call, so a burst in the first seconds kept the call "poor"
 * for good), and the round trip is the selected candidate pair's (any succeeded pair counted, so a
 * far backup pair marked a good route as poor). Over 5 % loss or 400 ms round trip is poor.
 *
 * 26 Dec 2026: so is over 5 % of sound made up here, whatever the packets say. Packets that arrive too late to be
 * played are not lost, and a call full of holes read as good.
 */
export function callQualityFromStats(
  stats: { forEach(cb: (r: any) => void): void },
  previous: LossCounters,
  iceState?: string,
): { poor: boolean; counters: LossCounters; voice: VoiceHeard | null } {
  const counters: LossCounters = new Map();
  let voice: VoiceHeard | null = null;
  let poor = iceState === 'disconnected';
  stats.forEach((r: any) => {
    // How the other side gets us: a call is not good when only one of the two hears well.
    if (r?.type === 'remote-inbound-rtp' && r.fractionLost > 0.1) poor = true;
    if (r?.type !== 'inbound-rtp') return;
    const lost = Number(r.packetsLost) || 0;
    const received = Number(r.packetsReceived) || 0;
    const id = String(r.id ?? r.ssrc ?? '');
    const now: StreamCounters = { lost, received };
    const before = previous.get(id);
    if (r.kind === 'audio') {
      // Silence that is made up after the voice has faded is not counted: there is nothing to hear in it, wrong or right.
      const concealed = number(r.concealedSamples);
      now.samples = number(r.totalSamplesReceived);
      now.invented = concealed === undefined ? undefined : Math.max(0, concealed - (number(r.silentConcealedSamples) ?? 0));
      now.fec = number(r.fecPacketsReceived); now.waited = number(r.jitterBufferDelay); now.played = number(r.jitterBufferEmittedCount);
      const more = (k: 'samples' | 'invented' | 'fec' | 'waited' | 'played') => (before?.[k] === undefined || now[k] === undefined ? null : Math.max(0, now[k]! - before[k]!));
      const heard = more('samples'); const invented = more('invented'); const played = more('played'); const waited = more('waited'); const copies = more('fec');
      const got = before ? received - before.received : 0;
      if (heard && invented != null) {
        voice = { invented: Math.min(1, invented / heard), fec: copies != null && got > 0 ? Math.min(1, copies / got) : null, bufferMs: played && waited != null ? Math.round((waited / played) * 1000) : null };
        if (voice.invented! > POOR_VOICE) poor = true;
      }
    }
    counters.set(id, now);
    const dLost = before ? Math.max(0, lost - before.lost) : lost;
    const dReceived = before ? Math.max(0, received - before.received) : received;
    if (dReceived + dLost > 0 && dLost / (dReceived + dLost) > 0.05) poor = true;
  });
  const route = routeFromStats(stats);
  if (route?.rttMs != null && route.rttMs > 400) poor = true;
  return { poor, counters, voice };
}
