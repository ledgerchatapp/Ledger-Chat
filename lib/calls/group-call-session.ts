/**
 * A group call on this device (designs 163 and 172): the mesh of lib/calls/group-call.ts run with
 * RTCPeerConnection. One connection per other person, always through the relay
 * (iceTransportPolicy 'relay'); the offers and answers go as hidden posts in the group (one per
 * connection, with every relay candidate in it, so no trickle of candidates through the group).
 * Microphone and camera on or off travel inside each connection (a data channel), not through XMTP.
 *
 * Every browser API comes in through SessionDeps, so the tests run it with fakes.
 *
 * Nothing new reaches our server: it gives the relay credentials it already gives for calls between
 * two people (/api/calls/ice). The relay carries the sound and the picture encrypted (DTLS-SRTP)
 * between each pair; it sees which addresses talk to it and how much, as in any relayed call.
 */
import {
  applyMembers,
  beatSignal,
  encodeGroupCallSignal,
  expireSilent,
  fitsInPost,
  GROUP_CALL_BEAT_MS,
  hearSignal,
  inboxOfKey,
  isAnnouncer,
  joinSignal,
  leaveSignal,
  newRoster,
  offersTo,
  randomHex,
  relayOnlySdp,
  touch,
  type GroupCallEffect,
  type GroupCallMedia,
  type GroupCallRoster,
  type GroupCallSignal,
} from './group-call';

export type GroupCallLink = 'connecting' | 'connected' | 'lost';

export interface GroupCallPeerView {
  key: string;
  inbox: string;
  link: GroupCallLink;
  stream: MediaStream | null;
  /** What their device said over the connection; unknown until it says it. */
  mic: boolean | null;
  cam: boolean | null;
}

export type GroupCallEnd = 'left' | 'other-device' | 'removed' | 'no-relay';

export interface GroupCallView {
  phase: 'starting' | 'in' | 'ended';
  end?: GroupCallEnd;
  groupId: string;
  call: string;
  media: GroupCallMedia;
  /** When this device joined (its clock), for the call's time. */
  joinedAt: number;
  me: { inbox: string; key: string; stream: MediaStream | null; mic: boolean; cam: boolean; micDenied: boolean; camDenied: boolean };
  peers: GroupCallPeerView[];
}

export interface SessionDeps {
  groupId: string;
  selfInbox: string;
  /** Posts a hidden signal in the group (lib/xmtp/groups.ts, sendGroupMessage). */
  post: (content: string) => Promise<unknown>;
  /** The group's member inboxes from this device's copy, or null when it cannot tell. */
  readMembers: () => Promise<string[] | null>;
  /** The relay servers (lib/calls/media.ts, iceConfigFor). */
  iceServers: () => Promise<RTCIceServer[]>;
  getMedia: (c: MediaStreamConstraints) => Promise<MediaStream>;
  makeConnection: (config: RTCConfiguration) => RTCPeerConnection;
  onChange: (view: GroupCallView) => void;
  now?: () => number;
  bytes?: (n: number) => Uint8Array;
  /** Repeating timers (setInterval) and one-off ones (setTimeout). */
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (t: unknown) => void;
  later?: (fn: () => void, ms: number) => unknown;
  /** How long to wait for the relay candidates before sending an offer or answer. */
  gatherMs?: number;
}

/** Whether a list of ICE servers holds a relay: without one a group call does not start. */
export const hasRelay = (servers: readonly RTCIceServer[]) =>
  servers.some((s) => (Array.isArray(s.urls) ? s.urls : [s.urls]).some((u) => /^turns?:/i.test(String(u))));

const MEMBERS_EVERY_MS = 30_000;
const STATE_EVERY_MS = 15_000;
const RETRY_MS = 3_000;
const MAX_RETRIES = 3;
/** Joins and offers one person may make this device answer in a minute; the rest are not heard. */
const ANSWERS_PER_MINUTE = 12;

