/**
 * lib/calls/send.ts: what this side sends at each level (lib/calls/adapt.ts): the picture, and the voice with the
 * length of its packets (lib/calls/packets.ts). 26 Dec 2026.
 *
 * On the network, with the headers, the encryption and the seal (IPv4, through the relay):
 *
 *                    until now                with longer packets
 *   full             32 kbps, 20 ms   70      32 kbps, 20 ms   70
 *   light            24 kbps, 20 ms   62      24 kbps, 40 ms   43
 *   voice            16 kbps, 20 ms   54      24 kbps, 60 ms   35
 *   voice, thin                               16 kbps, 60 ms   28
 *
 * The road saved in headers goes to the voice: with one packet of ten lost, 24 kbps in packets of 60 ms sound better
 * than 16 kbps in packets of 20 (PESQ 2.8 and 1.9 in the lab) and take less. Longer packets add delay, so a good
 * network keeps 20 ms.
 */
import type { SendLevel } from '@/lib/calls/adapt';
import { tuneSenders } from '@/lib/calls/media';
import { USUAL_PACKET_MS, packetMsOf, setPacketMs, type PacketMs } from '@/lib/calls/packets';
import { ROLLOUT_SALT, inRollout } from '@/lib/flags/rollout';

export interface VoicePlan { bitrate: number; ms: PacketMs }
export const VOICE_PLAN: Record<SendLevel | 'thin', VoicePlan> = {
  full: { bitrate: 32_000, ms: 20 },
  light: { bitrate: 24_000, ms: 40 },
  voice: { bitrate: 24_000, ms: 60 },
  thin: { bitrate: 16_000, ms: 60 },
};

export interface SendAs {
  level: SendLevel;
  /** Not even the voice of `voice` arrives whole. */
  thin?: boolean;
  saver?: boolean;
  /** The voice may go in longer packets (callPacketsOn). */
  packets?: boolean;
  /** What every description of the call goes through (useCallSeal.sdp). */
  tune?: (sdp: string) => string;
}

/** Sends at this level from now on. Where the packets cannot be longer, the voice is the one there was. */
export async function sendAs(pc: RTCPeerConnection | null | undefined, o: SendAs): Promise<void> {
  if (!pc) return;
  const plan = VOICE_PLAN[o.thin && o.level === 'voice' ? 'thin' : o.level];
  // The picture first: it is what fills the road. The browser takes a moment to change the packets.
  const was = packetMsOf(pc);
  await tuneSenders(pc, { saver: o.saver, level: o.level, voiceBitrate: o.packets && was === plan.ms ? plan.bitrate : undefined });
  if (was === (o.packets ? plan.ms : USUAL_PACKET_MS)) return;
  if (await setPacketMs(pc, o.packets ? plan.ms : USUAL_PACKET_MS, o.tune)) await tuneSenders(pc, { saver: o.saver, level: o.level, voiceBitrate: o.packets ? plan.bitrate : undefined });
}

/**
 * Longer packets on a weak network. NEXT_PUBLIC_CALL_PACKETS takes them away without touching the code: "0" for
 * nobody, "20%" for one in five accounts (lib/flags/rollout.ts).
 */
export function callPacketsOn(account: string | null | undefined, value: string | undefined = process.env.NEXT_PUBLIC_CALL_PACKETS): boolean {
  return inRollout(value || '1', account, ROLLOUT_SALT.callPackets);
}
