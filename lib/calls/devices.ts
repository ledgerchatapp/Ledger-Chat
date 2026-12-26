/**
 * lib/calls/devices.ts: the microphone and the camera while a call runs (24 Dec 2026).
 *
 *   - Turning the camera around asked for the other one before it let go of the first, and without a size:
 *     many phones cannot hold two cameras open, so it failed, and when it worked the picture changed
 *     quality and data saver was forgotten. Now the first camera is let go, the second is asked for with
 *     the call's own size, and if it does not open the first one comes back.
 *   - Noise suppression and data saver opened the same device a second time. Now the open track is asked to
 *     change; only a browser that does not do it gets a new capture.
 *   - A microphone taken by another app or unplugged ended for good: the only way out was to hang up.
 *     Now it is opened again, at once and each time a device appears.
 *   - 26 Dec 2026: and a few times more by itself, and when the person comes back to the app: a phone call or an
 *     assistant that lets go of the microphone does not change the list of devices. A system can also leave the track
 *     open and silent ("mute"): the other person heard nothing and saw an open microphone (`watchMuted`).
 */
import { CALL_AUDIO, callVideo } from '@/lib/calls/media';

export type Facing = 'user' | 'environment';
export type Media = Pick<MediaDevices, 'getUserMedia'>;

const stop = (t: MediaStreamTrack | null | undefined) => { try { t?.stop(); } catch { /* already stopped */ } };

const micFor = (noiseSuppression: boolean): MediaTrackConstraints => ({ ...CALL_AUDIO, noiseSuppression });

async function only(media: Media, c: MediaStreamConstraints): Promise<MediaStreamTrack> {
  const track = (await media.getUserMedia(c)).getTracks()[0];
  if (!track) throw new Error('No track');
  return track;
}

export const openMicrophone = (media: Media, noiseSuppression: boolean) => only(media, { audio: micFor(noiseSuppression) });

/** The track with noise suppression as asked: the same one if the browser could change it, or a new one. */
export async function setNoiseSuppression(media: Media, track: MediaStreamTrack, on: boolean): Promise<MediaStreamTrack> {
  try {
    await track.applyConstraints(micFor(on));
    if (track.getSettings().noiseSuppression === on) return track;
  } catch { /* cannot be changed on an open microphone here */ }
  return openMicrophone(media, on);
}

/** The camera track at the size data saver asks for (or back in HD), changed in place when possible. */
export async function setDataSaverOn(media: Media, track: MediaStreamTrack, facing: Facing, saver: boolean): Promise<MediaStreamTrack> {
  try {
    await track.applyConstraints(callVideo(facing, saver));
    // Whatever the phone's shape: 360 lines and 15 pictures, or more than that.
    const { width = 0, height = 0 } = track.getSettings();
    if ((Math.min(width, height) <= 400) === saver && width > 0) return track;
  } catch { /* cannot be changed on an open camera here */ }
  return only(media, { video: callVideo(facing, saver) });
}

export interface Turned {
  /** Null when neither camera opens any more: the call goes on without a picture. */
  track: MediaStreamTrack | null;
  facing: Facing;
  turned: boolean;
}

/** Turns the camera around. `old` is stopped first; it is opened again if the other one does not open. */
export async function turnCamera(media: Media, old: MediaStreamTrack, from: Facing, saver: boolean): Promise<Turned> {
  const to: Facing = from === 'user' ? 'environment' : 'user';
  const was = old.getSettings?.().deviceId;
  stop(old);
  try {
    return { track: await only(media, { video: { ...callVideo(to, saver), facingMode: { exact: to } } }), facing: to, turned: true };
  } catch { /* no camera says it faces that way (a computer), or it is busy */ }
  try {
    const track = await only(media, { video: callVideo(to, saver) });
    const now = track.getSettings?.() ?? {};
    const same = (!!was && now.deviceId === was) || (!!now.facingMode && now.facingMode !== to);
    return { track, facing: same ? from : to, turned: !same };
  } catch { /* below */ }
  try { return { track: await only(media, { video: callVideo(from, saver) }), facing: from, turned: false }; } catch { return { track: null, facing: from, turned: false }; }
}

/** After the first try, when to try again without anything having changed. Then only when something does. */
export const MIC_RETRY_MS = [2_000, 5_000, 10_000, 20_000];
/** How long a new track may take to have sound in it. */
const UNMUTE_MS = 1_000;

