/**
 * lib/calls/sfu/media.ts: what goes to the server while there is nothing to send (28 Dec 2026): a black picture and silence.
 * The server forgets a track that sends nothing for thirty seconds, and with these a camera is turned on without agreeing
 * anything again.
 */
import { inRollout, ROLLOUT_SALT } from '@/lib/flags/rollout';
import { sfuApi } from './api';
import type { CloudParts } from './cloud';
import { canCloseFrames, SfuFrames } from './frames';

/**
 * On for everyone, and it does nothing until the server has its two keys (lib/calls/sfu/server.ts). NEXT_PUBLIC_CALL_SFU takes
 * it away without touching the code: "0" for nobody, "20%" for one in five accounts.
 */
export function callSfuOn(account: string | null | undefined, value: string | undefined = process.env.NEXT_PUBLIC_CALL_SFU): boolean {
  return inRollout(value || '1', account, ROLLOUT_SALT.callSfu);
}

export function blankPicture(): MediaStreamTrack {
  const c = document.createElement('canvas'); c.width = 640; c.height = 360; const g = c.getContext('2d')!; let n = 0;
  const track = (c as HTMLCanvasElement & { captureStream(fps?: number): MediaStream }).captureStream(1).getVideoTracks()[0];
  // One dot that changes: a canvas that does not change gives no pictures.
  const draw = () => { n ^= 1; g.fillStyle = 'black'; g.fillRect(0, 0, c.width, c.height); g.globalAlpha = 0.02; g.fillStyle = n ? 'white' : 'black'; g.fillRect(0, 0, 2, 2); g.globalAlpha = 1; };
  draw(); const t = setInterval(() => { if (track.readyState === 'ended') clearInterval(t); else draw(); }, 1_000);
  return track;
}

export function silentVoice(): MediaStreamTrack {
  const ctx = new AudioContext(); const out = ctx.createMediaStreamDestination(); const o = ctx.createOscillator(); const g = ctx.createGain(); g.gain.value = 0;
  o.connect(g).connect(out); o.start();
  // Safari lets it run only once the page is using the microphone, which is being asked for at the same time.
  const wake = (n: number) => { if (ctx.state === 'running' || ctx.state === 'closed') return; void ctx.resume().catch(() => {}); if (n) setTimeout(() => wake(n - 1), 200); }; wake(50);
  const track = out.stream.getAudioTracks()[0]; const stop = track.stop.bind(track);
  track.stop = () => { stop(); void ctx.close().catch(() => {}); };
  return track;
}

/** Null where this browser cannot close each frame itself: there the call goes person to person, as before. */
export async function cloudParts(): Promise<CloudParts | null> {
  if (!canCloseFrames()) return null;
  const frames = await SfuFrames.start(); return frames && { api: sfuApi(), frames, blank: blankPicture, silence: silentVoice };
}
