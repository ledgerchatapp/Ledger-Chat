/**
 * lib/calls/sfu/cloud.ts: this device in a group call through the server (28 Dec 2026). It joins the pieces of this folder:
 * the two connections (room.ts), the secrets (keys.ts), the worker that closes and opens (frames.ts) and what people say to
 * each other inside their voice (said.ts). lib/calls/group-call-session.ts holds one, beside its connections with whoever has
 * an app that cannot do this.
 *
 * It mends itself: a road that goes quiet is opened again and said to the others in one post (`move`), a secret that did not
 * arrive is asked for again. When the server is not there at all, it says so (`giveUp`) and the call goes on person to person.
 */
import { createSendController, sendReading, type SendLevel } from '@/lib/calls/adapt';
import { KEYS_AT_ONCE, type CloudPlace, type GroupCallEffect, type GroupCallSignal } from '@/lib/calls/group-call';
import { ESTIMATE_COUNTS_FROM, type Want } from '@/lib/calls/group-send';
import { inTurn } from '@/lib/calls/in-turn';
import { arrivals, createSilenceMeter, stallLimit } from '@/lib/calls/network';
import { SfuError, type SfuApi } from './api';
import type { SfuFrames } from './frames';
import { GroupKeys } from './keys';
import { cameraRid, createNarrowMeter, layersOn, pictureLoss, screenRid } from './layers';
import { SfuRoom, type Wish } from './room';
import { flagsOf, readFlags, tagOf, wantFor, wantsOf, WANTS_AT_ONCE, type Said } from './said';

/** What the browser puts in: made only when this device can close each frame itself. */
export interface CloudParts { api: SfuApi; frames: SfuFrames; blank: () => MediaStreamTrack; silence: () => MediaStreamTrack }
export interface CloudDeps {
  parts: CloudParts;
  call: string; me: { inbox: string; dev: string; key: string };
  iceServers: RTCIceServer[];
  makeConnection: (config: RTCConfiguration) => RTCPeerConnection;
  send: (sig: GroupCallSignal) => Promise<boolean>;
  onChange: () => void;
  /** Something of this person arrived. */
  onHeard: (key: string) => void;
  /** What I say does not reach somebody, or what they say does not open: everybody has to be asked again. */
  askAgain: () => void;
  /** The server is not there. */
  giveUp: () => void;
  adapt?: boolean;
  now?: () => number;
  later?: (f: () => void, ms: number) => unknown;
}
export interface CloudPeerView {
  link: 'connecting' | 'connected' | 'lost';
  /** Their voice, apart from the picture: a picture that comes and goes must not cut it. */
  sound: MediaStream | null; stream: MediaStream | null; screenStream: MediaStream | null;
  mic: boolean | null; cam: boolean | null; screen: boolean; screenAt: number; held: boolean; level: number;
}
interface Peer extends CloudPeerView { key: string; dev: string; s: string; pub?: string; opened: boolean; saidAt: number; metAt: number; asks: number; want: Want; hiddenAt: number; shownAs: Want; /** They said that they do not hear me. */ deafAt: number; narrow: boolean; againAt: number }

/** Several welcomes arrive together: one post answers all. */
const KEYS_AFTER_MS = 150;
/** Several people go together: one new secret. */
const RENEW_AFTER_MS = 1_000;
/** For the post with the new secret to reach everybody before it is used. */
const USE_AFTER_MS = 2_500;
/** Somebody in silence says something every 0.4 s. */
const QUIET_MS = 3_500;
/** A picture that goes out of sight is kept this long: people scroll back. */
const HIDE_AFTER_MS = 4_000;
const AGAIN_AFTER_MS = 6_000;
/** They ask for my tracks again first; if that did not help, it is me. */
const DEAF_MS = 3_000;
const WELCOME_AGAIN_MS = [4_000, 8_000, 16_000];
const MEND_MS = [0, 1_000, 2_000, 4_000, 8_000];
/** Mended again so soon, it waits longer before the next one. */
const MEND_HOLDS_MS = 20_000;
/** So long without the server, with network, and the call goes on without it. */
const GIVE_UP_MS = 10_000;
const OVERLAP_MS = 1_500;
/** A track that sent nothing for this long may have been forgotten by the server (it says 30 s). */
const FORGOTTEN_MS = 25_000;

