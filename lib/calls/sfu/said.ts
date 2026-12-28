/**
 * lib/calls/sfu/said.ts: what a person's app says to the others in a call through the server (28 Dec 2026): whether the
 * microphone, the camera and the screen are on, how loud they speak, and how large they show each of the others.
 *
 * It travels at the end of each piece of their voice, before it is sealed. So the server cannot read it, there is no other
 * channel that could fail, and what gets lost is said again by the next piece: there are 50 a second while somebody
 * speaks and one every 0.4 s in silence.
 *
 *   piece = voice || flags || level || n × (3 bytes of the device, how it is shown) || n
 */
import type { Want } from '@/lib/calls/group-send';

export interface Said {
  mic: boolean; cam: boolean; screen: boolean;
  /** The camera is on and does not go out: a weak connection. */
  held: boolean;
  /** Little comes down to them: lighter voices, please. There is one voice for everybody, and it has to fit all. */
  narrow: boolean;
  /** Of the sound as it is measured (RMS), 0 to 1. It goes as its square root: a voice is near the bottom. */
  level: number;
}
/** `lost`: I do not hear you, and I do hear my own road. If everybody says it, it is your side that has to mend. */
export type Shown = Want | 'lost';
const WANTS: readonly Shown[] = ['none', 'small', 'mid', 'big', 'lost'];
/** In one piece. Who has more people in sight says it in turns. */
export const WANTS_AT_ONCE = 60;
const TAG = /^[0-9a-f]{6}$/;
/** The first three bytes of a device's id (lib/calls/group-call.ts, `dev`). */
export const tagOf = (dev: string) => dev.slice(0, 6);

export const flagsOf = (s: Said): Uint8Array => Uint8Array.of((s.mic ? 1 : 0) | (s.cam ? 2 : 0) | (s.screen ? 4 : 0) | (s.held ? 8 : 0) | (s.narrow ? 16 : 0), Math.round(Math.sqrt(Math.max(0, Math.min(1, s.level))) * 255));

export function wantsOf(wants: ReadonlyArray<readonly [tag: string, want: Shown]>): Uint8Array {
  const list = wants.filter(([t]) => TAG.test(t)).slice(0, WANTS_AT_ONCE); const out = new Uint8Array(list.length * 4);
  list.forEach(([t, w], i) => { for (let k = 0; k < 3; k++) out[i * 4 + k] = parseInt(t.slice(k * 2, k * 2 + 2), 16); out[i * 4 + 3] = WANTS.indexOf(w); });
  return out;
}

export function withSaid(voice: Uint8Array, flags: Uint8Array, wants: Uint8Array | null): Uint8Array {
  const w = wants ?? new Uint8Array(0); const out = new Uint8Array(voice.length + 3 + w.length);
  out.set(voice); out.set(flags.subarray(0, 2), voice.length); out.set(w, voice.length + 2); out[out.length - 1] = w.length / 4;
  return out;
}

export function splitSaid(piece: Uint8Array): { voice: Uint8Array; flags: Uint8Array; wants: Uint8Array | null } | null {
  const n = piece[piece.length - 1]; const at = piece.length - 3 - n * 4;
  if (!(n <= WANTS_AT_ONCE) || !(at >= 0)) return null;
  return { voice: piece.slice(0, at), flags: piece.slice(at, at + 2), wants: n ? piece.slice(at + 2, at + 2 + n * 4) : null };
}

export const readFlags = (f: Uint8Array): Said => ({ mic: !!(f[0] & 1), cam: !!(f[0] & 2), screen: !!(f[0] & 4), held: !!(f[0] & 8), narrow: !!(f[0] & 16), level: (f[1] / 255) ** 2 });
/** How they show the device `tag`, or null if it is not in this piece. */
export function wantFor(wants: Uint8Array, tag: string): Shown | null {
  for (let i = 0; i + 3 < wants.length; i += 4) if ([0, 1, 2].every((k) => wants[i + k] === parseInt(tag.slice(k * 2, k * 2 + 2), 16))) return WANTS[wants[i + 3]] ?? null;
  return null;
}