interface Link {
  pc: RTCPeerConnection;
  channel: RTCDataChannel | null;
  stream: MediaStream | null;
  link: GroupCallLink;
  mic: boolean | null;
  cam: boolean | null;
  retries: number;
}

export class GroupCallSession {
  private roster: GroupCallRoster;
  private links = new Map<string, Link>();
  private answered = new Map<string, number[]>();
  private local: MediaStream | null = null;
  private ice: RTCIceServer[] = [];
  private timers: unknown[] = [];
  private phase: GroupCallView['phase'] = 'starting';
  private end?: GroupCallEnd;
  private mic = true;
  private cam = false;
  private micDenied = false;
  private camDenied = false;
  private joinedAt: number;
  private readonly now: () => number;
  private readonly setTimer: (fn: () => void, ms: number) => unknown;
  private readonly clearTimer: (t: unknown) => void;
  private readonly later: (fn: () => void, ms: number) => unknown;

  constructor(private readonly deps: SessionDeps, readonly media: GroupCallMedia, call?: string) {
    this.now = deps.now ?? Date.now;
    this.setTimer = deps.setTimer ?? ((fn, ms) => setInterval(fn, ms));
    this.clearTimer = deps.clearTimer ?? ((t) => clearInterval(t as ReturnType<typeof setInterval>));
    this.later = deps.later ?? ((fn, ms) => setTimeout(fn, ms));
    const id = call ?? randomHex(16, deps.bytes);
    this.roster = newRoster(id, deps.selfInbox, randomHex(12, deps.bytes));
    this.joinedAt = this.now();
    this.cam = media === 'video';
  }

  get call() { return this.roster.call; }
  get key() { return this.roster.self.key; }
  get ended() { return this.phase === 'ended'; }

  /** Asks for the relay and the microphone (and the camera), then says «I am in» to the group. */
  async start(): Promise<void> {
    try {
      this.ice = await this.deps.iceServers();
    } catch {
      this.ice = [];
    }
    if (this.ended) return; // left before the relay answered: the microphone is never asked for
    if (!hasRelay(this.ice)) return this.finish('no-relay', false);
    this.local = await this.openMedia(this.media === 'video');
    if (this.ended) { this.stopLocal(); return; }
    this.phase = 'in';
    this.joinedAt = this.now();
    this.timers.push(
      this.setTimer(() => void this.tickBeat(), GROUP_CALL_BEAT_MS),
      this.setTimer(() => void this.tickMembers(), MEMBERS_EVERY_MS),
      this.setTimer(() => this.tickState(), STATE_EVERY_MS),
    );
    this.emit();
    await this.send(joinSignal(this.roster));
  }

  /** A signal heard in this group (from the live stream). */
  hear(sig: GroupCallSignal): void {
    if (this.phase !== 'in') return;
    const { roster, effects } = hearSignal(this.roster, sig, this.now());
    // Each join or offer costs this device a connection and a post: one person cannot ask without end.
    const costs = sig.from !== this.roster.self.inbox && effects.some((e) => e.kind === 'send' || e.kind === 'offer' || e.kind === 'answer');
    if (costs && this.askedTooMuch(sig.from)) return;
    this.roster = roster;
    this.run(effects);
    this.emit();
  }

  private askedTooMuch(inbox: string): boolean {
    const now = this.now();
    const recent = (this.answered.get(inbox) ?? []).filter((at) => now - at < 60_000);
    if (recent.length >= ANSWERS_PER_MINUTE) { this.answered.set(inbox, recent); return true; }
    this.answered.set(inbox, [...recent, now]);
    return false;
  }

  /** This device's network came back: every connection starts again, as a fresh joining. */
  async rejoin(): Promise<void> {
    if (this.phase !== 'in') return;
    for (const key of [...this.links.keys()]) this.drop(key);
    this.roster = { ...this.roster, peers: {} };
    await this.send(joinSignal(this.roster));
    this.emit();
  }

