/**
 * lib/calls/group-send.ts: what one person of a group call sends to each of the others (27 Dec 2026).
 *
 * In a mesh everybody sends their picture as many times as people there are. Without a limit each copy went
 * at full size: measured with six people on one machine, the pictures stopped and a tenth of the voice had to
 * be invented; with eight, almost half of it. So the whole of what goes out stays about the same however many
 * people there are, and it is shared out: more people, smaller pictures. The voice always goes first.
 *
 * And nobody sends what nobody looks at: each device says of each person whether it shows them large, small or
 * not at all (`Want`), and a picture that is not on the screen is not even encoded.
 *
 * Measured with scripts/calls/group-engines.mjs. Pure but for `tuneLink`.
 */
import { CAMERA_LIGHT } from '@/lib/calls/media';
import type { SendLevel } from '@/lib/calls/adapt';
import { inTurn } from '@/lib/calls/in-turn';

/** How the other device shows this person: across the screen, in a small tile, or not at all. */
export type Want = 'big' | 'mid' | 'small' | 'none';
/** Between two devices of a mesh there is no `mid`: an app from before it does not know the word (lib/calls/sfu/layers.ts). */
export const isWant = (v: unknown): v is Want => v === 'big' || v === 'small' || v === 'none';

export interface Picture {
  /** The short side of the picture, in lines. */
  lines: number;
  fps: number;
  /** Bits per second, at most. The browser goes below it by itself. */
  bitrate: number;
}

/** The camera, by how many others are in the call. */
const CAMERA: ReadonlyArray<{ upTo: number; picture: Picture }> = [
  { upTo: 1, picture: { lines: 540, fps: 30, bitrate: 1_200_000 } },
  { upTo: 2, picture: { lines: 360, fps: 24, bitrate: 600_000 } },
  { upTo: 3, picture: { lines: 360, fps: 20, bitrate: 420_000 } },
  { upTo: 5, picture: { lines: 240, fps: 15, bitrate: 220_000 } },
  { upTo: 7, picture: { lines: 180, fps: 12, bitrate: 120_000 } },
  { upTo: Infinity, picture: { lines: 144, fps: 8, bitrate: 60_000 } },
];
/** A shared screen: its text has to be read, so it loses pictures a second before it loses size. */
const SCREEN: ReadonlyArray<{ upTo: number; picture: Picture }> = [
  { upTo: 2, picture: { lines: 1080, fps: 15, bitrate: 1_500_000 } },
  { upTo: 4, picture: { lines: 1080, fps: 8, bitrate: 800_000 } },
  { upTo: 7, picture: { lines: 720, fps: 5, bitrate: 450_000 } },
  { upTo: Infinity, picture: { lines: 720, fps: 3, bitrate: 250_000 } },
];
const SMALL: Picture = { lines: CAMERA_LIGHT.lines, fps: CAMERA_LIGHT.fps, bitrate: CAMERA_LIGHT.bitrate };
/** A screen on a weak road: still 720 lines, or its text says nothing. */
const SCREEN_LIGHT: Picture = { lines: 720, fps: 3, bitrate: 150_000 };

const least = (a: Picture, b: Picture): Picture => ({ lines: Math.min(a.lines, b.lines), fps: Math.min(a.fps, b.fps), bitrate: Math.min(a.bitrate, b.bitrate) });
const forCount = (table: typeof CAMERA, others: number) => table.find((r) => others <= r.upTo)!.picture;

export interface SendTo { others: number; want: Want; level: SendLevel; screen: boolean }

/** The picture for one person, or null when none goes to them. */
export function pictureFor(o: SendTo): Picture | null {
  if (o.want === 'none' || o.level === 'voice') return null;
  const base = forCount(o.screen ? SCREEN : CAMERA, Math.max(1, o.others));
  // A small tile shows a face as well as a screen; what a screen says is only read large.
  const shown = o.want === 'small' ? least(base, SMALL) : base;
  return o.level === 'light' ? least(shown, o.screen ? SCREEN_LIGHT : SMALL) : shown;
}

/**
 * The first second of a connection: few lines, and already the bitrate of the whole picture. The browser does not know yet
 * what the road carries, and it finds out up to what it may send. Asked for every line at once it goes down by itself, and
 * then takes some 14 s to come back up on a perfect network.
 */
export const atFirst = (p: Picture | null): Picture | null => p && { ...p, lines: Math.min(p.lines, CAMERA_LIGHT.lines) };

/** Voice, in bits per second: 32 kbps as in a call between two, 24 when it goes to many or the road is narrow. */
export const voiceFor = (others: number, level: SendLevel): number => (level !== 'full' || others > 3 ? 24_000 : 32_000);

/**
 * The browser's idea of what fits only means something while more than this is being sent: with small pictures it
 * stays low on the best of networks, and it would be taken for a weak one.
 */
export const ESTIMATE_COUNTS_FROM = 400_000;

/**
 * Opus for a group: as between two people (lib/calls/media.ts) and with silence that is not sent, because in a
 * group most people are quiet most of the time. It asks the others for it, so it goes in what is posted.
 */
export function quietOpus(sdp: string): string {
  const opus = new Set([...sdp.matchAll(/^a=rtpmap:(\d+) opus\/48000/gim)].map((m) => m[1]));
  return sdp.replace(/^a=fmtp:(\d+) ([^\r\n]*)/gm, (line, pt: string, params: string) => (opus.has(pt) && !/(^|;)\s*usedtx=/.test(params) ? `a=fmtp:${pt} ${params};usedtx=1` : line));
}

/** Puts it on the connection. A browser that refuses a field keeps its own way. */
export function tuneLink(pc: Pick<RTCPeerConnection, 'getSenders'>, o: { picture: Picture | null; voice: number; screen: boolean }): Promise<void> {
  if (typeof pc.getSenders !== 'function') return Promise.resolve();
  return inTurn(pc, async () => {
    for (const sender of pc.getSenders()) {
      const kind = sender.track?.kind;
      if (!kind) continue;
      try {
        const p = sender.getParameters() as RTCRtpSendParameters & { degradationPreference?: string };
        if (!p.encodings?.length) continue; // not negotiated yet: it is asked again when it is
        for (const e of p.encodings) {
          if (kind === 'audio') {
            e.priority = 'high'; e.networkPriority = 'high'; e.maxBitrate = o.voice;
            continue;
          }
          e.active = !!o.picture;
          e.priority = 'low';
          if (!o.picture) continue;
          const { width = 0, height = 0 } = sender.track?.getSettings?.() ?? {};
          e.maxBitrate = o.picture.bitrate;
          e.maxFramerate = o.picture.fps;
          e.scaleResolutionDownBy = Math.max(1, Math.min(width, height) / o.picture.lines || 1);
        }
        if (kind === 'video') p.degradationPreference = o.screen ? 'maintain-resolution' : 'balanced';
        await sender.setParameters(p);
      } catch { /* the browser keeps what it had */ }
    }
  });
}