const over = (pc: RTCPeerConnection | null) => pc?.connectionState === 'closed' || pc?.connectionState === 'failed';

export class CloudSide {
  private peers = new Map<string, Peer>();
  private room: SfuRoom; private closed = false;
  private waiting = new Set<string>(); private posting = false;
  private someoneLeft = false; private renewing = false;
  private mending: Promise<boolean> | null = null; private brokenAt = 0; private mendedAt = 0; private inARow = 0;
  private said: Said = { mic: false, cam: false, screen: false, held: false, narrow: false, level: 0 }; private saidWants = ''; private wantTurn = 0;
  private wants: Readonly<Record<string, Want>> = {}; private screens: Readonly<Record<string, Want>> = {};
  private tracks: { camera: MediaStreamTrack | null; screen: MediaStreamTrack | null } = { camera: null, screen: null };
  private mic: MediaStreamTrack | null = null; private level: SendLevel = 'full'; private road; private up = createSilenceMeter(); private down = createSilenceMeter();
  private sent = { audio: { n: -1, at: 0 }, video: { n: -1, at: 0 }, screen: { n: -1, at: 0 } }; private stale = new Set<'video' | 'screen'>();
  private pieces = new Map<string, number>(); private narrow = createNarrowMeter(); private turn = 0;
  private changedAt = 0; private shutAt = 0; private downAt = 0; private deafMend = 0;
  private readonly now: () => number; private readonly later: (f: () => void, ms: number) => unknown;

  private constructor(private readonly d: CloudDeps, private readonly keys: GroupKeys) {
    this.now = d.now ?? Date.now; this.later = d.later ?? ((f, ms) => setTimeout(f, ms)); this.road = createSendController(this.now());
    this.room = this.newRoom();
    d.parts.frames.onSaid = (id, flags, wants) => this.heard(id, flags, wants);
    d.parts.frames.onShut = () => {
      // Pieces of somebody arrive and do not open: a secret of theirs never came.
      const now = this.now(); if (now - this.shutAt < 15_000) return; this.shutAt = now; d.askAgain();
    };
  }

  private newRoom(): SfuRoom {
    const { d } = this;
    const room: SfuRoom = new SfuRoom({
      api: d.parts.api, frames: d.parts.frames, iceServers: d.iceServers, makeConnection: d.makeConnection, blank: d.parts.blank, silence: d.parts.silence, now: this.now, later: this.later,
      onTrack: (id, kind, track) => {
        const p = this.peers.get(id); if (!p || room !== this.room) return;
        const stream = track ? new MediaStream([track]) : null;
        if (kind === 'audio') p.sound = stream ?? p.sound; else if (kind === 'video') p.stream = stream; else p.screenStream = stream;
        d.onChange();
      },
      onLost: () => { if (room === this.room && room.session) void this.mend(true); },
    });
    return room;
  }

  /** Resolves once this device's sound is at the server, so that nobody is called to where nobody is. Throws if it cannot be. */
  static async start(d: CloudDeps): Promise<CloudSide> {
    const side = new CloudSide(d, await GroupKeys.make(d.call, d.me.key));
    try { d.parts.frames.closeWith(side.keys.current); side.say({}); await side.room.open(); } catch (e) { side.close(); throw e; }
    return side;
  }

  /** Through a server of ours, and not Cloudflare's. */
  get ours(): boolean { return this.room.ours; }
  get place(): CloudPlace | undefined { return this.room.session ? { s: this.room.session, pub: this.keys.pub } : undefined; }
  view(key: string): CloudPeerView | null { return this.peers.get(key) ?? null; }
  /** How loud each one speaks, by what they said last. */
  get levels(): Record<string, number> { return Object.fromEntries([...this.peers.values()].map((p) => [p.key, p.mic && p.link === 'connected' ? p.level : 0])); }

  // ── signals ───────────────────────────────────────────────────────────────────────────────

