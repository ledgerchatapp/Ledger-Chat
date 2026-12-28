// scripts/calls/group-page.ts: one person of the group call that group-engines.mjs plays. The app's own session
// (lib/calls/group-call-session.ts) in a page of its own, with the browser's camera, microphone and screen.
import { GroupCallSession, type GroupCallView } from '@/lib/calls/group-call-session';
import { parseGroupCallSignal } from '@/lib/calls/group-call';
import { recoverMicrophone, watchMuted } from '@/lib/calls/devices';

const w = window as any;
let session: any = null; let view: GroupCallView | null = null; const pcs: RTCPeerConnection[] = []; const posts: Array<{ t: string; length: number }> = [];
let joinedAt = 0; const connectedAt: Record<string, number> = {};
const videos = new Map<string, HTMLVideoElement>(); const screens = new Map<string, HTMLVideoElement>(); const sounds = new Map<string, HTMLAudioElement>();
const play = <T extends HTMLMediaElement>(all: Map<string, T>, key: string, kind: 'video' | 'audio', stream: MediaStream | null | undefined) => {
  let el = all.get(key); if (!stream) { if (el) el.srcObject = null; return; }
  if (!el) { el = document.createElement(kind) as T; el.autoplay = true; (el as any).playsInline = true; if (kind === 'video') (el as any).muted = true; el.style.cssText = 'width:2px;height:2px'; document.body.append(el); all.set(key, el); }
  if (el.srcObject !== stream) { el.srcObject = stream; void el.play().catch(() => {}); }
};

/** What the screen does with a stream: play it, so the browser decodes what a person would see. */
function show(v: GroupCallView) {
  view = v;
  for (const p of v.peers) {
    if (p.link === 'connected' && !connectedAt[p.key]) connectedAt[p.key] = Math.round(performance.now() - joinedAt);
    play(videos, p.key, 'video', p.stream); play(screens, p.key, 'video', (p as any).screenStream); play(sounds, p.key, 'audio', (p as any).sound);
  }
}

/** For a browser with no camera of its own to pretend: a drawing that moves, and a tone. */
function drawn(c: MediaStreamConstraints, wide = 1280, high = 720): MediaStream {
  const out = new MediaStream();
  if (c.video) { const el = document.createElement('canvas'); el.width = wide; el.height = high; const g = el.getContext('2d')!; let n = 0; const s = (el as any).captureStream(30) as MediaStream; const track = s.getVideoTracks()[0]; const t = setInterval(() => { if (track.readyState === 'ended') return clearInterval(t); n += 1; g.fillStyle = 'navy'; g.fillRect(0, 0, wide, high); for (let i = 0; i < 40; i++) { g.fillStyle = `hsl(${(i * 9 + n) % 360} 80% 50%)`; g.fillRect((i * 97 + n * 5) % wide, (i * 53) % high, 90, 60); } }, 33); out.addTrack(track); }
  if (c.audio) { const ctx = new AudioContext(); const to = ctx.createMediaStreamDestination(); const o = ctx.createOscillator(); o.frequency.value = 330; o.connect(to); o.start(); void ctx.resume(); out.addTrack(to.stream.getAudioTracks()[0]); }
  return out;
}

