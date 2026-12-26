/**
 * lib/calls/adapt.ts: what this side sends when the network does not hold it all (24 Dec 2026).
 *
 * The browser already lowers the picture on a weak link, and measured with two people it does it well on
 * 4G and on a good 3G. It fails in two places, and only those are handled here:
 *
 *   - bad 3G (200 kbps up): it keeps 270 lines at 4.5 pictures a second and freezes for 3 to 7 s in 20.
 *     A small picture ("light") gives 10 a second and about 1 s frozen, with the same voice;
 *   - the edge of coverage (60 kbps up): the picture never goes below what drowns the voice, and 58 % of the
 *     voice was lost. With the picture stopped ("voice") it is 10 %, what that network loses anyway.
 *
 * Each side decides for what it sends, with what the other side reports of it. The camera is not turned
 * off: the picture comes back by itself.
 */
import { ROLLOUT_SALT, inRollout } from '@/lib/flags/rollout';

export type SendLevel = 'full' | 'light' | 'voice';

export interface SendReading {
  /** What the browser thinks the way out can carry. Not every browser says it. */
  estimateKbps: number | null;
  rttMs?: number | null;
  /** Fraction of our packets the other side did not get, and when it said so. */
  voiceLoss: number | null;
  videoLoss: number | null;
  reportAt: number;
  /** Fraction of our voice that they have just said, by the call itself, that they do not get (createLossMeter). */
  said?: number | null;
}

interface StatsLike { forEach(cb: (r: any) => void): void }

/** What of the other's voice does not reach us, over this long and from this much on, is said to them at once. */
export const LOST_WINDOW_MS = 3_000;
export const LOST_SAY_PCT = 12;

/**
 * Reads what arrives of the other's voice. Gives the percentage lost when it has to be said, once for each window. One gap is
 * not said, however long: it is counted whole in the reading after it, and a network that hiccups once is not a weak one.
 */
export function createLossMeter() {
  let at = 0; let lost = -1; let got = 0; let seen = 0; let gaps = 0;
  return {
    read(now: number, stats: StatsLike | null | undefined): number | null {
      let l = 0; let g = 0;
      stats?.forEach((r) => { if (r?.type === 'inbound-rtp' && r.kind === 'audio') { l += Number(r.packetsLost) || 0; g += Number(r.packetsReceived) || 0; } });
      if (lost < 0 || g < got) { at = now; lost = seen = l; got = g; gaps = 0; return null; }
      if (l > seen) gaps += 1; seen = l;
      if (now - at < LOST_WINDOW_MS) return null;
      const missing = Math.max(0, l - lost); const all = missing + g - got; at = now; lost = l; got = g; const several = gaps >= 2; gaps = 0;
      const pct = several && all >= 10 ? Math.round((missing / all) * 100) : 0;
      return pct >= LOST_SAY_PCT ? pct : null;
    },
  };
}

export function sendReading(stats: StatsLike | null | undefined): SendReading {
  const pairs = new Map<string, any>(); let selected: string | undefined; let nominated: any;
  const o: SendReading = { estimateKbps: null, voiceLoss: null, videoLoss: null, reportAt: 0 };
  stats?.forEach((r) => {
    if (r?.type === 'transport' && r.selectedCandidatePairId) selected = r.selectedCandidatePairId;
    else if (r?.type === 'candidate-pair') { pairs.set(r.id, r); if (r.nominated || r.selected) nominated = r; }
    else if (r?.type === 'remote-inbound-rtp' && typeof r.fractionLost === 'number') {
      if (r.kind === 'audio') o.voiceLoss = r.fractionLost; else if (r.kind === 'video') o.videoLoss = r.fractionLost;
      o.reportAt = Math.max(o.reportAt, Number(r.timestamp) || 0);
    }
  });
  const pair = selected ? pairs.get(selected) : nominated;
  if (pair?.availableOutgoingBitrate > 0) o.estimateKbps = pair.availableOutgoingBitrate / 1000;
  if (pair?.currentRoundTripTime > 0) o.rttMs = pair.currentRoundTripTime * 1000;
  return o;
}

