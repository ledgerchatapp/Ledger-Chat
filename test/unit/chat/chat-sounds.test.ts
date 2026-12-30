/**
 * The sounds of the chat (30 Dec 2026). Whoever had "Keyboard sound" on heard a square wave of 800 Hz on every
 * key, shrill, and on an iPhone on top of the sound of its own keyboard. What will be heard is measured here.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { CHAT_SOUNDS, renderChatSound, soundOfKey, type ChatSound } from '@/lib/utils/chat-sounds';

const RATE = 48_000;
/** How much of the energy is above `from` Hz (a plain Fourier sum over the first 4096 samples). */
function above(samples: Float32Array, from: number): number {
  const n = Math.min(4096, samples.length); let high = 0, all = 0;
  for (let k = 1; k < n / 2; k += 2) {
    let re = 0, im = 0;
    for (let i = 0; i < n; i++) { const a = (2 * Math.PI * k * i) / n; re += samples[i] * Math.cos(a); im -= samples[i] * Math.sin(a); }
    const p = re * re + im * im; all += p; if ((k * RATE) / n > from) high += p;
  }
  return high / all;
}
const oldKey = () => Float32Array.from({ length: RATE * 0.03 }, (_, i) => Math.sign(Math.sin((2 * Math.PI * 800 * i) / RATE)) * 0.04 * Math.pow(0.001 / 0.04, i / (RATE * 0.03)));

describe('what each sound is', () => {
  it.each(CHAT_SOUNDS)('%s is quiet, short, and starts and ends in silence', (name) => {
    for (const rate of [44_100, 48_000]) {
      const s = renderChatSound(name, rate), top = s.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
      expect(s.every(Number.isFinite)).toBe(true);
      expect(top).toBeGreaterThan(0.1); expect(top).toBeLessThanOrEqual(0.25);
      expect(s.length / rate).toBeLessThan(name === 'alert' ? 1 : 0.5);
      expect(Math.abs(s[0])).toBeLessThan(0.02); expect(Math.abs(s[s.length - 1])).toBeLessThan(0.001);
    }
  });

  it('a key is a touch, not a beep: over in 25 ms, and without the shrill part of the old one', () => {
    expect(above(oldKey(), 2200)).toBeGreaterThan(0.1);
    for (const name of ['key', 'keyDelete', 'keyWide'] as ChatSound[]) {
      const s = renderChatSound(name, RATE), top = s.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
      expect(above(s, 2200), name).toBeLessThan(0.04);
      const late = s.slice(Math.round(RATE * 0.04)).reduce((m, v) => Math.max(m, Math.abs(v)), 0);
      expect(late / top, name).toBeLessThan(0.05);
    }
  });

  it('the three keys can be told apart, and no two sounds are the same', () => {
    const all = CHAT_SOUNDS.map((n) => Array.from(renderChatSound(n, RATE).slice(0, 2000)).join());
    expect(new Set(all).size).toBe(CHAT_SOUNDS.length);
  });
});

describe('which key sounds', () => {
  const k = (key: string, o = {}) => soundOfKey({ key, ...o });
  it('letters, delete, and the wide keys', () => {
    for (const x of ['a', 'ñ', '7', '.', 'Unidentified', 'Process', 'Dead', '😀']) expect(k(x), x).toBe('key');
    expect(k('Backspace')).toBe('keyDelete'); expect(k('Backspace', { repeat: true })).toBe('keyDelete');
    for (const x of [' ', 'Enter', 'Shift', 'CapsLock']) expect(k(x), x).toBe('keyWide');
  });
  it('shortcuts, arrows and a key held down are silent; AltGr writes', () => {
    for (const x of ['ArrowLeft', 'Escape', 'F5', 'Control', 'Tab', 'Home']) expect(k(x), x).toBeNull();
    expect(k('c', { ctrlKey: true })).toBeNull(); expect(k('v', { metaKey: true })).toBeNull();
    expect(k('a', { repeat: true })).toBeNull();
    expect(k('@', { ctrlKey: true, altKey: true, altGraph: true })).toBe('key');
  });
});

