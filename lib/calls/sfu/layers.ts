/**
 * lib/calls/sfu/layers.ts: how good each picture is in a call through the server (28 Dec 2026). Pure.
 *
 * Each person sends their picture once, in up to three sizes, and the server gives each of the others the one they show.
 * A size that nobody shows is not even encoded. The smallest never stops: the server forgets a track that sends nothing for
 * thirty seconds, so a camera that is off sends a black picture of a few bytes.
 *
 * The names go from best to worst in the order of the alphabet, which is how Cloudflare goes down by itself for somebody
 * whose network does not hold the size they ask for.
 */
import type { SendLevel } from '@/lib/calls/adapt';
import type { Want } from '@/lib/calls/group-send';

export type Rid = 'a' | 'b' | 'c';
export interface Layer { rid: Rid; down: number; bitrate: number; fps: number }
/** Of a camera of 720 lines. */
export const CAMERA_LAYERS: readonly Layer[] = [
  { rid: 'a', down: 1, bitrate: 2_500_000, fps: 30 },
  { rid: 'b', down: 2, bitrate: 700_000, fps: 30 },
  { rid: 'c', down: 4, bitrate: 160_000, fps: 15 },
];
/** Of the screen as it is: its text has to be read. The second is for who has a poor network. */
export const SCREEN_LAYERS: readonly Layer[] = [
  { rid: 'a', down: 1, bitrate: 3_500_000, fps: 30 },
  { rid: 'b', down: 2, bitrate: 500_000, fps: 8 },
];
export const CLOUD_CAMERA: MediaTrackConstraints = { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30, max: 30 } };
/** Voice in the whole band, twice what a call between two uses: it goes up once, and silence is not sent. */
export const CLOUD_VOICE: Readonly<Record<SendLevel, number>> = { full: 64_000, light: 32_000, voice: 24_000 };

/**
 * How much of my picture is lost on the way, 0 to 1, by what the server says of each size. By how much was sent of each: a
 * black picture sends one piece a second, and one lost would say everything. `before` keeps what each had sent.
 */
export function pictureLoss(stats: { forEach(f: (r: any) => void): void }, before: Map<string, number>): number | null {
  const sent = new Map<string, number>(); const lost: Array<[string, number]> = [];
  stats.forEach((r) => { if (r?.type === 'outbound-rtp' && r.kind === 'video') sent.set(r.id, r.packetsSent || 0); else if (r?.type === 'remote-inbound-rtp' && r.kind === 'video' && typeof r.fractionLost === 'number') lost.push([r.localId, r.fractionLost]); });
  let all = 0; let gone = 0;
  for (const [id, f] of lost) { const n = Math.max(0, (sent.get(id) ?? 0) - (before.get(id) ?? 0)); all += n; gone += n * f; }
  for (const [id, n] of sent) before.set(id, n);
  return all >= 10 ? gone / all : null;
}

/** Whether little comes down to this device, by the voices that get lost. It holds, so that it does not come and go. */
export function createNarrowMeter() {
  let got = -1; let lost = 0; let bad = 0; let good = 0; let narrow = false;
  return (stats: { forEach(f: (r: any) => void): void }): boolean => {
    let g = 0; let l = 0; stats.forEach((r) => { if (r?.type === 'inbound-rtp' && r.kind === 'audio') { g += r.packetsReceived || 0; l += Math.max(0, r.packetsLost || 0); } });
    if (got >= 0 && g >= got && g - got + (l - lost) >= 20) {
      const f = Math.max(0, l - lost) / (g - got + Math.max(0, l - lost));
      if (f > 0.08) { bad += 1; good = 0; } else if (f < 0.03) { good += 1; bad = 0; } else { bad = 0; }
      if (bad >= 2) narrow = true; else if (good >= 8) narrow = false;
    }
    got = g; lost = l; return narrow;
  };
}

export const cameraRid = (w: Want): Rid | null => (w === 'big' ? 'a' : w === 'mid' ? 'b' : w === 'small' ? 'c' : null);
export const screenRid = (w: Want): Rid | null => (w === 'none' ? null : w === 'small' ? 'b' : 'a');

/** Which sizes of my picture have to be made, by how the others show me and what my network holds. */
export function layersOn(wants: Iterable<Want>, level: SendLevel, live: boolean): ReadonlySet<Rid> {
  const on = new Set<Rid>(['c']);
  if (!live || level !== 'full') return on;
  for (const w of wants) { if (w === 'big') { on.add('a'); on.add('b'); } else if (w === 'mid') on.add('b'); }
  return on;
}

export interface Seen { key: string; /** Lines of the screen it takes, in real pixels; 0 when it is not in sight. */ lines: number; speaking?: boolean }
const COST: Record<Want, number> = { big: 2_500, mid: 700, small: 160, none: 0 };

/**
 * How to ask for each of the people in sight: as large as they are drawn, inside what this device can take, in kbps. When it
 * does not fit, the smaller ones give way first and who speaks the last.
 */
export function shareOut(seen: readonly Seen[], budget: number): Record<string, Want> {
  const out: Record<string, Want> = {}; let spent = 0;
  for (const s of seen) { const w: Want = s.lines <= 0 ? 'none' : s.lines > 400 ? 'big' : s.lines > 200 ? 'mid' : 'small'; out[s.key] = w; spent += COST[w]; }
  const last = [...seen].sort((x, y) => Number(!!x.speaking) - Number(!!y.speaking) || x.lines - y.lines);
  for (const [from, to] of [['big', 'mid'], ['mid', 'small']] as const) for (const s of last) {
    if (spent <= budget) return out;
    if (out[s.key] === from) { out[s.key] = to; spent -= COST[from] - COST[to]; }
  }
  return out;
}
/** What a phone and a computer take without getting hot, in kbps. A slow network is another matter: the server sees to it. */
export const BUDGET = { phone: 5_000, computer: 12_000 } as const;