w.person = {
  async start(o: { inbox: string; everyone: string[]; media: 'audio' | 'video'; ice: RTCIceServer[]; call: string; relayed?: boolean; drawn?: boolean }) {
    joinedAt = performance.now();
    session = new GroupCallSession({
      groupId: 'bench', selfInbox: o.inbox,
      post: async (content) => { posts.push({ t: JSON.parse(content.slice(content.indexOf('{'))).t, length: content.length }); await w.postOut(o.inbox, content); },
      readMembers: async () => o.everyone, iceServers: async () => o.ice,
      getMedia: async (c) => (o.drawn ? drawn(c) : navigator.mediaDevices.getUserMedia(c)),
      getScreen: async () => o.drawn ? drawn({ video: true }, 1920, 1080) : (navigator.mediaDevices as any).getDisplayMedia({ video: true, audio: false }),
      makeConnection: (c: RTCConfiguration) => { const pc = new RTCPeerConnection(o.relayed ? { ...c, iceTransportPolicy: 'relay' } : c); pcs.push(pc); return pc; },
      onChange: show, adapt: true, cloud: w.cloudParts ? () => w.cloudParts(o.inbox) : undefined,
      recoverMic: (r: any) => recoverMicrophone({ media: navigator.mediaDevices, noiseSuppression: () => true, ...r }), watchMic: watchMuted,
    } as any, o.media, o.call);
    await session.start();
  },
  hear(from: string, content: string) { const s = parseGroupCallSignal(content, from); if (s) session?.hear(s); },
  mic: (on: boolean) => session.setMic(on), cam: (on: boolean) => session.setCam(on), screen: (on: boolean) => session.setScreen(on), leave: () => session.leave(), rejoin: () => session.rejoin(), look: (w: any, s?: any) => session.look(w, s), loud: (n: number) => session.loud?.(n), moved: () => session.moved(),
  /** Everybody in sight, each drawn so many lines high; and the screen of who shares, large. */
  see(lines: number, stage?: string) { const keys = view!.peers.map((p) => p.key); session.look(w.shareOut(keys.map((key: string) => ({ key, lines })), 12_000), stage ? { [stage]: 'big' } : {}); },
  mine: () => session.cloud && ({ level: session.cloud.level, wants: [...session.cloud.peers.values()].map((p: any) => `${p.want}/${p.shownAs}/${p.link}/${p.cam}/${p.held}`), layers: [...session.cloud.room.asked.layers].join('') }),
  /** What came from somebody by a connection of the two. */
  async oneByOne(inbox: string) { const n = view!.peers.findIndex((p) => p.inbox === inbox); return n < 0 ? null : w.person.from(n); },
  asked: () => w.cloudAsked, place: () => session.cloud?.place?.s ?? null,
  /** The longest that nothing was heard of somebody, from now until `ms` later. */
  quiet: (inbox: string, ms: number) => new Promise<number>((done) => { const end = Date.now() + ms; let most = 0; let last = Date.now(); const t = setInterval(() => { const p = [...(session.cloud?.peers?.values() ?? [])].find((x: any) => x.key.startsWith(inbox)) as any; if (p?.saidAt) last = p.saidAt; most = Math.max(most, Date.now() - last); if (Date.now() > end) { clearInterval(t); done(most); } }, 50); }),
  /** The network goes from under every connection: closed without a word to anybody. */
  cut: () => { for (const pc of pcs) if (pc.connectionState !== 'closed') pc.close(); },
  /** What each of the others has given me, played: sizes and frames of their camera and their screen, and their voice. */
  async got() {
    // Counted where they are opened: Firefox with no window counts none as played.
    const q = async (e?: HTMLVideoElement) => { const track = (e?.srcObject as MediaStream | null)?.getVideoTracks()[0]; if (!e || !track) return null; let n = 0; for (const pc of pcs) if (pc.connectionState !== 'closed') for (const r of pc.getReceivers()) if (r.track === track) (await r.getStats()).forEach((s: any) => { if (s.type === 'inbound-rtp') n = s.framesDecoded ?? 0; }); return { w: e.videoWidth, h: e.videoHeight, n }; };
    return Promise.all(view!.peers.map(async (p: any) => ({ key: p.key, inbox: p.inbox, link: p.link, mic: p.mic, cam: p.cam, screen: p.screen, held: p.held, level: session.levels?.[p.key], camera: await q(videos.get(p.key)), shared: await q(screens.get(p.key)), sound: !!p.sound })));
  },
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
  view: () => view && ({ phase: view.phase, end: view.end, cloud: (view as any).cloud, me: { ...view.me, stream: undefined }, peers: view.peers.map((p: any) => ({ ...p, stream: undefined, sound: !!p.sound, screenStream: !!p.screenStream, tracks: p.stream?.getTracks().map((t: MediaStreamTrack) => `${t.kind}:${t.readyState}`) })) }),
  /** Totals since the start, of every open connection. */
  async stats() {
    const o = { at: performance.now(), sent: 0, received: 0, links: [] as any[], layers: [] as any[], voices: [] as any[] };
    for (const pc of pcs) {
      if (pc.connectionState === 'closed') continue;
      const l: any = { state: pc.connectionState, room: 0, out: { frames: 0, w: 0, h: 0, bytes: 0, limit: '', codec: '' }, in: { frames: 0, w: 0, h: 0, voice: 0, heard: 0, invented: 0 }, route: '' };
      const all: any = await pc.getStats();
      all.forEach((r: any) => {
        if (r.type === 'transport') { o.sent += r.bytesSent ?? 0; o.received += r.bytesReceived ?? 0; const c = all.get(r.selectedCandidatePairId); if (c) { l.route = all.get(c.localCandidateId)?.candidateType; l.room = Math.round((c.availableOutgoingBitrate ?? 0) / 1000); } }
        if (r.type === 'outbound-rtp' && r.kind === 'video') { l.out.frames += r.framesEncoded ?? 0; l.out.w = r.frameWidth ?? l.out.w; l.out.h = r.frameHeight ?? l.out.h; l.out.bytes += r.bytesSent ?? 0; l.out.limit = r.qualityLimitationReason; l.out.codec = all.get(r.codecId)?.mimeType; }
        if (r.type === 'outbound-rtp') o.layers.push({ kind: r.kind, mid: r.mid, rid: r.rid, w: r.frameWidth, h: r.frameHeight, frames: r.framesEncoded ?? 0, bytes: r.bytesSent ?? 0, packets: r.packetsSent ?? 0, active: r.active, whole: r.keyFramesEncoded ?? 0, qp: r.qpSum, encoded: r.totalEncodedBytesTarget, head: r.headerBytesSent, rtx: r.rtxSsrc, retr: r.retransmittedPacketsSent, impl: r.scalabilityMode, again: r.retransmittedBytesSent ?? 0, asks: (r.pliCount ?? 0) + (r.firCount ?? 0), nacks: r.nackCount ?? 0, target: r.targetBitrate, limit: r.qualityLimitationReason, by: r.encoderImplementation });
        if (r.type === 'inbound-rtp' && r.kind === 'audio') o.voices.push({ mid: r.mid, packets: r.packetsReceived ?? 0, bytes: r.bytesReceived ?? 0, heard: r.totalSamplesReceived ?? 0, invented: r.concealedSamples ?? 0, silent: r.silentConcealedSamples ?? 0, delay: r.jitterBufferDelay ?? 0, count: r.jitterBufferEmittedCount ?? 0 });
        if (r.type === 'inbound-rtp' && r.kind === 'video') { l.in.frames += r.framesDecoded ?? 0; l.in.w = r.frameWidth ?? l.in.w; l.in.h = r.frameHeight ?? l.in.h; }
        if (r.type === 'inbound-rtp' && r.kind === 'audio') { l.in.voice += r.packetsReceived ?? 0; l.in.heard += r.totalSamplesReceived ?? 0; l.in.invented += r.concealedSamples ?? 0; }
      });
      if (![...all.values()].some((r: any) => r.type === 'transport' && r.bytesSent !== undefined)) all.forEach((r: any) => { if (r.type === 'candidate-pair') { o.sent += r.bytesSent ?? 0; o.received += r.bytesReceived ?? 0; } });
      o.links.push(l);
    }
    return o;
  },
};