  setMic(on: boolean): void {
    this.mic = on;
    for (const t of this.local?.getAudioTracks() ?? []) t.enabled = on;
    this.tickState();
    this.emit();
  }

  /** Turning the camera off stops it (its light goes off); turning it on asks for it again. */
  async setCam(on: boolean): Promise<void> {
    if (!on) {
      for (const t of this.local?.getVideoTracks() ?? []) { t.stop(); this.local?.removeTrack(t); }
      this.cam = false;
      for (const l of this.links.values()) void this.senderOf(l.pc, 'video')?.replaceTrack(null).catch(() => {});
    } else {
      let track: MediaStreamTrack | undefined;
      try {
        track = (await this.deps.getMedia({ video: true })).getVideoTracks()[0];
      } catch {
        track = undefined;
      }
      // The browser can take its time to ask: if you left meanwhile, or the camera is already on, this one goes off.
      if (track && (this.ended || this.cam)) { track.stop(); return; }
      if (this.ended) return;
      if (!track) { this.camDenied = true; this.emit(); return; }
      if (!this.local) this.local = new MediaStream();
      this.local.addTrack(track);
      this.cam = true;
      this.camDenied = false;
      for (const l of this.links.values()) void this.senderOf(l.pc, 'video')?.replaceTrack(track).catch(() => {});
    }
    this.tickState();
    this.emit();
  }

  /** Leaving does not end the call for the others: it ends when the last person goes. */
  async leave(): Promise<void> {
    if (this.phase === 'ended') return;
    const wasIn = this.phase === 'in';
    this.finish('left', false);
    if (wasIn) await this.send(leaveSignal(this.roster));
  }

  view(): GroupCallView {
    return {
      phase: this.phase,
      end: this.end,
      groupId: this.deps.groupId,
      call: this.roster.call,
      media: this.media,
      joinedAt: this.joinedAt,
      me: { inbox: this.roster.self.inbox, key: this.roster.self.key, stream: this.local, mic: this.mic && !this.micDenied, cam: this.cam, micDenied: this.micDenied, camDenied: this.camDenied },
      peers: Object.values(this.roster.peers).map((p) => {
        const l = this.links.get(p.key);
        return { key: p.key, inbox: p.inbox, link: l?.link ?? 'connecting', stream: l?.stream ?? null, mic: l?.mic ?? null, cam: l?.cam ?? null };
      }),
    };
  }

  // ── inside ────────────────────────────────────────────────────────────────────────────────

  private emit() { this.deps.onChange(this.view()); }

  private async send(sig: GroupCallSignal): Promise<boolean> {
    if (!fitsInPost(sig)) return false;
    try {
      await this.deps.post(encodeGroupCallSignal(sig));
      return true;
    } catch {
      return false;
    }
  }

  /** Camera, else the microphone alone, else nothing: someone without the microphone still hears. */
  private async openMedia(video: boolean): Promise<MediaStream | null> {
    const audio = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
    if (video) {
      try {
        return await this.deps.getMedia({ audio, video: true });
      } catch {
        this.camDenied = true;
        this.cam = false;
      }
    }
    try {
      return await this.deps.getMedia({ audio });
    } catch {
      this.micDenied = true;
      this.mic = false;
      return null;
    }
  }

  private run(effects: GroupCallEffect[]) {
    for (const e of effects) {
      if (e.kind === 'send') void this.send(e.signal);
      else if (e.kind === 'drop') this.drop(e.key);
      else if (e.kind === 'offer') void this.offer(e.to);
      else if (e.kind === 'answer') void this.answer(e.from, e.sdp);
      else if (e.kind === 'accept') void this.accept(e.from, e.sdp);
      else if (e.kind === 'end') this.finish(e.reason, false);
    }
  }

  private finish(end: GroupCallEnd, keepTracks: boolean) {
    if (this.phase === 'ended') return;
    this.phase = 'ended';
    this.end = end;
    for (const t of this.timers) this.clearTimer(t);
    this.timers = [];
    for (const key of [...this.links.keys()]) this.drop(key);
    if (!keepTracks) this.stopLocal();
    this.emit();
  }

