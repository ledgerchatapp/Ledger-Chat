// The microphone and the camera while a call runs (lib/calls/devices.ts).
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { keepsScreenOn, MIC_RETRY_MS, MUTED_FOR_MS, recoverMicrophone, setDataSaverOn, setNoiseSuppression, turnCamera, watchMuted } from '@/lib/calls/devices';
import { mediaStateOf } from '@/lib/calls/control';

type Settings = { deviceId?: string; facingMode?: string; width?: number; height?: number; noiseSuppression?: boolean };
function track(settings: Settings = {}, apply?: (c: any, s: Settings) => void): any {
  const t = { settings, stopped: false, stop() { t.stopped = true; }, getSettings: () => t.settings, applyConstraints: vi.fn(async (c: any) => { if (!apply) throw new Error('OverconstrainedError'); apply(c, t.settings); }) };
  return t;
}
/** Devices that answer in turn: a track, or an error. Remembers what was asked and what was open then. */
function media(answers: (any | Error)[], open: any[] = []) {
  const asked: { c: any; stillOpen: number }[] = [];
  const listeners = new Set<() => void>();
  return {
    asked, listeners,
    getUserMedia: async (c: any) => {
      asked.push({ c, stillOpen: open.filter((t) => !t.stopped).length });
      const a = answers.shift();
      if (!a || a instanceof Error) throw a ?? new Error('NotReadableError');
      return { getTracks: () => [a] } as any;
    },
    addEventListener: (_: string, f: any) => { listeners.add(f); },
    removeEventListener: (_: string, f: any) => { listeners.delete(f); },
  };
}
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('turning the camera around', () => {
  it('lets go of the first camera before asking for the other, at the size of the call', async () => {
    const front = track({ deviceId: 'f' }); const back = track({ deviceId: 'b', facingMode: 'environment' });
    const m = media([back], [front]);
    expect(await turnCamera(m, front, 'user', true)).toEqual({ track: back, facing: 'environment', turned: true });
    expect(m.asked[0].stillOpen).toBe(0);
    expect(m.asked[0].c.video).toMatchObject({ facingMode: { exact: 'environment' }, height: { ideal: 360 } });
  });
  it('a computer with one camera keeps it and says it could not', async () => {
    const only = track({ deviceId: 'one' }); const again = track({ deviceId: 'one' });
    expect(await turnCamera(media([new Error('OverconstrainedError'), again]), only, 'user', false)).toEqual({ track: again, facing: 'user', turned: false });
  });
  it('comes back to the first camera when the other does not open', async () => {
    const front = track({ deviceId: 'f' }); const frontAgain = track({ deviceId: 'f' });
    const m = media([new Error('busy'), new Error('busy'), frontAgain]);
    expect(await turnCamera(m, front, 'user', false)).toEqual({ track: frontAgain, facing: 'user', turned: false });
    expect(m.asked[2].c.video.facingMode).toBe('user');
  });
  it('says so when no camera opens any more', async () => {
    expect(await turnCamera(media([]), track(), 'environment', false)).toEqual({ track: null, facing: 'environment', turned: false });
  });
});

describe('noise suppression and data saver', () => {
  it('change the open track, without a second capture', async () => {
    const mic = track({ noiseSuppression: true }, (c, s) => { s.noiseSuppression = c.noiseSuppression; });
    const cam = track({ width: 720, height: 1280 }, (c, s) => { s.width = 360; s.height = 640; });
    const m = media([]);
    expect(await setNoiseSuppression(m, mic, false)).toBe(mic);
    expect(await setDataSaverOn(m, cam, 'user', true)).toBe(cam);
    expect(m.asked).toEqual([]);
  });
  it('open a new capture only where the browser accepts the change and does nothing, or refuses it', async () => {
    const mic = track({ noiseSuppression: true }, () => {}); const fresh = track();
    expect(await setNoiseSuppression(media([fresh]), mic, false)).toBe(fresh);
    const cam = track({ width: 1280, height: 720 }, () => {}); const small = track();
    expect(await setDataSaverOn(media([small]), cam, 'user', true)).toBe(small);
    expect(await setDataSaverOn(media([small]), track(), 'user', true)).toBe(small);
  });
});