/** Under this the picture and the voice do not fit together; under the second, the whole picture freezes. */
export const VOICE_ONLY_KBPS = 60;
export const LIGHT_KBPS = 220;
/** Under this not even the small picture has a place. Read with two people: a way out that falls to 60 kbps says
 *  so here in 2 s, and in the lost voice 3 to 8 s later. */
export const HOPELESS_KBPS = 45;
const HOPELESS_AFTER = 2;
/**
 * With the picture stopped, this much voice still lost twice in a row and the round trip longer than the shortest of the
 * call by this much: what is lost is what does not fit, and less voice goes out (VOICE_PLAN.thin). Loss alone is the radio's,
 * and less voice does not cure it.
 */
export const THIN_LOSS = 0.15;
export const THIN_QUEUE_MS = 400;
const THIN_AFTER_MS = 6_000;
/**
 * A round trip this long, before anything was sent, is a network at its limit: what a call sends on a good one would
 * fill it. It starts from below. Read with two people: at the edge of coverage 1.2 s empty and 2.2 s full, on a bad 3G 0.7.
 */
export const FAR_MS = 900;
/** Readings in a row, one a second, before going down. The last step waits more: just after a network gets worse
 *  the estimate falls below what it can really carry. Lost voice does not wait for it. */
const DOWN_AFTER = 3;
const STOP_AFTER = 6;
/** Good time before trying more, and how long a try that failed waits for the next. */
export const UP_AFTER_MS = 10_000;
export const PICTURE_BACK_MS = 6_000;
export const RETRY_MS = [60_000, 120_000, 240_000];
/** A try is a failure if it had to go down again within this. */
const TRIED_MS = 20_000;
/** The estimate starts low in every call and climbs in the first seconds: it does not count yet. */
const START_MS = 6_000;
const QUICK_MS = 400;
const CLIMB_MS = 10_000;

/** What the other side said of the lost voice covers the browser's own report of the same moments, for this long. */
const SAID_COVERS_MS = 5_000;

