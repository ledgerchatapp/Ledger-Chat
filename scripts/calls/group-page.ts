// scripts/calls/group-page.ts: one person of the group call that group-engines.mjs plays. The app's own session
// (lib/calls/group-call-session.ts) in a page of its own, with the browser's camera, microphone and screen.
import { GroupCallSession, type GroupCallView } from '@/lib/calls/group-call-session';
import { parseGroupCallSignal } from '@/lib/calls/group-call';
import { recoverMicrophone, watchMuted } from '@/lib/calls/devices';

const w = window as any;
let session: any = null; let view: GroupCallView | null = null; const pcs: RTCPeerConnection[] = []; const posts: Array<{ t: string; length: number }> = [];
let joinedAt = 0; const connectedAt: Record<string, number> = {};
const videos = new Map<string, HTMLVideoElement>();

/** What the screen does with a stream: play it, so the browser decodes what a person would see. */
function show(v: GroupCallView) {
  view = v;
  for (const p of v.peers) {
    if (p.link === 'connected' && !connectedAt[p.key]) connectedAt[p.key] = Math.round(performance.now() - joinedAt);
    if (!p.stream) continue;
    let el = videos.get(p.key); if (!el) { el = document.createElement('video'); el.autoplay = true; el.playsInline = true; el.style.cssText = 'width:2px;height:2px'; document.body.append(el); videos.set(p.key, el); }
    if (el.srcObject !== p.stream) { el.srcObject = p.stream; void el.play().catch(() => {}); }
  }
}

w.person = {
  async start(o: { inbox: string; everyone: string[]; media: 'audio' | 'video'; ice: RTCIceServer[]; call: string }) {
    joinedAt = performance.now();
    session = new GroupCallSession({
      groupId: 'bench', selfInbox: o.inbox,
      post: async (content) => { posts.push({ t: JSON.parse(content.slice(content.indexOf('{'))).t, length: content.length }); await w.postOut(o.inbox, content); },
      readMembers: async () => o.everyone, iceServers: async () => o.ice,
      getMedia: (c) => navigator.mediaDevices.getUserMedia(c),
      getScreen: () => (navigator.mediaDevices as any).getDisplayMedia({ video: true, audio: false }),
      makeConnection: (c: RTCConfiguration) => { const pc = new RTCPeerConnection(c); pcs.push(pc); return pc; },
      onChange: show, adapt: true,
      recoverMic: (r: any) => recoverMicrophone({ media: navigator.mediaDevices, noiseSuppression: () => true, ...r }), watchMic: watchMuted,
    } as any, o.media, o.call);
    await session.start();
  },
  hear(from: string, content: string) { const s = parseGroupCallSignal(content, from); if (s) session?.hear(s); },
  mic: (on: boolean) => session.setMic(on), cam: (on: boolean) => session.setCam(on), screen: (on: boolean) => session.setScreen(on), leave: () => session.leave(), rejoin: () => session.rejoin(), look: (w: any) => session.look(w),
  /** The headset goes: the microphone that was open ends, as the browser does it. */
  loseMic: () => { const t = view!.me.stream!.getAudioTracks()[0]; t.stop(); t.dispatchEvent(new Event('ended')); },
  /** What has arrived from the person in place `n` of the view. */
  async from(n: number) {
    const o = { w: 0, h: 0, frames: 0, voice: 0 }; const link = session.links.get(view!.peers[n]?.key); if (!link) return o;
    (await link.pc.getStats()).forEach((r: any) => { if (r.type !== 'inbound-rtp') return; if (r.kind === 'video') { o.w = r.frameWidth ?? 0; o.h = r.frameHeight ?? 0; o.frames = r.framesDecoded ?? 0; } else o.voice = r.packetsReceived ?? 0; });
    return o;
  },
  levels: () => [...session.links.values()].map((l: any) => `${l.level}/${l.want}${l.held ? '/held' : ''}`),
  posts: () => posts, connectedAt: () => connectedAt,
  view: () => view && ({ phase: view.phase, end: view.end, me: { ...view.me, stream: undefined }, peers: view.peers.map((p: any) => ({ ...p, stream: undefined, tracks: p.stream?.getTracks().map((t: MediaStreamTrack) => `${t.kind}:${t.readyState}`) })) }),
  /** Totals since the start, of every open connection. */
  async stats() {
    const o = { at: performance.now(), sent: 0, links: [] as any[] };
    for (const pc of pcs) {
      if (pc.connectionState === 'closed') continue;
      const l: any = { state: pc.connectionState, room: 0, out: { frames: 0, w: 0, h: 0, bytes: 0, limit: '', codec: '' }, in: { frames: 0, w: 0, h: 0, voice: 0, heard: 0, invented: 0 }, route: '' };
      const all: any = await pc.getStats();
      all.forEach((r: any) => {
        if (r.type === 'transport') { o.sent += r.bytesSent ?? 0; const c = all.get(r.selectedCandidatePairId); if (c) { l.route = all.get(c.localCandidateId)?.candidateType; l.room = Math.round((c.availableOutgoingBitrate ?? 0) / 1000); } }
        if (r.type === 'outbound-rtp' && r.kind === 'video') { l.out.frames += r.framesEncoded ?? 0; l.out.w = r.frameWidth ?? l.out.w; l.out.h = r.frameHeight ?? l.out.h; l.out.bytes += r.bytesSent ?? 0; l.out.limit = r.qualityLimitationReason; l.out.codec = all.get(r.codecId)?.mimeType; }
        if (r.type === 'inbound-rtp' && r.kind === 'video') { l.in.frames += r.framesDecoded ?? 0; l.in.w = r.frameWidth ?? l.in.w; l.in.h = r.frameHeight ?? l.in.h; }
        if (r.type === 'inbound-rtp' && r.kind === 'audio') { l.in.voice += r.packetsReceived ?? 0; l.in.heard += r.totalSamplesReceived ?? 0; l.in.invented += r.concealedSamples ?? 0; }
      });
      o.links.push(l);
    }
    return o;
  },
};
