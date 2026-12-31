/**
 * A group call on this device (designs 163 and 172): the mesh of lib/calls/group-call.ts run with
 * RTCPeerConnection. One connection per other person, always through the relay
 * (iceTransportPolicy 'relay'); the offers and answers go as hidden posts in the group (one per
 * connection, with every relay candidate in it, so no trickle of candidates through the group).
 * Microphone and camera on or off travel inside each connection (a data channel), not through XMTP.
 *
 * What goes out is shared between everybody (lib/calls/group-send.ts), and each connection lowers it by itself
 * on a weak road (lib/calls/adapt.ts). A shared screen takes the place of the camera on the connections that
 * are there: nothing is negotiated again, and an app from before it shows it where the camera was.
 *
 * Since 28 Dec 2026, two people whose apps can meet at a server (lib/calls/sfu): each sends once, however many they are,
 * and in better quality. With anybody else in the same call it is as above, one connection with each. Where the server is
 * not configured, or this browser cannot close each frame by itself, the whole call is as above.
 *
 * Every browser API comes in through SessionDeps, so the tests run it with fakes.
 *
 * Between two connected one with one, nothing new reaches our server: it gives the relay credentials it already gives for
 * calls between two people (/api/calls/ice). The relay carries the sound and the picture encrypted (DTLS-SRTP)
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
import { createSendController, sendReading, type SendController, type SendLevel } from './adapt';
import type { recoverMicrophone, watchMuted } from './devices';
import { atFirst, ESTIMATE_COUNTS_FROM, isWant, pictureFor, quietOpus, tuneLink, voiceFor, type Want } from './group-send';
import { inTurn } from './in-turn';
import { arrivals, createSilenceMeter, stallLimit } from './network';
import { CloudSide, type CloudParts } from './sfu/cloud';
import { CLOUD_CAMERA } from './sfu/layers';

export type GroupCallLink = 'connecting' | 'connected' | 'lost';

export interface GroupCallPeerView {
  key: string;
  inbox: string;
  link: GroupCallLink;
  stream: MediaStream | null;
  /** Through the server they come apart: their voice, and their screen while the camera goes on in `stream`. */
  sound?: MediaStream | null;
  screenStream?: MediaStream | null;
  /** How loud they speak, 0 to 1, said by their own device. Only through the server. */
  level?: number;
  /** What their device said over the connection; unknown until it says it. */
  mic: boolean | null;
  cam: boolean | null;
  /** What they send is their screen, and since when (this device's clock). */
  screen: boolean;
  screenAt: number;
  /** Their camera is on and does not reach this device: a weak connection. */
  held: boolean;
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
  me: { inbox: string; key: string; stream: MediaStream | null; mic: boolean; cam: boolean; micDenied: boolean; camDenied: boolean; screen: boolean; /** The microphone stopped and is being opened again. */ micLost: boolean };
  peers: GroupCallPeerView[];
  /** This device sends through the server, and not to each one. */
  cloud: boolean;
  /** And that server is ours. */
  ours: boolean;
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
  /** The browser's own picker of a screen. Absent where a page cannot capture it. */
  getScreen?: () => Promise<MediaStream>;
  /** Opens again a microphone that stopped, for example a Bluetooth headset that went (lib/calls/devices.ts). */
  recoverMic?: (o: Pick<Parameters<typeof recoverMicrophone>[0], 'wanted' | 'got' | 'failed'>) => () => void;
  watchMic?: typeof watchMuted;
  /** Lower what is sent on a weak road (callAdaptOn). */
  adapt?: boolean;
  /** What a call through the server needs (lib/calls/sfu/media.ts). Null where this device cannot. */
  cloud?: () => Promise<CloudParts | null>;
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
/** How often each connection is asked how it goes. With many, half of them each time. */
const ROAD_EVERY_MS = 1_000;
const MANY_LINKS = 4;
/** After the first way through the relay, how long others are waited for. */
const MORE_WAYS_MS = 250;
/** How long a new connection sends fewer lines (atFirst, lib/calls/group-send.ts). */
const SETTLE_MS = 1_200;
/**
 * After joining again because nothing came from anybody: how long until it may do it once more. Each time costs everybody
 * in the call a connection, so on a road that comes and goes it is not done without end.
 */