describe('a microphone that stopped', () => {
  const setup = (answers: any[], wanted = () => true) => {
    const m = media(answers); const got = vi.fn(); const failed = vi.fn();
    return { m, got, failed, stopTrying: recoverMicrophone({ media: m, noiseSuppression: () => true, wanted, got, failed }) };
  };
  it('is opened again at once, without a word', async () => {
    const mic = track(); const r = setup([mic]); await tick();
    expect(r.got).toHaveBeenCalledWith(mic); expect(r.failed).not.toHaveBeenCalled(); expect(r.m.listeners.size).toBe(0);
  });
  it('is said once when it does not open, and comes back when a device appears', async () => {
    const mic = track(); const r = setup([new Error('busy'), new Error('busy'), mic]); await tick();
    expect(r.failed).toHaveBeenCalledTimes(1);
    r.m.listeners.forEach((f) => f()); await tick();
    expect(r.failed).toHaveBeenCalledTimes(1);
    r.m.listeners.forEach((f) => f()); await tick();
    expect(r.got).toHaveBeenCalledWith(mic); expect(r.m.listeners.size).toBe(0);
  });
  it('is not kept open if the call ended meanwhile', async () => {
    let on = true; const mic = track(); const r = setup([mic], () => on); on = false; await tick();
    expect(r.got).not.toHaveBeenCalled(); expect(mic.stopped).toBe(true); expect(r.m.listeners.size).toBe(0);
  });
  it('stops trying when told', async () => {
    const r = setup([new Error('busy'), track()]); await tick(); r.stopTrying();
    expect(r.m.listeners.size).toBe(0);
  });
});