  private stopLocal() {
    for (const t of this.local?.getTracks() ?? []) t.stop();
  }

  private senderOf(pc: RTCPeerConnection, kind: 'audio' | 'video'): RTCRtpSender | undefined {
    return pc.getTransceivers().find((t) => t.receiver?.track?.kind === kind)?.sender;
  }

  private connection(key: string): Link {
    this.drop(key);
    const pc = this.deps.makeConnection({ iceServers: this.ice, iceTransportPolicy: 'relay' });
    const link: Link = { pc, channel: null, stream: null, link: 'connecting', mic: null, cam: null, retries: 0 };
    this.links.set(key, link);
    pc.ontrack = (ev) => {
      if (this.links.get(key) !== link) return;
      link.stream = ev.streams?.[0] ?? link.stream ?? new MediaStream([ev.track]);
      if (!ev.streams?.[0] && link.stream && !link.stream.getTracks().includes(ev.track)) link.stream.addTrack(ev.track);
      this.emit();
    };
    pc.ondatachannel = (ev) => { if (this.links.get(key) === link) this.wire(key, link, ev.channel); };
    pc.onconnectionstatechange = () => {
      if (this.links.get(key) !== link) return;
      const s = pc.connectionState;
      if (s === 'connected') {
        link.link = 'connected';
        link.retries = 0;
        this.roster = touch(this.roster, key, this.now());
      } else if (s === 'failed' || s === 'disconnected') {
        link.link = 'lost';
        if (s === 'failed' && offersTo(this.roster.self.key, key) && link.retries < MAX_RETRIES && this.roster.peers[key]) {
          const retries = link.retries + 1;
          this.later(() => {
            if (this.phase === 'in' && this.links.get(key) === link) void this.offer(key, retries);
          }, RETRY_MS);
        }
      }
      this.emit();
    };
    return link;
  }

  private wire(key: string, link: Link, channel: RTCDataChannel) {
    link.channel = channel;
    channel.onopen = () => this.sayState(channel);
    channel.onmessage = (ev) => {
      if (this.links.get(key) !== link) return;
      try {
        const o = JSON.parse(String(ev.data));
        if (o && typeof o === 'object') {
          if (typeof o.mic === 'boolean') link.mic = o.mic;
          if (typeof o.cam === 'boolean') link.cam = o.cam;
        }
      } catch { /* not ours */ }
      this.roster = touch(this.roster, key, this.now());
      this.emit();
    };
  }

  private sayState(channel: RTCDataChannel | null) {
    if (!channel || channel.readyState !== 'open') return;
    try { channel.send(JSON.stringify({ mic: this.mic && !this.micDenied, cam: this.cam })); } catch { /* closing */ }
  }

  private addLocal(pc: RTCPeerConnection, answering: boolean) {
    const audio = this.local?.getAudioTracks()[0] ?? null;
    const video = this.local?.getVideoTracks()[0] ?? null;
    if (!answering) {
      // Both kinds always, so the camera can be turned on later without a new offer.
      pc.addTransceiver(audio ?? 'audio', { direction: 'sendrecv', streams: this.local ? [this.local] : [] });
      pc.addTransceiver(video ?? 'video', { direction: 'sendrecv', streams: this.local ? [this.local] : [] });
      return;
    }
    for (const t of pc.getTransceivers()) {
      const kind = t.receiver?.track?.kind;
      t.direction = 'sendrecv';
      if (kind === 'audio' && audio) void t.sender.replaceTrack(audio).catch(() => {});
      if (kind === 'video' && video) void t.sender.replaceTrack(video).catch(() => {});
      if (this.local && typeof (t.sender as unknown as { setStreams?: (s: MediaStream) => void }).setStreams === 'function') {
        (t.sender as unknown as { setStreams: (s: MediaStream) => void }).setStreams(this.local);
      }
    }
  }