  run(e: GroupCallEffect): void {
    if (e.kind === 'meet') void inTurn(this, () => this.meet(e.key, e.s, e.pub)).catch(() => {});
    else if (e.kind === 'met') void inTurn(this, () => this.met(e.key, e.s, e.enc, e.box)).catch(() => {});
    else if (e.kind === 'keys') void inTurn(this, async () => { const k = await this.keys.openBox(e.key, e.box); if (k && !this.closed) this.d.parts.frames.openWith(e.key, k); }).catch(() => {});
    else if (e.kind === 'moved') { const p = this.peers.get(e.key); if (p) { p.s = e.s; this.ask(); } }
    else if (e.kind === 'drop') this.drop(e.key);
  }

  private peer(key: string, s: string, pub?: string): Peer {
    const had = this.peers.get(key); if (had) { had.s = s; had.pub = pub ?? had.pub; return had; }
    const p: Peer = { key, dev: key.slice(key.lastIndexOf(':') + 1), s, pub, link: 'connecting', sound: null, stream: null, screenStream: null, mic: null, cam: null, screen: false, screenAt: 0, held: false, level: 0, opened: false, saidAt: 0, metAt: this.now(), asks: 0, want: 'none', hiddenAt: 0, shownAs: 'none', deafAt: 0, againAt: 0, narrow: false };
    this.peers.set(key, p); return p;
  }

  /** Somebody came in. My secret goes one step on, and they get it from there. */
  private async meet(key: string, s: string, pub: string, again = false): Promise<void> {
    if (this.closed) return;
    if (!again) this.d.parts.frames.closeWith(await this.keys.step());
    const { enc, box } = await this.keys.meet(key, pub); if (this.closed) return;
    this.peer(key, s, pub); this.ask(); this.d.onChange();
    const mine = this.room.session; if (!mine) return; // mending: `move` says it later, and this is asked again
    await this.d.send({ t: 'here', call: this.d.call, from: this.d.me.inbox, dev: this.d.me.dev, to: key, sfu: { s: mine, enc, box } });
  }

  private async met(key: string, s: string, enc: string, box: string): Promise<void> {
    const k = await this.keys.met(key, enc, box); if (this.closed) return;
    this.d.parts.frames.openWith(key, k); this.peer(key, s); this.ask(); this.d.onChange();
    this.waiting.add(key); this.giveKeys(KEYS_AFTER_MS);
  }

  /** My secret, for everybody in `waiting`, in as few posts as they fit in. */
  private giveKeys(after: number): void {
    if (this.posting) return; this.posting = true;
    this.later(() => void inTurn(this, async () => {
      this.posting = false; if (this.closed) return;
      const to = [...this.waiting].filter((k) => this.peers.has(k)); this.waiting.clear();
      for (let i = 0; i < to.length; i += KEYS_AT_ONCE) {
        const some = to.slice(i, i + KEYS_AT_ONCE); const e: Record<string, string> = {};
        for (const k of some) { const box = await this.keys.boxFor(k); if (box) e[this.peers.get(k)?.dev ?? ''] = box; }
        delete e['']; if (!Object.keys(e).length) continue;
        if (!(await this.d.send({ t: 'keys', call: this.d.call, from: this.d.me.inbox, dev: this.d.me.dev, e }))) for (const k of some) this.waiting.add(k);
      }
      if (this.waiting.size) this.giveKeys(1_500);
    }).catch(() => { /* the welcome is said again */ }), after);
  }

  private drop(key: string): void {
    if (!this.peers.delete(key)) return;
    this.d.parts.frames.gone(key); this.keys.forget(key); this.waiting.delete(key); this.ask();
    this.someoneLeft = true; if (this.renewing) return; this.renewing = true;
    this.later(() => void inTurn(this, async () => {
      this.renewing = false; if (this.closed || !this.someoneLeft) return; this.someoneLeft = false;
      const k = this.keys.renew(); if (!this.peers.size) { this.d.parts.frames.closeWith(k); return; }
      for (const p of this.peers.keys()) this.waiting.add(p); this.giveKeys(0);
      // If somebody comes in meanwhile, the step after this one is already in use.
      this.later(() => { if (!this.closed && this.keys.current.epoch === k.epoch) this.d.parts.frames.closeWith(k); }, USE_AFTER_MS);
    }), RENEW_AFTER_MS);
  }

  // ── what they say ─────────────────────────────────────────────────────────────────────────

