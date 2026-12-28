/**
 * lib/calls/take-back.ts: takes back a question about a running connection, and the voice goes on (29 Dec 2026).
 *
 * A side that asked something and got no answer takes its question back (`rollback`), and nothing should have changed. In
 * Chrome it does: on the side that answered the call, an offer taken back takes with it the voice and the picture that it was
 * sending. In Chrome 159 they come back with the next thing agreed. In 143 they do not, whatever is agreed after it, until
 * each track is put in its place again; and an offer of the other side that is taken back leaves what is sent with nobody who
 * can read it. The connection says "connected" all the time. Found by scripts/ui/call-storm.mjs (SEED=38028) and read in both
 * versions with scripts/calls/change-engines.mjs.
 */
import { agreedOnly, answerable } from '@/lib/calls/sdp';

type Pc = Pick<RTCPeerConnection, 'signalingState' | 'remoteDescription' | 'localDescription' | 'createOffer' | 'setLocalDescription' | 'setRemoteDescription' | 'getSenders'>;

/**
 * This side alone agrees again on what there was: a new offer of its own and, as the answer, the description of the other side
 * that it already has, with `change`. Nothing travels, and the path is the same. It throws if the browser does not take it.
 */
export async function agreeAlone(pc: Omit<Pc, 'getSenders'>, tune: (sdp: string) => string, change: (sdp: string) => string = (s) => s): Promise<boolean> {
  const theirs = pc.remoteDescription?.sdp; const ours = pc.localDescription?.sdp;
  if (pc.signalingState !== 'stable' || !theirs || !ours) return false;
  const offer = await pc.createOffer();
  if (!answerable(offer.sdp ?? '', theirs)) return false;
  const answer = change(agreedOnly(theirs, ours, { as: 'answer', to: offer.sdp ?? '' }));
  await pc.setLocalDescription({ type: 'offer', sdp: tune(offer.sdp ?? '') });
  await pc.setRemoteDescription({ type: 'answer', sdp: answer });
  return true;
}

/** Each track in the place where it is. It is what makes Chrome 143 send again, once something is agreed. */
export async function sendAgain(pc: Pick<RTCPeerConnection, 'getSenders'>): Promise<void> {
  await Promise.all(pc.getSenders().map((s) => (s.track ? s.replaceTrack(s.track).catch((e) => console.warn('[Call] a track could not be put again in its place:', String((e as Error)?.message ?? e).slice(0, 160))) : undefined)));
}

/** Leaves the connection as it was before the question on its way, if there is one, and sending. For `inTurn`. */
export async function takeBack(pc: Pc, tune: (sdp: string) => string): Promise<void> {
  const undo = { type: 'rollback' } as RTCSessionDescriptionInit;
  try {
    if (pc.signalingState === 'have-local-offer') await pc.setLocalDescription(undo as RTCLocalSessionDescriptionInit);
    else if (pc.signalingState === 'have-remote-offer') await pc.setRemoteDescription(undo);
    await agreeAlone(pc, tune);
  } catch (e) {
    console.warn('[Call] the connection did not agree again on what there was:', String((e as Error)?.message ?? e).slice(0, 160));
    if (pc.signalingState === 'have-local-offer') await pc.setLocalDescription(undo as RTCLocalSessionDescriptionInit).catch(() => {});
  }
  await sendAgain(pc);
}