/** A page in front or behind, and a track that the system can silence. */
function stage() {
  const seen = new Set<() => void>(); const page: any = { visibilityState: 'visible', addEventListener: (_: string, f: any) => seen.add(f), removeEventListener: (_: string, f: any) => seen.delete(f), show: (v: boolean) => { page.visibilityState = v ? 'visible' : 'hidden'; for (const f of [...seen]) f(); }, seen };
  const on: Record<string, Set<() => void>> = {}; const mic: any = track(); Object.assign(mic, { muted: false, readyState: 'live', enabled: true, addEventListener: (e: string, f: any) => (on[e] ??= new Set()).add(f), removeEventListener: (e: string, f: any) => on[e]?.delete(f), say: (e: string) => { if (e !== 'ended') mic.muted = e === 'mute'; else mic.readyState = 'ended'; for (const f of [...(on[e] ?? [])]) f(); } });
  return { page, mic };
}
describe('a microphone that something else took (26 Dec 2026)', () => {
  it('is tried again by itself, a few times and no more, and when the person comes back', async () => {
    vi.useFakeTimers(); const { page } = stage(); const good = track(); const got = vi.fn(); const failed = vi.fn();
    const m = media([...Array(MIC_RETRY_MS.length + 1).fill(new Error('NotAllowedError')), good]);
    recoverMicrophone({ media: m, noiseSuppression: () => true, wanted: () => true, got, failed, page });
    await vi.advanceTimersByTimeAsync(300_000);
    expect(m.asked.length).toBe(MIC_RETRY_MS.length + 1); expect(failed).toHaveBeenCalledTimes(1); expect(got).not.toHaveBeenCalled();
    page.show(false); await vi.advanceTimersByTimeAsync(10); expect(m.asked.length).toBe(MIC_RETRY_MS.length + 1);
    page.show(true); await vi.advanceTimersByTimeAsync(10); expect(got).toHaveBeenCalledWith(good); expect(page.seen.size).toBe(0); expect(m.listeners.size).toBe(0);
    vi.useRealTimers();
  });
  it('one that opens and stays silent is not taken for a working one', async () => {
    vi.useFakeTimers(); const { page } = stage(); const mute = track(); mute.muted = true; const good = track(); const got = vi.fn(); const m = media([mute, good]);
    recoverMicrophone({ media: m, noiseSuppression: () => true, wanted: () => true, got, failed: () => {}, page });
    await vi.advanceTimersByTimeAsync(1_100); expect(mute.stopped).toBe(true); expect(got).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(MIC_RETRY_MS[0]); expect(got).toHaveBeenCalledWith(good); vi.useRealTimers();
  });
  it('silenced by the system, the other person is told; if it does not come back with the app in front, it is opened again', async () => {
    vi.useFakeTimers(); const { page, mic } = stage(); const changed = vi.fn(); const stuck = vi.fn(); watchMuted(mic, { changed, stuck }, page);
    const stream: any = { getAudioTracks: () => [mic], getVideoTracks: () => [] }; expect(mediaStateOf(stream).mic).toBe(true);
    mic.say('mute'); expect(changed).toHaveBeenCalledTimes(1); expect(mediaStateOf(stream).mic).toBe(false);
    await vi.advanceTimersByTimeAsync(MUTED_FOR_MS - 100); mic.say('unmute'); await vi.advanceTimersByTimeAsync(10_000); expect(changed).toHaveBeenCalledTimes(2); expect(stuck).not.toHaveBeenCalled();
    // In the other app nothing is opened: it waits for the person to come back.
    page.visibilityState = 'hidden'; mic.say('mute'); await vi.advanceTimersByTimeAsync(60_000); expect(stuck).not.toHaveBeenCalled();
    page.show(true); await vi.advanceTimersByTimeAsync(MUTED_FOR_MS + 10); expect(stuck).toHaveBeenCalledTimes(1);
    // With the app in front the whole time it was the person: the key of a laptop, or the browser's own button.
    mic.say('unmute'); mic.say('mute'); await vi.advanceTimersByTimeAsync(60_000); expect(changed).toHaveBeenCalledTimes(5); expect(stuck).toHaveBeenCalledTimes(1);
    mic.say('ended'); expect(page.seen.size).toBe(0); vi.useRealTimers();
  });
  it('the screen stays on in a voice call only where the page stops with it', () => {
    expect(keepsScreenOn('video', { userAgent: 'Android' })).toBe(true); expect(keepsScreenOn('audio', { userAgent: 'Mozilla/5.0 (Linux; Android 15) Chrome/159' })).toBe(false);
    expect(keepsScreenOn('audio', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_5 like Mac OS X)' })).toBe(true);
    expect(keepsScreenOn('audio', { userAgent: 'Macintosh', platform: 'MacIntel', maxTouchPoints: 5 })).toBe(true); expect(keepsScreenOn('audio', { userAgent: 'Macintosh', platform: 'MacIntel', maxTouchPoints: 0 })).toBe(false);
  });
});

describe('in the chat', () => {
  const chat = readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
  it('hanging up stops looking for a microphone', () => {
    expect(chat).toMatch(/const performEndCall = useCallback\(\(\) => \{[\s\S]{0,260}stopMicRecoveryRef\.current\(\);/);
  });
  it('one change of device at a time', () => {
    for (const f of ['toggleVoiceIsolation = useCallback', 'toggleDataSaver = useCallback', 'const switchCamera = async']) {
      const body = chat.slice(chat.indexOf(f), chat.indexOf(f) + 1600);
      expect(body, f).toMatch(/deviceBusyRef\.current\) return;/);
      expect(body, f).toMatch(/finally \{ deviceBusyRef\.current = false;/);
    }
  });
  it('your own picture starts under the last line of the top bar', () => {
    const chrome = readFileSync('components/chat/call/CallChrome.tsx', 'utf8');
    expect(chrome).toContain("top: corner[0] === 't' ? 'calc(max(16px, env(safe-area-inset-top, 16px)) + 88px)' : undefined");
  });
});