  private heard(key: string, flags: Uint8Array, wants: Uint8Array | null): void {
    const p = this.peers.get(key); if (!p) return;
    const f = readFlags(flags); const now = this.now();
    const news = p.link !== 'connected' || p.mic !== f.mic || p.cam !== f.cam || p.screen !== f.screen || p.held !== f.held;
    if (f.screen && !p.screen) p.screenAt = now;
    p.saidAt = now; p.opened = true; p.asks = 0; p.link = 'connected'; p.mic = f.mic; p.cam = f.cam; p.screen = f.screen; p.held = f.held; p.level = f.level;
    if (p.narrow !== f.narrow) { p.narrow = f.narrow; this.shape(); }
    this.d.onHeard(key);
    const w = wants && wantFor(wants, tagOf(this.d.me.dev));
    if (w === 'lost') p.deafAt ||= now; else if (w) { p.deafAt = 0; if (w !== p.want) { p.want = w; this.shape(); } }
    if (news) { this.ask(); this.d.onChange(); }
  }

  // ── what I say and send ───────────────────────────────────────────────────────────────────

  say(o: Partial<Said>): void {
    const next = { ...this.said, ...o, held: this.level === 'voice' && !!this.tracks.camera };
    const a = flagsOf(next); const b = flagsOf(this.said); this.said = next;
    if (a[0] !== b[0] || a[1] !== b[1] || !Object.keys(o).length) this.d.parts.frames.flags(a);
  }

  sound(track: MediaStreamTrack | null): void { this.mic = track; void this.room.put('audio', track); }
  async picture(o: { camera: MediaStreamTrack | null; screen: MediaStreamTrack | null }): Promise<void> {
    this.tracks = o; this.place_();
    // The server may have forgotten a picture that was black in a page nobody looked at.
    if ((o.camera && this.stale.has('video')) || (o.screen && this.stale.has('screen'))) await this.mend();
  }
  private place_(): void {
    void this.room.put('video', this.level === 'voice' ? null : this.tracks.camera); void this.room.put('screen', this.tracks.screen);
    this.say({}); this.shape();
  }
  private shape(): void {
    const cam = !!this.tracks.camera && this.level !== 'voice';
    this.room.ask({ layers: layersOn([...this.peers.values()].map((p) => p.want), this.level, cam), screen: !!this.tracks.screen, level: this.level, camera: cam, voice: this.level === 'full' && [...this.peers.values()].some((p) => p.narrow) ? 'voice' : this.level });
  }

  /** How each person is shown, and each screen. Nobody makes a picture larger than that. */
  look(wants: Readonly<Record<string, Want>>, screens: Readonly<Record<string, Want>>): void { this.wants = wants; this.screens = screens; this.ask(); }

  private ask(): void {
    if (this.closed) return;
    const now = this.now(); const wishes = new Map<string, Wish>(); let wait = 0;
    for (const p of this.peers.values()) {
      let w = this.wants[p.key] ?? 'small';
      if (w === 'none' && p.shownAs !== 'none') { p.hiddenAt ||= now; const left = HIDE_AFTER_MS - (now - p.hiddenAt); if (left > 0) { wait = Math.max(wait, left); w = 'small'; } } else p.hiddenAt = 0;
      p.shownAs = w;
      wishes.set(p.key, { session: p.s, camera: p.cam && !p.held ? cameraRid(w) : null, screen: p.screen ? screenRid(this.screens[p.key] ?? 'none') : null });
    }
    this.room.want(wishes); if (wait) this.later(() => this.ask(), wait + 20);
    this.sayWants();
  }
  private sayWants(): void {
    const all = [...this.peers.values()].map((p) => [tagOf(p.dev), p.opened && p.link === 'lost' && p.againAt ? 'lost' : p.cam ? p.shownAs : 'none'] as const);
    const from = all.length > WANTS_AT_ONCE ? (this.wantTurn * WANTS_AT_ONCE) % all.length : 0; const some = all.slice(from, from + WANTS_AT_ONCE);
    const text = some.map((x) => x.join()).join(' '); if (text === this.saidWants) return;
    this.saidWants = text; this.d.parts.frames.wants(wantsOf(some));
  }

  // ── the road ──────────────────────────────────────────────────────────────────────────────

