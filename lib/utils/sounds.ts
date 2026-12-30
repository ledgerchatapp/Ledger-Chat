// The sounds of the app, made on the device with Web Audio: nothing is downloaded.
// What each chat sound is made of is in lib/utils/chat-sounds.ts; here they are played, and the ring of a call.
import { isAppleMobile } from '@/lib/push/pushStatus';
import { renderChatSound, soundOfKey, type ChatSound } from '@/lib/utils/chat-sounds';

let audioCtx: AudioContext | null = null;

const getCtx = (): AudioContext => {
  if (!audioCtx || audioCtx.state === 'closed') {
    audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
  }
  // 'interrupted' too: how an iPhone leaves it after it was locked or took a phone call.
  if (audioCtx.state !== 'running') void audioCtx.resume().catch(() => {});
  return audioCtx;
};

/** In a tap: from then on this page may make a sound without one, which is how a call has to ring. */
export const wakeSound = (): void => { try { getCtx(); } catch { /* it rings in silence, and the screen says it */ } };

/**
 * From the first tap on, and each time the person comes back, the page may make a sound: a message and a call that arrive later
 * do not come in a tap. On an iPhone a sound that starts outside one is not heard, also in the app of the Home Screen.
 */
export function keepSoundAwake(): () => void {
  const wake = () => { if (audioCtx?.state !== 'running') wakeSound(); };
  const back = () => { if (document.visibilityState === 'visible' && audioCtx) wake(); };
  const taps = ['pointerup', 'touchend', 'keydown'] as const;
  for (const t of taps) window.addEventListener(t, wake, { capture: true, passive: true });
  document.addEventListener('visibilitychange', back);
  return () => { for (const t of taps) window.removeEventListener(t, wake, { capture: true }); document.removeEventListener('visibilitychange', back); };
}

/** The ring of a call, with the sound of the whole page: one of its own, made outside a tap, rang in silence on an iPhone. */
export interface RingVoice { /** Whether it is heard now. */ audible(): boolean; beat(): void; /** Cut at once, also in the middle of a beat. */ close(): Promise<void> }
export function ringVoice(): RingVoice {
  const ctx = getCtx(), out = ctx.createGain();
  out.connect(ctx.destination);
  return {
    audible: () => ctx.state === 'running',
    beat: () => {
      if (ctx.state !== 'running') void ctx.resume().catch(() => {});
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.connect(gain); gain.connect(out);
      osc.frequency.setValueAtTime(480, ctx.currentTime);
      osc.frequency.setValueAtTime(380, ctx.currentTime + 0.5);
      gain.gain.setValueAtTime(0.3, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 1);
    },
    close: async () => { try { out.disconnect(); } catch { /* already cut */ } },
  };
}

function tone(
  ctx: AudioContext,
  freq: number,
  startTime: number,
  duration: number,
  peakGain: number,
  type: OscillatorType = 'sine',
  overtoneRatio = 0
) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, startTime);
  if (overtoneRatio) {
    osc.frequency.exponentialRampToValueAtTime(freq * overtoneRatio, startTime + duration);
  }
  gain.gain.setValueAtTime(0, startTime);
  gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(startTime);
  osc.stop(startTime + duration + 0.02);
}

/** What Settings says (lib/hooks/useSettingsEffect.ts): "Message sound" and "Keyboard sound". */
const wanted = { messages: true, keys: false };
export const setChatSounds = (o: { messages: boolean; keys: boolean }): void => { Object.assign(wanted, o); };
export const messageSoundsOn = (): boolean => wanted.messages;

const made = new Map<string, AudioBuffer>();
const lastAt = new Map<ChatSound, number>();
/** A chat that catches up after a while without network says it once, not once per message. */
const APART_MS: Partial<Record<ChatSound, number>> = { received: 400, alert: 1200, reaction: 250, sent: 120 };

function play(name: ChatSound, speed = 1): void {
  try {
    const now = performance.now();
    if (now - (lastAt.get(name) ?? -Infinity) < (APART_MS[name] ?? 0)) return;
    lastAt.set(name, now);
    const ctx = getCtx();
    const start = () => {
      const id = `${name}@${ctx.sampleRate}`;
      let buffer = made.get(id);
      if (!buffer) {
        const samples = renderChatSound(name, ctx.sampleRate);
        buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
        buffer.getChannelData(0).set(samples);
        made.set(id, buffer);
      }
      const source = ctx.createBufferSource();
      source.buffer = buffer; source.playbackRate.value = speed;
      source.connect(ctx.destination); source.start();
    };
    if (ctx.state === 'running') { start(); return; }
    // A page nobody has touched yet may not sound. What could not be heard in time is not heard later, all at once.
    void ctx.resume().then(() => { if (performance.now() - now < 300) start(); }).catch(() => {});
  } catch { /* the chat goes on in silence */ }
}

export const chatSound = (name: Exclude<ChatSound, 'key' | 'keyDelete' | 'keyWide'>): void => { if (wanted.messages) play(name); };

type KeyPress = { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; repeat: boolean; getModifierState(k: 'AltGraph'): boolean };
/**
 * One press in the message box. On an iPhone or iPad the keyboard already makes its own sound, the real one:
 * a second one from the page was heard on top of it.
 */
export function keySound(e: KeyPress): void {
  if (!wanted.keys || isAppleMobile(navigator.userAgent, navigator.maxTouchPoints || 0)) return;
  const name = soundOfKey({ key: e.key, ctrlKey: e.ctrlKey, metaKey: e.metaKey, altKey: e.altKey, repeat: e.repeat, altGraph: e.getModifierState('AltGraph') });
  // No two presses are quite the same (3 % up or down).
  if (name) play(name, 0.97 + Math.random() * 0.06);
}

export const playRingSound = (onStop: (stop: () => void) => void) => {
  try {
    const ctx = getCtx();
    let stopped = false;
    const ring = (startTime: number) => {
      if (stopped) return;
      tone(ctx, 480, startTime, 1.0, 0.3, 'sine');
      tone(ctx, 620, startTime, 1.0, 0.2, 'sine');
      const next = setTimeout(() => ring(ctx.currentTime), 3500);
      onStop(() => { stopped = true; clearTimeout(next); });
    };
    ring(ctx.currentTime);
  } catch (e) {
    console.warn('Audio play failed', e);
  }
};