  /** Waits for every relay candidate (or gatherMs), so one post carries the whole offer. */
  private gathered(pc: RTCPeerConnection): Promise<void> {
    if (pc.iceGatheringState === 'complete') return Promise.resolve();
    return new Promise((resolve) => {
      const ms = this.deps.gatherMs ?? 4_000;
      const done = () => { pc.removeEventListener?.('icegatheringstatechange', check); resolve(); };
      const check = () => { if (pc.iceGatheringState === 'complete') done(); };
      pc.addEventListener?.('icegatheringstatechange', check);
      this.later(done, ms);
    });
  }

  private async offer(to: string, retries = 0): Promise<void> {
    if (this.phase !== 'in' || !this.roster.peers[to]) return;
    await this.freshIce();
    if (this.phase !== 'in' || !this.roster.peers[to]) return;
    const link = this.connection(to);
    link.retries = retries;
    const { pc } = link;
    try {
      this.wire(to, link, pc.createDataChannel('state'));
      this.addLocal(pc, false);
      await pc.setLocalDescription(await pc.createOffer());
      await this.gathered(pc);
      if (this.links.get(to) !== link) return;
      const sdp = pc.localDescription?.sdp;
      if (!sdp) return;
      const ok = await this.send({ t: 'offer', call: this.roster.call, from: this.roster.self.inbox, dev: this.roster.self.dev, to, sdp: relayOnlySdp(sdp) });
      if (!ok) { link.link = 'lost'; this.emit(); }
    } catch {
      link.link = 'lost';
      this.emit();
    }
  }

  private async answer(from: string, sdp: string): Promise<void> {
    if (this.phase !== 'in') return;
    await this.freshIce();
    if (this.phase !== 'in') return;
    const link = this.connection(from);
    const { pc } = link;
    try {
      await pc.setRemoteDescription({ type: 'offer', sdp });
      this.addLocal(pc, true);
      await pc.setLocalDescription(await pc.createAnswer());
      await this.gathered(pc);
      if (this.links.get(from) !== link) return;
      const mine = pc.localDescription?.sdp;
      if (!mine) return;
      await this.send({ t: 'answer', call: this.roster.call, from: this.roster.self.inbox, dev: this.roster.self.dev, to: from, sdp: relayOnlySdp(mine) });
    } catch {
      link.link = 'lost';
      this.emit();
    }
  }

  private async accept(from: string, sdp: string): Promise<void> {
    const link = this.links.get(from);
    if (!link || link.pc.signalingState !== 'have-local-offer') return;
    try {
      await link.pc.setRemoteDescription({ type: 'answer', sdp });
    } catch {
      link.link = 'lost';
      this.emit();
    }
  }

  /** Relay credentials are short-lived: each new connection asks for them (iceConfigFor keeps them while good). */
  private async freshIce() {
    try {
      const next = await this.deps.iceServers();
      if (hasRelay(next)) this.ice = next;
    } catch { /* keep the ones at hand */ }
  }

  private drop(key: string) {
    const l = this.links.get(key);
    if (!l) return;
    this.links.delete(key);
    try { l.channel?.close(); } catch { /* closed */ }
    try { l.pc.close(); } catch { /* closed */ }
  }

  private async tickBeat() {
    if (this.phase === 'in' && isAnnouncer(this.roster)) await this.send(beatSignal(this.roster));
  }

  private async tickMembers() {
    if (this.phase !== 'in') return;
    const members = await this.deps.readMembers().catch(() => null);
    if (this.phase !== 'in') return;
    const m = applyMembers(this.roster, members);
    this.roster = m.roster;
    const silent = expireSilent(this.roster, this.now());
    this.roster = silent.roster;
    this.run([...m.effects, ...silent.effects]);
    this.emit();
  }

  private tickState() {
    for (const l of this.links.values()) this.sayState(l.channel);
  }
}

/** For the tests and the screens: the inbox in a peer key. */
export { inboxOfKey };