/** Resolves when the track has sound, or false if the system keeps it silent. */
function hasSound(track: MediaStreamTrack): Promise<boolean> {
  if (!track.muted) return Promise.resolve(true);
  return new Promise((done) => {
    const end = (ok: boolean) => { clearTimeout(timer); track.removeEventListener?.('unmute', yes); done(ok); };
    const yes = () => end(true); const timer = setTimeout(() => end(!track.muted), UNMUTE_MS);
    track.addEventListener?.('unmute', yes);
  });
}
type Page = Pick<Document, 'addEventListener' | 'removeEventListener' | 'visibilityState'>;
const thisPage = (): Page | undefined => (typeof document === 'undefined' ? undefined : document);

/**
 * Opens a microphone that stopped: now, a few times more (MIC_RETRY_MS), each time the list of devices changes (the
 * headset is back) and when the person comes back to the page, until `wanted` says no. Gives the function that stops trying.
 */
export function recoverMicrophone(o: {
  media: Media & Partial<Pick<MediaDevices, 'addEventListener' | 'removeEventListener'>>;
  noiseSuppression: () => boolean;
  wanted: () => boolean;
  got: (track: MediaStreamTrack) => void | Promise<void>;
  /** The first try did not work: the moment to tell the person. */
  failed: () => void;
  page?: Page;
}): () => void {
  const page = o.page ?? thisPage();
  let done = false; let busy = false; let told = false; let tries = 0; let timer: ReturnType<typeof setTimeout> | undefined;
  const seen = () => { if (page?.visibilityState === 'visible') void again(); };
  const finish = () => { done = true; clearTimeout(timer); o.media.removeEventListener?.('devicechange', again); page?.removeEventListener('visibilitychange', seen); };
  async function again() {
    if (done || busy) return;
    if (!o.wanted()) { finish(); return; }
    busy = true;
    try {
      const track = await openMicrophone(o.media, o.noiseSuppression());
      const sound = await hasSound(track);
      if (done || !o.wanted()) { stop(track); finish(); return; }
      if (!sound) { stop(track); throw new Error('silent'); }
      finish();
      await o.got(track);
    } catch {
      if (!told) { told = true; o.failed(); }
      if (!done && tries < MIC_RETRY_MS.length) { clearTimeout(timer); timer = setTimeout(() => void again(), MIC_RETRY_MS[tries]); tries += 1; }
    } finally { busy = false; }
  }
  o.media.addEventListener?.('devicechange', again);
  page?.addEventListener('visibilitychange', seen);
  void again();
  return finish;
}

/** A microphone or a camera that the system keeps silent for this long, with the app in front, is not coming back by itself. */
export const MUTED_FOR_MS = 4_000;

/**
 * Watches a track that the system can silence without ending it: a phone call, an assistant, another app. `changed`
 * runs each time, so the other person is told; `stuck` when it stays silent with the app in front after somebody was away from
 * it, as for a phone call. Silenced with the app in front the whole time it was the person: the key of a laptop, or the
 * browser's own button. That is not undone.
 */
export function watchMuted(track: Pick<MediaStreamTrack, 'muted' | 'readyState' | 'addEventListener'>, on: { changed: () => void; stuck: () => void }, page: Page | undefined = thisPage()): void {
  let timer: ReturnType<typeof setTimeout> | undefined; let away = false;
  const wait = () => {
    clearTimeout(timer);
    if (!track.muted || track.readyState !== 'live') { page?.removeEventListener('visibilitychange', wait); away = false; return; }
    if (page && page.visibilityState !== 'visible') { away = true; return; } // it is in the other app: nothing opens from here
    if (page && !away) return;
    timer = setTimeout(() => { if (track.muted && track.readyState === 'live') on.stuck(); }, MUTED_FOR_MS);
  };
  track.addEventListener('mute', () => { on.changed(); page?.addEventListener('visibilitychange', wait); wait(); });
  track.addEventListener('unmute', () => { on.changed(); wait(); });
  track.addEventListener('ended', wait);
}

/**
 * On an iPhone or iPad a page stops when the screen locks, and a call with it: so there the screen stays on in voice calls
 * too, not only with a picture (B32). Elsewhere a voice call goes on with the screen off.
 */
export function keepsScreenOn(kind: 'audio' | 'video', nav: { userAgent?: string; platform?: string; maxTouchPoints?: number } = typeof navigator === 'undefined' ? {} : navigator): boolean {
  if (kind === 'video') return true;
  return /iPhone|iPad|iPod/.test(nav.userAgent ?? '') || (nav.platform === 'MacIntel' && (nav.maxTouchPoints ?? 0) > 1);
}
