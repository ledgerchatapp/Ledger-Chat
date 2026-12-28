/**
 * lib/calls/network.ts: noticing that a call lost its way, sooner (24 Dec 2026).
 *
 * The recovery waited for ICE to say "disconnected" and 2.5 s more. Measured in Chromium, that word came
 * 7.1 s after the other side was gone: near ten seconds of silence each time a phone went from Wi-Fi to
 * mobile data. A call is never quiet on the wire: 50 packets of voice a second, muted or not, and a check
 * of the path every 2.5 s. So silence there says it first.
 */

/** Nothing at all arrives for this long: the path is lost. Longer than the pause between two checks. */
export const STALL_MS = 3_000;
/**
 * The same when the voice was arriving without a pause: 17 packets a second at the least, muted or not. At the edge of
 * coverage the longest pause between two of them was 0.4 s (26 Dec 2026), and the path is known to be lost 1.4 s sooner.
 */
export const STALL_VOICE_MS = 1_600;
/** The same just after the device changed network, when a loss is what one expects. */
export const STALL_AFTER_CHANGE_MS = 1_200;
export const CHANGE_WINDOW_MS = 10_000;
/** An attempt nobody answered by now: the signalling socket looks open and is not (L-09). */
export const UNANSWERED_MS = 3_000;

interface StatsLike { forEach(cb: (r: any) => void): void }

/** A number that grows with anything that arrives on the connection: media, or an answer to a path check. */
export function arrivals(stats: StatsLike | null | undefined): number {
  let n = 0;
  stats?.forEach((r) => {
    if (r?.type === 'candidate-pair') n += (r.bytesReceived || 0) + (r.responsesReceived || 0) + (r.requestsReceived || 0);
  });
  return n;
}

/** Packets of voice that arrived. After a question for another path (lib/calls/repath.ts) this says it was found. */
export function voiceArrivals(stats: StatsLike | null | undefined): number {
  let n = 0;
  stats?.forEach((r) => { if (r?.type === 'inbound-rtp' && r.kind === 'audio') n += r.packetsReceived || 0; });
  return n;
}

/** Packets of our own voice that left. */
export function voiceDepartures(stats: StatsLike | null | undefined): number {
  let n = 0;
  stats?.forEach((r) => { if (r?.type === 'outbound-rtp' && r.kind === 'audio') n += r.packetsSent || 0; });
  return n;
}

/**
 * Whether packets of this microphone leave all the time: it is on, and no other app has it. Turned off by the person, Chrome
 * goes on sending silence; the other browsers may not.
 */
export function neverQuiet(mic: Pick<MediaStreamTrack, 'readyState' | 'muted' | 'enabled'> | null | undefined, ua = typeof navigator === 'undefined' ? '' : navigator.userAgent): boolean {
  return mic?.readyState === 'live' && !mic.muted && (mic.enabled || /Chrom(e|ium)\//.test(ua));
}

/**
 * How long the path has been silent. A page that was frozen starts to count again: it could not hear. A count that goes
 * down is not something that arrived: the browser forgot a pair of candidates.
 */
export function createSilenceMeter(maxGapMs = 2_500) {
  let count = -1; let heardAt = 0; let readAt = 0;
  return {
    read(now: number, arrived: number): number {
      if (count < 0 || arrived > count || now - readAt > maxGapMs) heardAt = now;
      count = arrived; readAt = now;
      return now - heardAt;
    },
  };
}

export function stallLimit(now: number, networkChangedAt: number, steady = false): number {
  return networkChangedAt && now - networkChangedAt < CHANGE_WINDOW_MS ? STALL_AFTER_CHANGE_MS : steady ? STALL_VOICE_MS : STALL_MS;
}

/** Whether the voice of this connection has been arriving in every reading (one each half second) for four seconds. */
export function createSteadyMeter(readings = 8) {
  let count = -1; let run = 0;
  return {
    read(voice: number, silentMs: number): boolean {
      // While nothing arrives it keeps what it knew: that is when it is asked.
      if (count >= 0 && voice > count) run = Math.min(readings, run + 1); else if (silentMs === 0) run = 0;
      count = voice;
      return run >= readings;
    },
  };
}

/** The path is alive and no voice comes by it for this long: another connection is made, without a word on the screen. */
export const VOICE_GONE_MS = 6_000;
/** The same with our own voice: this side knows it for certain, without waiting for what the road may bring. */
export const OWN_VOICE_GONE_MS = 3_000;
const VOICE_GONE_AGAIN_MS = 20_000; const VOICE_GONE_TIMES = 3;

/**
 * True when the voice of the other person has stopped on a connection that works, and their app does not say why (their
 * microphone is off, or another app has it). Whatever broke it there, a new connection takes their microphone again.
 * Three times in a call at most: what that does not cure, it never will.
 */
export function createVoiceWatch(goneMs = VOICE_GONE_MS) {
  let count = -1; let since = 0; let readAt = 0; let times = 0; let last = 0;
  return {
    read(now: number, voice: number, silentMs: number, expected: boolean): boolean {
      if (voice !== count || !expected || silentMs >= STALL_MS || now - readAt > 2_500) since = now;
      count = voice; readAt = now;
      if (now - since < goneMs || times >= VOICE_GONE_TIMES || (times && now - last < VOICE_GONE_AGAIN_MS)) return false;
      times += 1; last = now; since = now;
      return true;
    },
  };
}

/** Calls `then` once the connection has a path (or at once if it has one). Returns the way to stop waiting. */
export function whenUp(pc: Pick<RTCPeerConnection, 'iceConnectionState' | 'connectionState' | 'addEventListener' | 'removeEventListener'> | null | undefined, then: () => void): () => void {
  const up = () => !pc || pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed' || pc.connectionState === 'connected';
  if (up()) { then(); return () => {}; }
  const stop = () => {
    pc!.removeEventListener('iceconnectionstatechange', look);
    pc!.removeEventListener('connectionstatechange', look);
  };
  const look = () => { if (up()) { stop(); then(); } };
  pc!.addEventListener('iceconnectionstatechange', look);
  pc!.addEventListener('connectionstatechange', look);
  return stop;
}

/** Tells when the device changes network: it is back online, or it goes from Wi-Fi to mobile data. */
export function onNetworkChange(cb: () => void, w: any = typeof window === 'undefined' ? null : window): () => void {
  if (!w) return () => {};
  const c = w.navigator?.connection;
  let type = c?.type;
  const changed = () => { if (c.type !== type) { type = c.type; if (type !== 'none') cb(); } };
  w.addEventListener('online', cb);
  c?.addEventListener?.('change', changed);
  return () => { w.removeEventListener('online', cb); c?.removeEventListener?.('change', changed); };
}

/** The name of one page at the signalling server. The same name and token come back to the same id. */
export function signallingToken(): string {
  const b = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}
/** Someone else holds our id (another tab, or this one before a reload): when to ask for it again. */
export const RECLAIM_ID_MS = [90_000, 600_000];
