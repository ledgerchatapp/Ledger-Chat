/**
 * lib/calls/packets.ts: how much sound goes in each packet of voice, changed while people talk (26 Dec 2026).
 *
 * Voice goes out in 50 packets a second, and each carries about 95 bytes that are not voice: the headers of
 * the network and of the relay, the encryption of the connection and the seal. At 16 kbps that is seven bytes
 * of every ten. With 60 ms in each packet there are 17 a second, and 24 kbps of voice take less of a weak
 * road than 16 did (docs/audit/VERIFICATION_2026-12-26_LLAMADAS_VOZ_Y_RED.md).
 *
 * A browser takes the length from the description of the other side (`a=ptime`), and PeerJS does not
 * negotiate a running connection again. Nothing has to be negotiated: each side sets its own new offer and,
 * as the answer, the description of the other side that it already has, with another ptime. Nothing travels, the
 * other app does not notice, and an older one hears it the same.
 */
import { agreedOnly, answerable, sections } from '@/lib/calls/sdp';
import { inTurn } from '@/lib/calls/in-turn';

export type PacketMs = 20 | 40 | 60;

/** What the browser does by itself. A new connection always starts here. */
export const USUAL_PACKET_MS: PacketMs = 20;

const now = new WeakMap<object, PacketMs>();
/** The length this side asked for on `pc`. */
export const packetMsOf = (pc: object): PacketMs => now.get(pc) ?? USUAL_PACKET_MS;

/** The description with this length asked for in its sound, and nothing else changed. */
export function withPacketMs(sdp: string, ms: PacketMs): string {
  return sections(sdp, (lines) => {
    if (!lines[0].startsWith('m=audio ')) return lines;
    return [...lines.filter((l) => !/^a=(max)?ptime:/.test(l)), `a=ptime:${ms}`, `a=maxptime:${ms}`];
  });
}

type Pc = Pick<RTCPeerConnection, 'signalingState' | 'connectionState' | 'remoteDescription' | 'localDescription' | 'createOffer' | 'setLocalDescription' | 'setRemoteDescription'>;

/**
 * From now on this side sends its voice in packets of `ms`. True when it does. `tune`: what every offer of
 * the call goes through (useCallSeal.sdp). If the browser does not take it, the connection stays as it was.
 */
export function setPacketMs(pc: Pc | null | undefined, ms: PacketMs, tune: (sdp: string) => string = (s) => s): Promise<boolean> {
  if (!pc) return Promise.resolve(false);
  return inTurn(pc, async () => {
    if (packetMsOf(pc) === ms) return true;
    const theirs = pc.remoteDescription; const ours = pc.localDescription;
    if (pc.signalingState !== 'stable' || pc.connectionState !== 'connected' || !theirs?.sdp || !ours?.sdp) return false;
    const offer = await pc.createOffer();
    if (!answerable(offer.sdp ?? '', theirs.sdp)) return false;
    const answer = withPacketMs(agreedOnly(theirs.sdp, ours.sdp, { as: 'answer', to: offer.sdp ?? '' }), ms);
    try {
      await pc.setLocalDescription({ type: 'offer', sdp: tune(offer.sdp ?? '') });
      await pc.setRemoteDescription({ type: 'answer', sdp: answer });
      now.set(pc, ms);
      return true;
    } catch (e) {
      console.warn('[Call] the length of the voice packets stays as it was:', String((e as Error)?.message ?? e).slice(0, 160));
      if ((pc.signalingState as string) === 'have-local-offer') await pc.setLocalDescription({ type: 'rollback' }).catch(() => {});
      return false;
    }
  });
}