describe('playing them', () => {
  let started: number[]; let state: string; let wake: () => void; let made: number;
  const press = (key = 'a') => ({ key, ctrlKey: false, metaKey: false, altKey: false, repeat: false, getModifierState: () => false });
  const browser = (userAgent: string, maxTouchPoints = 0) => vi.stubGlobal('navigator', { userAgent, maxTouchPoints });
  beforeEach(() => {
    vi.resetModules(); vi.useFakeTimers(); started = []; state = 'running'; made = 0;
    class Ctx {
      sampleRate = RATE; destination = {};
      constructor() { made++; }
      get state() { return state; }
      resume() { return state === 'running' ? Promise.resolve() : new Promise<void>((ok) => { wake = () => { state = 'running'; ok(); }; }); }
      createBuffer(_c: number, n: number) { const d = new Float32Array(n); return { getChannelData: () => d }; }
      createBufferSource() { return { buffer: null, playbackRate: { value: 1 }, connect() {}, start: () => started.push(performance.now()) }; }
    }
    vi.stubGlobal('window', { AudioContext: Ctx }); browser('Mozilla/5.0 (Windows NT 10.0; Win64; x64)');
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it('the keyboard sounds only when it was asked for, with one AudioContext for everything', async () => {
    const s = await import('@/lib/utils/sounds');
    s.keySound(press()); expect(started).toHaveLength(0);
    s.setChatSounds({ messages: true, keys: true });
    for (let i = 0; i < 50; i++) s.keySound(press());
    expect(started).toHaveLength(50); s.chatSound('sent'); expect(started).toHaveLength(51); expect(made).toBe(1);
  });

  it('on an iPhone and an iPad the page adds nothing to the sound of their own keyboard', async () => {
    const s = await import('@/lib/utils/sounds'); s.setChatSounds({ messages: true, keys: true });
    browser('Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)', 5); s.keySound(press());
    browser('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5); s.keySound(press());
    expect(started).toHaveLength(0);
    browser('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0); s.keySound(press()); expect(started).toHaveLength(1);
  });

  it('"Message sound" off silences every message sound', async () => {
    const s = await import('@/lib/utils/sounds'); s.setChatSounds({ messages: false, keys: false });
    for (const n of ['sent', 'received', 'alert', 'reaction', 'recordStart', 'recordStop', 'recordCancel'] as const) s.chatSound(n);
    expect(started).toHaveLength(0); expect(s.messageSoundsOn()).toBe(false);
  });

  it('thirty messages that arrive together sound once', async () => {
    const s = await import('@/lib/utils/sounds');
    for (let i = 0; i < 30; i++) s.chatSound('received');
    expect(started).toHaveLength(1); vi.advanceTimersByTime(500); s.chatSound('received'); expect(started).toHaveLength(2);
  });

  it('what a page could not play is not played later', async () => {
    const s = await import('@/lib/utils/sounds'); state = 'suspended';
    s.chatSound('received'); vi.advanceTimersByTime(5_000); wake(); await vi.runAllTimersAsync(); expect(started).toHaveLength(0);
    state = 'suspended'; s.chatSound('received'); vi.advanceTimersByTime(20); wake(); await vi.runAllTimersAsync(); expect(started).toHaveLength(1);
  });
});

describe('where they are used', () => {
  const chat = readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
  it('the chat has no square wave of its own any more, and both message boxes use the same sound', () => {
    expect(chat).not.toContain("'square'"); expect(chat).toContain('keySound(e)');
    expect(readFileSync('components/communities/CommunityReader.tsx', 'utf8')).toContain('keySound(e)');
  });
  it('sending, receiving, reacting, another chat and a voice message each have theirs', () => {
    for (const n of ['sent', 'received', 'reaction', 'alert', 'recordStart', 'recordStop', 'recordCancel']) expect(chat, n).toContain(`chatSound('${n}')`);
  });
  it('nothing asks for a sound file that is not in public/', () => {
    expect(readFileSync('lib/hooks/useSettingsEffect.ts', 'utf8')).not.toMatch(/new Audio\(|getAudio\(/);
  });
});
