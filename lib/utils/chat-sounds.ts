/**
 * lib/utils/chat-sounds.ts: the sounds of the chat, as numbers (30 Dec 2026).
 *
 * All of them are ours, written here sample by sample: nothing is downloaded, and nothing is copied or
 * traced from the recordings of a phone or of another app, which belong to whoever made them. They do the
 * same jobs (a key, the delete key, sent, received, a reaction…) and are short, dry and quiet.
 *
 * No Web Audio in this file, so a test can measure what will be heard. lib/utils/sounds.ts plays them.
 */

export type ChatSound =
  | 'key' | 'keyDelete' | 'keyWide'
  | 'sent' | 'received' | 'alert' | 'reaction'
  | 'recordStart' | 'recordStop' | 'recordCancel';

const TAU = Math.PI * 2;

/** The same noise every time, so a sound is the same on every device and in the test. */
function noise(seed: number): () => number {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 2147483648 - 1; };
}

class Tape {
  readonly out: Float32Array;
  constructor(readonly rate: number, seconds: number) { this.out = new Float32Array(Math.ceil(rate * seconds)); }

  /** A struck note: starts in `attack` seconds and dies away; `to` bends it towards another pitch. */
  strike(freq: number, o: { at?: number; vol: number; decay: number; attack?: number; to?: number; bend?: number }): this {
    const { rate, out } = this, from = Math.round((o.at ?? 0) * rate), attack = o.attack ?? 0.0008;
    let phase = 0;
    for (let i = from; i < out.length; i++) {
      const t = (i - from) / rate;
      const f = o.to ? o.to + (freq - o.to) * Math.exp(-t / (o.bend ?? 0.02)) : freq;
      const rise = t < attack ? 0.5 - 0.5 * Math.cos((Math.PI * t) / attack) : 1;
      out[i] += Math.sin(phase) * rise * Math.exp(-t / o.decay) * o.vol;
      phase += (TAU * f) / rate;
    }
    return this;
  }

  /** A breath of air: noise through a band that moves from one pitch to another, louder in the middle. */
  air(seed: number, o: { at?: number; len: number; vol: number; from: number; to: number; q: number; peak?: number }): this {
    const { rate, out } = this, start = Math.round((o.at ?? 0) * rate), n = Math.round(o.len * rate), next = noise(seed), peak = o.peak ?? 0.4;
    let low = 0, band = 0;
    for (let i = 0; i < n && start + i < out.length; i++) {
      const k = i / n, f = 2 * Math.sin((Math.PI * o.from * Math.pow(o.to / o.from, k)) / rate);
      low += f * band; band += f * (next() - low - o.q * band);
      const shape = k < peak ? 0.5 - 0.5 * Math.cos((Math.PI * k) / peak) : 0.5 + 0.5 * Math.cos((Math.PI * (k - peak)) / (1 - peak));
      out[start + i] += band * shape * o.vol;
    }
    return this;
  }

  /** The loudest point at `level`, and the last 4 ms down to nothing, so it never ends in a click. */
  done(level: number): Float32Array {
    const { out, rate } = this, tail = Math.round(rate * 0.004);
    for (let i = 0; i < tail; i++) out[out.length - 1 - i] *= i / tail;
    const top = out.reduce((m, v) => Math.max(m, Math.abs(v)), 0) || 1;
    for (let i = 0; i < out.length; i++) out[i] *= level / top;
    return out;
  }
}

/** A finger on a key: a small wooden body, and the touch itself, which is over in 3 ms. */
const key = (rate: number, body: number, ring: number, decay: number, level: number) =>
  new Tape(rate, 0.06).strike(body, { vol: 1, decay }).strike(ring, { vol: 0.42, decay: decay * 0.42 }).air(7, { len: 0.003, vol: 1.8, from: 1800, to: 1200, q: 0.9, peak: 0.2 }).done(level);

/** A soft mallet: the note, and a fourth partial that goes at once. */
const mallet = (t: Tape, freq: number, at: number, vol: number, decay: number) =>
  t.strike(freq, { at, vol, decay, attack: 0.003 }).strike(freq * 3.93, { at, vol: vol * 0.12, decay: decay * 0.18, attack: 0.002 });

const MAKE: Record<ChatSound, (rate: number) => Float32Array> = {
  key: (r) => key(r, 610, 1480, 0.0075, 0.15),
  keyDelete: (r) => key(r, 470, 1130, 0.0085, 0.15),
  keyWide: (r) => key(r, 350, 890, 0.0105, 0.17),
  // Air that leaves, and a quiet note going up inside it.
  sent: (r) => new Tape(r, 0.3).air(21, { len: 0.24, vol: 1, from: 420, to: 2300, q: 0.55, peak: 0.55 }).strike(392, { at: 0.03, vol: 0.3, decay: 0.07, attack: 0.02, to: 784, bend: 0.06 }).done(0.17),
  received: (r) => { const t = new Tape(r, 0.42); mallet(t, 659.25, 0, 1, 0.055); mallet(t, 493.88, 0.075, 0.85, 0.1); return t.done(0.2); },
  alert: (r) => { const t = new Tape(r, 0.95); mallet(t, 493.88, 0, 0.9, 0.12); mallet(t, 739.99, 0.13, 1, 0.13); mallet(t, 659.25, 0.29, 0.9, 0.2); return t.done(0.24); },
  reaction: (r) => new Tape(r, 0.2).strike(330, { vol: 0.8, decay: 0.03, attack: 0.004, to: 620, bend: 0.018 }).strike(440, { at: 0.075, vol: 1, decay: 0.035, attack: 0.004, to: 880, bend: 0.018 }).done(0.17),
  recordStart: (r) => { const t = new Tape(r, 0.26); mallet(t, 440, 0, 0.8, 0.04); mallet(t, 659.25, 0.07, 1, 0.055); return t.done(0.16); },
  recordStop: (r) => { const t = new Tape(r, 0.26); mallet(t, 659.25, 0, 0.8, 0.04); mallet(t, 440, 0.07, 1, 0.055); return t.done(0.16); },
  recordCancel: (r) => new Tape(r, 0.24).strike(300, { vol: 1, decay: 0.05, attack: 0.003, to: 130, bend: 0.04 }).done(0.18),
};

export const CHAT_SOUNDS = Object.keys(MAKE) as ChatSound[];
export const renderChatSound = (name: ChatSound, rate: number): Float32Array => MAKE[name](rate);

/** Which key sound a press makes, or none: shortcuts, arrows, Escape and a letter held down are silent. */
export function soundOfKey(e: { key: string; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean; repeat?: boolean; altGraph?: boolean }): ChatSound | null {
  if ((e.ctrlKey || e.metaKey || e.altKey) && !e.altGraph) return null;
  if (e.key === 'Backspace' || e.key === 'Delete') return 'keyDelete';
  if (e.repeat) return null;
  if (e.key === ' ' || e.key === 'Enter' || e.key === 'Shift' || e.key === 'CapsLock') return 'keyWide';
  // A phone's keyboard says "Unidentified", one that composes says "Process", and an accent says "Dead".
  return [...e.key].length === 1 || e.key === 'Unidentified' || e.key === 'Process' || e.key === 'Dead' ? 'key' : null;
}