export function createSendController(startedAt: number) {
  let level: SendLevel = 'full';
  let from = startedAt; let raisedAt = -Infinity; let loweredAt = -Infinity; let failures = 0; let nextUpAt = 0;
  let hadCamera = true; let cameraAt = -Infinity; let judged = false;
  let thin = false; let stillBad = 0; let nearest = Infinity;
  let hopeless = 0; let narrow = 0; let tight = 0; let voiceBad = 0; let videoBad = 0; let goodSince = startedAt; let report = -1; let saidAt = -Infinity; let reportedAt = -Infinity;
  // Going up looks at the usual loss and estimate, not at the last one: on a phone's network both jump about.
  let voice = 0; let picture = 0; let room: number | null = null;
  const blend = (was: number, is: number, part = 0.3) => was + (is - was) * part;
  const go = (to: SendLevel, now: number, down: boolean) => {
    if (down && now - raisedAt < TRIED_MS) { nextUpAt = now + RETRY_MS[Math.min(failures, RETRY_MS.length - 1)]; failures += 1; }
    if (down) loweredAt = now; else raisedAt = now;
    level = to; thin = false; stillBad = 0; picture = 0; voice = Math.min(voice, 0.06); hopeless = narrow = tight = voiceBad = videoBad = 0; goodSince = now;
  };
  /** So much of our voice (`v`) and of our picture (`p`) did not arrive. */
  const missed = (now: number, v: number, p: number, rttMs: number) => {
    voice = blend(voice, v, 0.5);
    // A road that is full drops both alike, and the picture is reported every second, the voice every five.
    voiceBad = v >= 0.4 ? voiceBad + 2 : v >= 0.1 || p >= 0.3 ? voiceBad + 1 : 0;
    // What was lost while the road was still full of picture says nothing of the voice alone.
    stillBad = level === 'voice' && now - loweredAt > THIN_AFTER_MS && v >= THIN_LOSS && rttMs - nearest >= THIN_QUEUE_MS ? stillBad + 1 : 0;
    if (stillBad >= 2) thin = true;
  };
  return {
    level: () => level,
    /** Of 'voice', the least there is to send. */
    thin: () => thin,
    /**
     * A new connection: its first readings say nothing of the network, and nothing goes up on them. After a
     * path that was lost it starts with the small picture: at full size it filled a road that was already bad.
     */
    moved(now: number, lost = false): SendLevel {
      from = now; goodSince = now; report = -1; hopeless = narrow = tight = voiceBad = videoBad = 0; room = null;
      if (lost && level === 'full') { level = 'light'; loweredAt = now; }
      return level;
    },
    /**
     * One reading a second. Gives the level to send at from now on. `camera`: ours is on. With it off little is
     * sent and the estimate sinks on the best of networks, so then only the loss speaks.
     */
    read(now: number, r: SendReading, camera = true): SendLevel {
      if (camera && !hadCamera) cameraAt = now;
      hadCamera = camera;
      const est = camera ? r.estimateKbps : null;
      if (r.rttMs) nearest = Math.min(nearest, r.rttMs);
      if (!judged && (r.rttMs ?? 0) > 0) { judged = true; if (r.rttMs! >= FAR_MS && level === 'full') { go(camera ? 'light' : 'voice', now, true); return level; } }
      // Just after going up, or turning the camera on, the estimate is still that of the little that was sent.
      const climbing = now - Math.max(raisedAt, cameraAt) < CLIMB_MS;
      hopeless = est != null && est < HOPELESS_KBPS && !climbing ? hopeless + 1 : 0;
      narrow = est != null && est < VOICE_ONLY_KBPS && !climbing ? narrow + 1 : 0;
      if (est != null) room = room == null ? est : blend(room, est);
      tight = est != null && est < LIGHT_KBPS && now - from > START_MS && !climbing ? tight + 1 : 0;
      // They have said it now, and the browser's report of the same moments comes a little before or after: it counts once.
      if (r.said != null) { saidAt = now; if (now - reportedAt >= LOST_WINDOW_MS) missed(now, r.said, 0, r.rttMs ?? 0); }
      // The other side reports every few seconds: the same report counts once.
      if (r.reportAt !== report) {
        report = r.reportAt;
        const p = r.videoLoss ?? 0;
        picture = blend(picture, p); videoBad = p >= 0.08 ? videoBad + 1 : 0;
        if (now - saidAt >= SAID_COVERS_MS) { missed(now, r.voiceLoss ?? 0, p, r.rttMs ?? 0); if ((r.voiceLoss ?? 0) >= 0.1) reportedAt = now; }
      }
      if (level !== 'voice' && (voiceBad >= 2 || hopeless >= HOPELESS_AFTER || (level === 'light' && narrow >= STOP_AFTER))) { go('voice', now, true); return level; }
      if (level === 'full' && (tight >= DOWN_AFTER || videoBad >= 2)) { go('light', now, true); return level; }
      if (raisedAt > loweredAt && now - raisedAt > 60_000) failures = 0; // a try that lasted
      const good = level === 'voice'
        // With only voice on it the estimate cannot climb: on a road that loses nothing and is quick it is not asked.
        ? (voice < 0.03 && (r.rttMs ?? 0) < QUICK_MS) || (voice < 0.08 && (room == null || room >= VOICE_ONLY_KBPS * 1.1))
        // With no picture nothing says how much fits. So far away, more voice is not worth finding out with the call.
        : voice < 0.05 && picture < 0.04 && (room == null ? (r.rttMs ?? 0) < FAR_MS : room >= LIGHT_KBPS * 0.7);
      if (!good) goodSince = now;
      if (level !== 'full' && now - goodSince >= (level === 'voice' ? PICTURE_BACK_MS : UP_AFTER_MS) && now >= nextUpAt) go(level === 'voice' ? 'light' : 'full', now, false);
      return level;
    },
  };
}
export type SendController = ReturnType<typeof createSendController>;

/**
 * On for everyone. NEXT_PUBLIC_CALL_ADAPT takes it away without touching the code: "0" for nobody, "20%"
 * for one in five accounts (lib/flags/rollout.ts).
 */
export function callAdaptOn(account: string | null | undefined, value: string | undefined = process.env.NEXT_PUBLIC_CALL_ADAPT): boolean {
  return inRollout(value || '1', account, ROLLOUT_SALT.callAdapt);
}