  moved(): void { this.changedAt = this.now(); }
  /** What comes down does come down. */
  private steady(now: number): boolean { return !this.mending && now - this.mendedAt > AGAIN_AFTER_MS && this.downAt > 0 && now - this.downAt < 3_000; }

  /** Once a second. */
  async tick(): Promise<void> {
    if (this.closed || this.mending) return;
    const now = this.now(); let changed = false; let deaf = 0;
    for (const p of this.peers.values()) {
      if (p.link === 'connected' && now - p.saidAt > QUIET_MS) { p.link = 'lost'; p.level = 0; p.againAt = 0; changed = true; }
      // The others are heard, so it is this one: their tracks are asked for again, and they are told.
      if (p.link === 'lost' && p.opened && now - Math.max(p.saidAt, p.againAt) > AGAIN_AFTER_MS && this.steady(now)) { p.againAt = now; this.room.again(p.key); this.sayWants(); }
      if (p.deafAt) { if (now - p.deafAt > DEAF_MS) deaf += 1; }
      // They heard me say hello and never gave their secret, or mine did not arrive.
      if (!p.opened && p.pub && p.asks < WELCOME_AGAIN_MS.length && now - p.metAt > WELCOME_AGAIN_MS[p.asks]) { p.asks += 1; p.metAt = now; void inTurn(this, () => this.meet(p.key, p.s, p.pub!, true)).catch(() => {}); }
    }
    if (changed) this.d.onChange();
    // Nobody hears me, and I hear them: the server may have forgotten what I send.
    // Said by most, that is: one alone may be who has the poor network. With only one there is no telling, so once a minute.
    const hear = [...this.peers.values()].filter((p) => p.link === 'connected').length;
    if (deaf && (hear > 1 ? deaf * 2 > hear : now - this.deafMend > 60_000)) { this.deafMend = now; for (const p of this.peers.values()) p.deafAt = 0; void this.mend(); return; }
    if (this.peers.size > WANTS_AT_ONCE) { this.wantTurn += 1; this.sayWants(); }
    const pc = this.room.sending; if (!pc) return;
    // A connection that is over does not say how it is: Firefox refuses to be asked, and nothing would be noticed.
    if (over(pc)) { void this.mend(true); return; }
    if (over(this.room.receiving)) { void this.room.downAgain(); return; }
    let stats: RTCStatsReport; try { stats = await pc.getStats(); } catch { return; }
    if (this.closed || this.mending || this.room.sending !== pc) return;
    const limit = stallLimit(now, this.changedAt);
    if (this.up.read(now, arrivals(stats)) >= limit) { void this.mend(true); return; }
    this.forgotten(stats, now);
    this.adapt(stats, now);
    this.turn += 1;
    if (this.turn % 2 === 0 && this.peers.size) { try { const s = await this.room.receiving?.getStats(); if (this.closed || this.mending) return; if (s) this.say({ narrow: this.narrow(s) }); } catch { /* closing */ } }
    // Somebody is heard, so what comes down does come down. If nobody is, it is looked at.
    const heard = [...this.peers.values()].some((p) => now - p.saidAt < 1_500);
    if (heard || !this.peers.size) { this.down = createSilenceMeter(); this.downAt = now; return; }
    const other = this.room.connections.find((x) => x !== pc); if (!other || other.connectionState === 'new') return;
    try {
      const s = await other.getStats(); if (this.closed || this.mending) return;
      const silent = this.down.read(now, arrivals(s)); if (silent >= limit) { this.down = createSilenceMeter(); void this.room.downAgain(); } else if (silent < 1_500) this.downAt = now;
    } catch { /* closing */ }
  }

  /** Pictures that stopped for so long that the server may not have them any more, and now go again. */
  private forgotten(stats: RTCStatsReport, now: number): void {
    const n: Record<string, number> = {}; const mids = this.room.mids;
    stats.forEach((r: any) => { if (r?.type === 'outbound-rtp') { const kind = mids[String(r.mid)]; if (kind) n[kind] = (n[kind] ?? 0) + (r.packetsSent || 0); } });
    let again = false;
    for (const kind of ['audio', 'video', 'screen'] as const) {
      const seen = this.sent[kind]; const got = n[kind]; if (got === undefined || got === seen.n) continue;
      // A page whose clock was slowed down reads late, and its pictures did go on.
      if (seen.n >= 0 && now - seen.at > FORGOTTEN_MS && got - seen.n < (now - seen.at) / 5_000) { if (kind === 'audio' || (kind === 'video' ? this.tracks.camera : this.tracks.screen)) again = true; else this.stale.add(kind); }
      this.sent[kind] = { n: got, at: now };
    }
    if (again) void this.mend();
  }