const AGAIN_MS = [8_000, 16_000, 32_000];
const RETRY_MS = 3_000;
const MAX_RETRIES = 3;
/** The microphone is open and the server has not answered: it is not waited for longer, and the call goes one with one. */
const CLOUD_WAIT_MS = 5_000;
/** Joins and offers one person may make this device answer in a minute; the rest are not heard. */
const ANSWERS_PER_MINUTE = 12;

interface Link {
  pc: RTCPeerConnection;
  channel: RTCDataChannel | null;
  stream: MediaStream | null;
  link: GroupCallLink;
  mic: boolean | null;
  cam: boolean | null;
  screen: boolean;
  screenAt: number;
  held: boolean;
  retries: number;
  /** How they show us, as they said it, and how this road is. */
  want: Want;
  level: SendLevel;
  road: SendController;
  /** How long nothing at all has come by this road. */
  silence: ReturnType<typeof createSilenceMeter>;
  /** Connected long enough to know what the road carries. */
  settled: boolean;
  /** What was last asked of this connection, so that the same is not asked twice. */
  tuned: string;
}

/** The camera for a group: never larger than what goes out to one person. */
const GROUP_CAMERA: MediaTrackConstraints = { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 540 }, frameRate: { ideal: 24, max: 30 } };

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
  private screen: MediaStreamTrack | null = null;
  private askingScreen = false;
  private micLost = false;
  private stopMicSearch: (() => void) | null = null;
  private wants: Readonly<Record<string, Want>> = {};
  private screens: Readonly<Record<string, Want>> = {};
  private cloud: CloudSide | null = null;
  private turn = 0;
  private changedAt = 0;
  private again = { times: 0, notBefore: 0 };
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
    const cloud = this.openCloud();
    this.local = await this.openMedia(this.media === 'video');
    if (this.ended) { this.stopLocal(); return; }
    this.cloud = await cloud(CLOUD_WAIT_MS);
    if (this.ended) { this.cloud?.close(); this.stopLocal(); return; }
    this.roster = { ...this.roster, cloud: !!this.cloud };
    if (this.cloud) { this.cloud.look(this.wants, this.screens); this.cloud.sound(this.local?.getAudioTracks()[0] ?? null); this.sendPicture(); this.tickState(); }
    else for (const t of this.local?.getVideoTracks() ?? []) void t.applyConstraints?.(GROUP_CAMERA)?.catch(() => {});
    this.phase = 'in';
    this.joinedAt = this.now();
    this.timers.push(
      this.setTimer(() => void this.tickBeat(), GROUP_CALL_BEAT_MS),
      this.setTimer(() => void this.tickMembers(), MEMBERS_EVERY_MS),
      this.setTimer(() => this.tickState(), STATE_EVERY_MS),
    );
    this.timers.push(this.setTimer(() => void this.tickRoads(), ROAD_EVERY_MS));
    this.keepMic(this.local?.getAudioTracks()[0]);
    this.emit();
    await this.send(joinSignal(this.roster, this.cloud?.place));
  }

  /** Begins at once, beside the microphone, and gives how to wait for it. Null when the call goes one with one. */
  private openCloud(): (ms: number) => Promise<CloudSide | null> {
    if (!this.deps.cloud) return async () => null;
    let late = false;
    const side = (async () => {
      const parts = await this.deps.cloud!(); if (!parts) return null;
      return CloudSide.start({
        parts, call: this.roster.call, me: this.roster.self, iceServers: this.ice, makeConnection: this.deps.makeConnection, adapt: this.deps.adapt, now: this.now, later: this.later,
        send: (sig) => this.send(sig), onChange: () => { if (this.phase === 'in') this.emit(); },
        onHeard: (key) => { const p = this.roster.peers[key]; if (p && this.now() - p.seenAt > 5_000) this.roster = touch(this.roster, key, this.now()); },
        askAgain: () => void this.rejoin(), giveUp: () => void this.withoutCloud(),
      });
    })().then((c) => { if (c && (late || this.ended)) { c.close(); return null; } return c; }, () => null);
    return (ms) => Promise.race([side, new Promise<null>((r) => { this.later(() => { late = true; r(null); }, ms); })]);
  }

  /** The server is not there: out of the call and in again as somebody whose app cannot use it. The others do the same. */
  private async withoutCloud(): Promise<void> {
    if (this.phase !== 'in' || !this.cloud) return;
    const before = this.roster; this.cloud.close(); this.cloud = null;
    for (const key of [...this.links.keys()]) this.drop(key);
    this.roster = newRoster(before.call, this.deps.selfInbox, randomHex(12, this.deps.bytes));
    this.emit();
    await this.send(leaveSignal(before)); if (this.phase !== 'in') return;
    await this.send(joinSignal(this.roster));
  }

  /** A signal heard in this group (from the live stream). */
  hear(sig: GroupCallSignal): void {
    if (this.phase !== 'in') return;
    const { roster, effects } = hearSignal(this.roster, sig, this.now());
    // Each join or offer costs this device a connection and a post: one person cannot ask without end.
    const costs = sig.from !== this.roster.self.inbox && effects.some((e) => e.kind === 'send' || e.kind === 'offer' || e.kind === 'answer' || e.kind === 'meet');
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
    if (this.cloud && !(await this.cloud.awake())) return; // it goes on trying, and tells the others when it is back
    if (this.phase !== 'in') return;
    for (const key of Object.keys(this.roster.peers)) { this.drop(key); this.cloud?.run({ kind: 'drop', key }); }
    this.roster = { ...this.roster, peers: {} };
    await this.send(joinSignal(this.roster, this.cloud?.place));
    this.emit();
  }

  /** This device went from one network to another: a road that goes quiet now is believed lost sooner. */
  moved(): void { this.changedAt = this.now(); this.cloud?.moved(); }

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
      this.sendPicture();
    } else {
      let track: MediaStreamTrack | undefined;
      try {
        track = (await this.deps.getMedia({ video: this.cloud ? CLOUD_CAMERA : GROUP_CAMERA })).getVideoTracks()[0];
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
      this.sendPicture();
    }
    this.tickState();
    this.emit();
  }

  /**
   * Shares this device's screen, or stops. The picker opens at once, inside the tap: a browser refuses it later. While
   * it is shared it goes where the camera went; the camera stays open and comes back by itself afterwards. Gives what
   * the browser said when it could not, or null.
   */
  async setScreen(on: boolean): Promise<unknown> {
    if (!on) { this.stopScreen(); return null; }
    if (this.phase !== 'in' || this.screen || this.askingScreen || !this.deps.getScreen) return null;
    this.askingScreen = true;
    let track: MediaStreamTrack | undefined;
    try {
      const stream = await this.deps.getScreen();
      track = stream.getVideoTracks()[0];
      for (const t of stream.getTracks()) if (t !== track) t.stop(); // the sound of the computer is not sent
    } catch (e) {
      return e ?? new Error('No screen');
    } finally { this.askingScreen = false; }
    if (!track) return new Error('No screen');
    if (this.ended || track.readyState === 'ended') { track.stop(); return null; } // you left, or stopped it, with the picker open
    this.screen = track;
    try { track.contentHint = 'detail'; } catch { /* text is less sharp there */ }
    // «Stop sharing» of the browser or of the phone.
    track.addEventListener?.('ended', () => { if (this.screen === track) this.stopScreen(); });
    this.sendPicture();
    this.tickState();
    this.emit();
    return null;
  }

  private stopScreen() {
    const track = this.screen;
    if (!track) return;
    this.screen = null;
    track.stop();
    if (this.ended) return;
    this.sendPicture();
    this.tickState();
    this.emit();
  }

  /** How loud I speak, 0 to 1. Through the server each one says it, and nobody has to measure it for everybody. */
  loud(level: number): void { this.cloud?.say({ level: this.mic ? level : 0 }); }
  get levels(): Record<string, number> { return this.cloud?.levels ?? {}; }

  /** How this device shows each person now, and their screens. They send no more than that. */
  look(wants: Readonly<Record<string, Want>>, screens: Readonly<Record<string, Want>> = {}): void {
    const before = this.wants;
    this.wants = wants; this.screens = screens;
    this.cloud?.look(wants, screens);
    for (const [key, l] of this.links) if ((before[key] ?? 'big') !== (wants[key] ?? 'big')) this.sayState(key, l);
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
      me: { inbox: this.roster.self.inbox, key: this.roster.self.key, stream: this.local, mic: this.mic && !this.micDenied, cam: this.cam, micDenied: this.micDenied, camDenied: this.camDenied, screen: !!this.screen, micLost: this.micLost },
      peers: Object.values(this.roster.peers).map((p) => {
        const c = p.s ? this.cloud?.view(p.key) : null;
        if (p.s && this.cloud) return { key: p.key, inbox: p.inbox, link: c?.link ?? 'connecting', stream: c?.stream ?? null, sound: c?.sound ?? null, screenStream: c?.screenStream ?? null, level: c?.level ?? 0, mic: c?.mic ?? null, cam: c?.cam ?? null, screen: !!c?.screen, screenAt: c?.screenAt ?? 0, held: !!c?.held };
        const l = this.links.get(p.key);
        return { key: p.key, inbox: p.inbox, link: l?.link ?? 'connecting', stream: l?.stream ?? null, mic: l?.mic ?? null, cam: l?.cam ?? null, screen: !!l?.screen, screenAt: l?.screenAt ?? 0, held: !!l?.held };
      }),
      cloud: !!this.cloud,
      ours: !!this.cloud?.ours,
    };
  }

  // ── inside ────────────────────────────────────────────────────────────────────────────────

  private emit() { this.tuneAll(); this.deps.onChange(this.view()); }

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
        return await this.deps.getMedia({ audio, video: this.deps.cloud ? CLOUD_CAMERA : GROUP_CAMERA });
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
      else if (e.kind === 'drop') { this.drop(e.key); this.cloud?.run(e); }
      else if (e.kind === 'meet' || e.kind === 'met' || e.kind === 'keys' || e.kind === 'moved') this.cloud?.run(e);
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
    this.stopMicSearch?.();
    this.stopMicSearch = null;
    for (const key of [...this.links.keys()]) this.drop(key);
    this.cloud?.close();
    if (!keepTracks) this.stopLocal();
    this.emit();
  }

  private stopLocal() {
    for (const t of this.local?.getTracks() ?? []) t.stop();
    this.stopScreen();
  }

  // ── the microphone ────────────────────────────────────────────────────────────────────────

  /** A microphone that goes in the middle of a call (a headset that runs out, another app) is opened again. */
  private keepMic(track: MediaStreamTrack | undefined) {
    if (!track?.addEventListener || !this.deps.recoverMic) return;
    const mine = () => !this.ended && this.local?.getAudioTracks()[0] === track;
    track.addEventListener('ended', () => { if (mine()) this.reopenMic(track, mine); });
    this.deps.watchMic?.(track, { changed: () => {}, stuck: () => { if (mine()) this.reopenMic(track, () => mine() && track.muted); } });
  }

  private reopenMic(old: MediaStreamTrack, wanted: () => boolean) {
    this.stopMicSearch?.();
    this.stopMicSearch = this.deps.recoverMic!({
      wanted,
      failed: () => { this.micLost = true; this.tickState(); this.emit(); },
      got: (track) => {
        if (this.ended || !this.local) { track.stop(); return; }
        old.stop();
        this.local.removeTrack(old);
        this.local.addTrack(track);
        track.enabled = this.mic;
        this.micLost = false;
        for (const l of this.links.values()) void this.put(l.pc, 'audio', track).then(() => this.tune(l, true));
        this.cloud?.sound(track);
        this.keepMic(track);
        this.tickState();
        this.emit();
      },
    });
  }

  // ── what goes out ─────────────────────────────────────────────────────────────────────────

  /** The screen while it is shared; if not, the camera. */
  private picture(): MediaStreamTrack | null {
    return this.screen ?? this.local?.getVideoTracks()[0] ?? null;
  }

  private put(pc: RTCPeerConnection, kind: 'audio' | 'video', track: MediaStreamTrack | null): Promise<void> {
    return inTurn(pc, async () => { try { await this.senderOf(pc, kind)?.replaceTrack(track); } catch { /* closing */ } });
  }

  private sendPicture() {
    const track = this.picture();
    for (const l of this.links.values()) { void this.put(l.pc, 'video', track); void this.tune(l, true); }
    void this.cloud?.picture({ camera: this.local?.getVideoTracks()[0] ?? null, screen: this.screen });
  }

  /** How many I send to one by one. */
  private get others(): number { const all = Object.values(this.roster.peers); return Math.max(1, this.cloud ? all.filter((p) => !p.s).length : all.length); }

  /** Shares out what goes to each person. Asked again when somebody comes or goes, looks away, or their road changes. */
  private tune(l: Link, again = false): Promise<void> {
    const others = this.others;
    const screen = !!this.screen;
    const whole = pictureFor({ others, want: l.want, level: l.level, screen });
    const o = { picture: l.settled ? whole : atFirst(whole), voice: voiceFor(others, l.level), screen };
    const asked = JSON.stringify(o);
    if (!again && asked === l.tuned) return Promise.resolve();
    l.tuned = asked;
    return tuneLink(l.pc, o);
  }

  private tuneAll() { for (const l of this.links.values()) void this.tune(l); }

  /**
   * Nothing comes from anybody: it is this device that lost its road, as from Wi-Fi to mobile data. The browser says it some
   * 5 s later and gives the connection up at 15; measured, a person was not heard for 20 s. Here everybody is asked again at
   * 3 s, or at 1.2 s after a change of network. When only one is quiet the road lost is theirs, and it is they who ask.
   */
  private lostRoad(quiet: number, read: number, now: number) {
    if (this.cloud || now < this.again.notBefore) return; // the server says better whether it is my road (lib/calls/sfu/cloud.ts)
    const alone = !Object.keys(this.roster.peers).length;
    if (read ? quiet < read : !(alone && this.again.times)) return;
    if (this.again.times >= AGAIN_MS.length) return;
    this.again = { times: this.again.times + 1, notBefore: now + AGAIN_MS[this.again.times] };
    void this.rejoin();
  }

  /** How each road is, by what the browser reads of it. */
  private async tickRoads() {
    if (this.phase !== 'in') return;
    void this.cloud?.tick();
    this.turn += 1;
    const now = this.now(); let quiet = 0; let read = 0; let changed = false;
    const links = [...this.links].filter(([, l], i) => l.pc.connectionState !== 'new' && l.pc.connectionState !== 'connecting' && (this.links.size <= MANY_LINKS || i % 2 === this.turn % 2));
    await Promise.all(links.map(async ([key, l]) => {
      let stats: RTCStatsReport;
      try { stats = await l.pc.getStats(); } catch { return; }
      if (this.links.get(key) !== l) return;
      read += 1;
      if (l.silence.read(now, arrivals(stats)) >= stallLimit(now, this.changedAt)) {
        quiet += 1;
        if (l.link !== 'lost') { l.link = 'lost'; changed = true; }
        return;
      }
      if (l.link === 'lost' && l.pc.connectionState === 'connected') { l.link = 'connected'; changed = true; }
      if (!this.deps.adapt) return;
      const sending = !!this.picture() && l.want !== 'none';
      const plan = pictureFor({ others: this.others, want: l.want, level: 'full', screen: !!this.screen });
      const r = sendReading(stats);
      if (!plan || plan.bitrate < ESTIMATE_COUNTS_FROM) r.estimateKbps = null;
      const level = l.road.read(this.now(), r, sending);
      if (level === l.level) return;
      l.level = level;
      void this.tune(l);
      this.sayState(key, l);
    }));
    if (this.phase !== 'in') return;
    if (read && quiet < read && now >= this.again.notBefore) this.again = { times: 0, notBefore: 0 };
    if (changed) this.emit();
    this.lostRoad(quiet, read, now);
  }

  private senderOf(pc: RTCPeerConnection, kind: 'audio' | 'video'): RTCRtpSender | undefined {
    return pc.getTransceivers().find((t) => t.receiver?.track?.kind === kind)?.sender;
  }

  private connection(key: string): Link {
    this.drop(key);
    const pc = this.deps.makeConnection({ iceServers: this.ice, iceTransportPolicy: 'relay' });
    const link: Link = { pc, channel: null, stream: null, link: 'connecting', mic: null, cam: null, screen: false, screenAt: 0, held: false, retries: 0, want: 'big', level: 'full', road: createSendController(this.now()), silence: createSilenceMeter(), settled: false, tuned: '' };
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
        link.level = link.road.moved(this.now());
        void this.tune(link, true);
        this.later(() => { if (!link.settled && this.links.get(key) === link) { link.settled = true; void this.tune(link); } }, SETTLE_MS);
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
    channel.onopen = () => this.sayState(key, link);
    channel.onmessage = (ev) => {
      if (this.links.get(key) !== link) return;
      try {
        const o = JSON.parse(String(ev.data));
        if (o && typeof o === 'object') {
          if (typeof o.mic === 'boolean') link.mic = o.mic;
          if (typeof o.cam === 'boolean') link.cam = o.cam;
          const screen = o.screen === true;
          if (screen && !link.screen) link.screenAt = this.now();
          link.screen = screen;
          link.held = o.held === true;
          if (isWant(o.want)) { link.want = o.want; void this.tune(link); }
        }
      } catch { /* not ours */ }
      this.roster = touch(this.roster, key, this.now());
      this.emit();
    };
  }

  /**
   * What this device sends and what it wants, to one person. An app from before screens in group calls reads only `mic`
   * and `cam`: `cam` is true while a screen goes, so it shows it where the camera was.
   */
  private sayState(key: string, l: Link) {
    if (!l.channel || l.channel.readyState !== 'open') return;
    const held = l.level === 'voice' && !!this.picture();
    const say = { mic: this.mic && !this.micDenied && !this.micLost, cam: !held && (this.cam || !!this.screen), screen: !held && !!this.screen, held, want: this.wants[key] === 'mid' ? 'big' : this.wants[key] ?? 'big' };
    try { l.channel.send(JSON.stringify(say)); } catch { /* closing */ }
  }

  private addLocal(pc: RTCPeerConnection, answering: boolean) {
    const audio = this.local?.getAudioTracks()[0] ?? null;
    const video = this.picture();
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

  /**
   * Waits for the way through the relay, so that one post carries the whole offer: the first candidate of the relay and
   * MORE_WAYS_MS for others. Not for all of them: one address of the relay that does not answer (a hotel or an office that
   * lets only some through) held each side 4 s, and joining took 8.5 s instead of 0.7.
   */
  private gathered(pc: RTCPeerConnection): Promise<void> {
    if (pc.iceGatheringState === 'complete') return Promise.resolve();
    return new Promise((resolve) => {
      let one = false;
      const done = () => { pc.removeEventListener?.('icegatheringstatechange', check); pc.removeEventListener?.('icecandidate', found); resolve(); };
      const check = () => { if (pc.iceGatheringState === 'complete') done(); };
      const found = (ev: RTCPeerConnectionIceEvent) => { if (!one && / typ relay(\s|$)/i.test(ev.candidate?.candidate ?? '')) { one = true; this.later(done, MORE_WAYS_MS); } };
      pc.addEventListener?.('icegatheringstatechange', check);
      pc.addEventListener?.('icecandidate', found);
      this.later(done, this.deps.gatherMs ?? 4_000);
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
      void this.tune(link, true);
      await this.gathered(pc);
      if (this.links.get(to) !== link) return;
      const sdp = pc.localDescription?.sdp;
      if (!sdp) return;
      const ok = await this.send({ t: 'offer', call: this.roster.call, from: this.roster.self.inbox, dev: this.roster.self.dev, to, sdp: relayOnlySdp(quietOpus(sdp)) });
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
      void this.tune(link, true);
      await this.gathered(pc);
      if (this.links.get(from) !== link) return;
      const mine = pc.localDescription?.sdp;
      if (!mine) return;
      await this.send({ t: 'answer', call: this.roster.call, from: this.roster.self.inbox, dev: this.roster.self.dev, to: from, sdp: relayOnlySdp(quietOpus(mine)) });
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
    if (this.phase === 'in' && isAnnouncer(this.roster)) await this.send(beatSignal(this.roster, this.cloud?.place));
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
    for (const [key, l] of this.links) this.sayState(key, l);
    this.cloud?.say({ mic: this.mic && !this.micDenied && !this.micLost, cam: this.cam, screen: !!this.screen });
  }
}

/** For the tests and the screens: the inbox in a peer key. */
export { inboxOfKey };