  private adapt(stats: RTCStatsReport, now: number): void {
    if (!this.d.adapt) return;
    const live = !!this.tracks.camera || !!this.tracks.screen; const r = sendReading(stats);
    // Of the voice a server may answer with the loss of whoever hears it worst, so that more is sent against it. It is not my road.
    r.voiceLoss = null; r.videoLoss = pictureLoss(stats, this.pieces);
    const big = !!this.tracks.screen || layersOn([...this.peers.values()].map((p) => p.want), 'full', !!this.tracks.camera).has('b');
    if (!big && r.estimateKbps !== null && r.estimateKbps * 1000 < ESTIMATE_COUNTS_FROM) r.estimateKbps = null;
    const level = this.road.read(now, r, live); if (level === this.level) return;
    this.level = level; this.place_(); this.d.onChange();
  }

  /** For who has been without network: true when what goes up is arriving, opened again if it was not. */
  async awake(): Promise<boolean> {
    if (this.mending) return this.mending;
    const pc = this.room.sending; if (!pc) return this.mend();
    try {
      const a = arrivals(await pc.getStats()); await new Promise<void>((r) => this.later(r, 1_200));
      if (this.closed) return false; if (this.mending) return this.mending;
      if (pc.connectionState === 'connected' && arrivals(await pc.getStats()) > a) return true;
    } catch { /* closing */ }
    return this.mend();
  }

  /** Both connections again, on the network of now, and the others are told in one post. True when it is done. */
  mend(dead = false): Promise<boolean> {
    if (this.closed) return Promise.resolve(false);
    this.mending ??= this.mendNow(dead).finally(() => { this.mending = null; });
    return this.mending;
  }
  private async mendNow(dead: boolean): Promise<boolean> {
    this.brokenAt = this.now(); if (dead) for (const p of this.peers.values()) if (p.link === 'connected') { p.link = 'lost'; p.level = 0; }
    this.d.onChange(); this.inARow = this.brokenAt - this.mendedAt < MEND_HOLDS_MS ? this.inARow + 1 : 0;
    for (let n = this.inARow; !this.closed; n += 1) {
      await new Promise<void>((r) => this.later(r, MEND_MS[Math.min(n, MEND_MS.length - 1)])); if (this.closed) return false;
      try {
        const next = this.newRoom();
        let s: string; try { s = await next.open(); } catch (e) { next.close(); throw e; }
        if (this.closed) { next.close(); return false; }
        const before = this.room; this.room = next; this.mendedAt = this.now(); void next.put('audio', this.mic);
        // What still goes by the old one is heard until the others have come over.
        if (dead) before.close(); else this.later(() => before.close(), OVERLAP_MS);
        this.up = createSilenceMeter(); this.down = createSilenceMeter(); this.stale.clear(); this.changedAt = 0;
        for (const kind of ['audio', 'video', 'screen'] as const) this.sent[kind] = { n: -1, at: this.now() };
        this.level = this.road.moved(this.now()); this.place_(); this.ask(); this.d.onChange();
        await this.d.send({ t: 'move', call: this.d.call, from: this.d.me.inbox, dev: this.d.me.dev, s });
        return true;
      } catch (e) {
        if (this.closed) return false;
        const offline = typeof navigator !== 'undefined' && navigator.onLine === false; if (offline) this.brokenAt = this.now();
        const heard = [...this.peers.values()].some((p) => this.now() - p.saidAt < 5_000);
        if ((e instanceof SfuError && e.off) || (!heard && this.now() - this.brokenAt > GIVE_UP_MS)) { this.d.giveUp(); return false; }
      }
    }
    return false;
  }

  close(): void {
    if (this.closed) return; this.closed = true; this.room.close(); this.d.parts.frames.close(); this.peers.clear();
  }
}
