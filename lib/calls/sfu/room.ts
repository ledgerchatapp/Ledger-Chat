/**
 * lib/calls/sfu/room.ts: the two connections of this device with the server of a group call (28 Dec 2026).
 *
 *   up     my voice, camera and screen, agreed once when I come in. Never again: a camera that is off sends a black picture,
 *          and one that is turned on takes its place.
 *   down   what I receive. Only the server offers here, one exchange at a time, as Cloudflare asks.
 *
 * What to receive is said whole (`want`) and `sync` makes it so: it asks for what is missing, closes what is not wanted and
 * changes sizes, until there is nothing to do. Whatever fails is asked again. A room is opened once: after a change of network
 * there is another one (lib/calls/sfu/cloud.ts), and this one goes on meanwhile if it still can.
 *
 * Every frame goes through the worker of lib/calls/sfu/frames.ts, on both connections. It begins with silence and black,
 * and the microphone and the camera take their place only when the browser has shown, stream by stream, that it does pass them
 * through it: a browser that leaves the worker out sends nothing of the person.
 */
import type { StreamKind } from '@/lib/calls/seal/stream';
import type { SendLevel } from '@/lib/calls/adapt';
import { inTurn } from '@/lib/calls/in-turn';
import { SfuError, type Opened, type SfuApi, type Wanted } from './api';
import type { SfuFrames } from './frames';
import { CAMERA_LAYERS, CLOUD_VOICE, SCREEN_LAYERS, type Layer, type Rid } from './layers';
import type { SfuTrack } from './server';

export interface Wish { session: string; camera: Rid | null; screen: Rid | null }
export interface RoomDeps {
  api: SfuApi; frames: SfuFrames; iceServers: RTCIceServer[];
  makeConnection: (config: RTCConfiguration) => RTCPeerConnection;
  /** A black picture and a silent voice, a few bytes a second. */
  blank: () => MediaStreamTrack; silence: () => MediaStreamTrack;
  /** A track of somebody arrived or ended. */
  onTrack: (id: string, kind: StreamKind, track: MediaStreamTrack | null) => void;
  /** The connections are gone, or the server does not know them any more. */
  onLost: () => void;
  later?: (f: () => void, ms: number) => unknown;
  now?: () => number;
}
interface Sub { id: string; name: SfuTrack; session: string; mid: string; rid?: Rid }

const KIND: Record<SfuTrack, StreamKind> = { a: 'audio', v: 'video', s: 'screen' };
const CONNECT_MS = 12_000;
/** For the browser to show that it passes each stream through the worker. */
const FLOW_MS = 4_000;
/** Somebody who is just arriving has no sound at the server yet. */
const AGAIN_MS = [150, 300, 600, 1_200, 2_500, 5_000];

/**
 * Only one kind of voice (Opus) and one of picture (VP8), which can be closed frame by frame and all browsers send in several
 * sizes; no address of this device; and not how
 * loud I speak, which browsers write outside of what is closed.
 */
export function offerFor(sdp: string): string {
  return sdp.split(/(?=^m=)/m).map((part) => {
    const lines = part.split('\r\n').filter((l) => !/^a=(candidate|end-of-candidates)|^a=extmap:\S+ \S*audio-level/.test(l));
    const only = part.startsWith('m=video ') ? /^a=rtpmap:(\d+) VP8\//i : part.startsWith('m=audio ') ? /^a=rtpmap:(\d+) opus\//i : null; if (!only) return lines.join('\r\n');
    const pt = lines.map((l) => only.exec(l)?.[1]).find(Boolean); if (!pt) return lines.join('\r\n');
    const rtx = lines.map((l) => new RegExp(`^a=fmtp:(\\d+) .*\\bapt=${pt}(?:\\D|$)`).exec(l)?.[1]).find(Boolean);
    const keep = [pt, ...(rtx ? [rtx] : [])];
    lines[0] = [...lines[0].split(' ').slice(0, 3), ...keep].join(' ');
    return lines.filter((l) => { const m = /^a=(?:rtpmap|fmtp|rtcp-fb):(\d+) /.exec(l); return !m || keep.includes(m[1]); }).join('\r\n');
  }).join('');
}
/** To the server a size that is not made yet is a size like the others: it is told by what arrives, not by a mark in the offer. */
export const offerSaid = (sdp: string): string => sdp.replace(/^a=simulcast:[^\r\n]*/gm, (l) => l.replace(/~/g, ''));
/** The server's answer decides how our voice is made: one channel in the whole band, ready for losses, and silence not sent. */
export function voiceIn(answer: string): string {
  const opus = new Set([...answer.matchAll(/^a=rtpmap:(\d+) opus\/48000/gim)].map((m) => m[1])); const want = { useinbandfec: '1', usedtx: '1', stereo: '0', maxaveragebitrate: String(CLOUD_VOICE.full), maxplaybackrate: '48000', minptime: '10' };
  const done = new Set<string>();
  const out = answer.replace(/^a=fmtp:(\d+) ([^\r\n]*)/gm, (line, pt: string, params: string) => {
    if (!opus.has(pt)) return line;
    done.add(pt); const kv = new Map(params.split(';').map((x) => x.trim().split('=')).filter((x) => x[0]).map(([k, v]) => [k, v ?? ''] as const)); for (const [k, v] of Object.entries(want)) kv.set(k, v);
    return `a=fmtp:${pt} ${[...kv].map(([k, v]) => `${k}=${v}`).join(';')}`;
  });
  return out.replace(/^a=rtpmap:(\d+) opus\/48000[^\r\n]*/gim, (line, pt: string) => (done.has(pt) ? line : `${line}\r\na=fmtp:${pt} ${Object.entries(want).map(([k, v]) => `${k}=${v}`).join(';')}`));
}

/** From the smallest to the largest: the other way round the browser fills the road up to the whole of the largest, with nothing in it. */
const encodings = (layers: readonly Layer[], on: Rid): RTCRtpEncodingParameters[] => [...layers].reverse().map((l) => ({ rid: l.rid, scaleResolutionDownBy: l.down, maxBitrate: l.bitrate, maxFramerate: l.fps, active: l.rid === on, priority: 'low' }) as RTCRtpEncodingParameters);

/** Of the page: the worker tells by it whose stream it is, and two rooms can be open at once. */
let lives = 0;

export class SfuRoom {
  private up: RTCPeerConnection | null = null; private down: RTCPeerConnection | null = null;
  private upSession: Opened | null = null; private downSession: Opened | null = null;
  private senders: Partial<Record<StreamKind, RTCRtpSender>> = {};
  private wishes = new Map<string, Wish>(); private subs = new Map<string, Sub>(); private tries = new Map<string, { n: number; at: number }>();
  private running = false; private dirty = false; private refused = 0; private closed = false; private readonly life = (lives += 1);
  private black: MediaStreamTrack | null = null; private black2: MediaStreamTrack | null = null; private quiet: MediaStreamTrack | null = null;
  private real: Partial<Record<StreamKind, MediaStreamTrack | null>> = {}; private proved = new Set<StreamKind>();
  private readonly later: (f: () => void, ms: number) => unknown; private readonly now: () => number;
  private asked: { layers: ReadonlySet<Rid>; screen: boolean; level: SendLevel; camera: boolean; voice: SendLevel } = { layers: new Set(['c']), screen: false, level: 'full', camera: false, voice: 'full' };

  constructor(private readonly d: RoomDeps) { this.later = d.later ?? ((f, ms) => setTimeout(f, ms)); this.now = d.now ?? Date.now; }

  get session(): string | null { return this.upSession?.session ?? null; }
  /** The server that took it is ours (relay/sfu). */
  get ours(): boolean { return !!this.upSession?.ours; }
  /** To read how the road is. */
  get connections(): RTCPeerConnection[] { return [this.up, this.down].filter((x): x is RTCPeerConnection => !!x); }
  get sending(): RTCPeerConnection | null { return this.up; }
  get receiving(): RTCPeerConnection | null { return this.down; }
  /** Which stream goes in each line of what I send. */
  mids: Record<string, StreamKind> = {};

  /** Publishes, and is there when it resolves: the others can be told. Throws when there is no way, or no worker in the way. */
  async open(): Promise<string> {
    const { life } = this; const config: RTCConfiguration = { iceServers: this.d.iceServers, bundlePolicy: 'max-bundle' };
    const pc = (this.up = this.d.makeConnection(config));
    this.black ??= this.d.blank(); this.black2 ??= this.d.blank(); this.quiet ??= this.d.silence(); this.proved.clear();
    const add = (kind: StreamKind, enc: RTCRtpEncodingParameters[]) => {
      const tr = pc.addTransceiver(this.nothing(kind), { direction: 'sendonly', sendEncodings: enc });
      this.d.frames.dressSender(tr.sender, kind, life); this.senders[kind] = tr.sender; return tr;
    };
    const trs: Array<[SfuTrack, RTCRtpTransceiver]> = [
      ['a', add('audio', [{ maxBitrate: CLOUD_VOICE.full, priority: 'high', networkPriority: 'high' } as RTCRtpEncodingParameters])],
      ['v', add('video', encodings(CAMERA_LAYERS, 'c'))],
      ['s', add('screen', encodings(SCREEN_LAYERS, 'b'))],
    ];
    // The other connection is asked for at the same time: it is needed as soon as somebody answers.
    const down = this.openDown();
    down.catch(() => {});
    const offer = await pc.createOffer(); const sdp = offerFor(offer.sdp ?? '');
    await pc.setLocalDescription({ type: 'offer', sdp });
    this.mids = Object.fromEntries(trs.map(([name, tr]) => [String(tr.mid), KIND[name]]));
    const got = await this.d.api.open({ sdp: offerSaid(sdp), tracks: trs.map(([name, tr]) => ({ mid: String(tr.mid), name })) });
    if (this.closed) throw new Error('closed');
    await pc.setRemoteDescription({ type: 'answer', sdp: voiceIn(got.sdp!) });
    const proofs = (['audio', 'video', 'screen'] as const).map(async (kind) => { if (!(await this.d.frames.flowing(kind, life, CONNECT_MS + FLOW_MS))) throw new Error(`${kind} does not go through the worker`); if (!this.closed) { this.proved.add(kind); await this.place(kind); } });
    for (const p of proofs) p.catch(() => {});
    await this.connected(pc); await Promise.all([down, proofs[0]]);
    if (this.closed) throw new Error('closed');
    // The pictures may take longer to begin, and nobody waits for them. If one never does, that one stays black.
    for (const p of proofs.slice(1)) p.catch((e) => console.warn('[Group call]', String(e?.message ?? e)));
    this.upSession = got; void this.tune();
    pc.addEventListener('connectionstatechange', () => { if (this.up === pc && pc.connectionState === 'failed') this.d.onLost(); });
    void this.sync();
    return got.session;
  }

  private async openDown(): Promise<void> {
    const s = await this.d.api.open(); if (this.closed) return;
    const pc = this.d.makeConnection({ iceServers: this.d.iceServers, bundlePolicy: 'max-bundle' });
    pc.ontrack = (ev) => {
      const sub = [...this.subs.values()].find((x) => x.mid === String(ev.transceiver.mid)); if (!sub || this.down !== pc) return;
      this.d.frames.dressReceiver(ev.receiver, KIND[sub.name], sub.id);
      this.d.onTrack(sub.id, KIND[sub.name], ev.track);
    };
    pc.addEventListener?.('connectionstatechange', () => { if (this.down === pc && pc.connectionState === 'failed') void this.downAgain(); });
    this.down = pc; this.downSession = s;
  }

  private connected(pc: RTCPeerConnection): Promise<void> {
    if (pc.connectionState === 'connected') return Promise.resolve();
    return new Promise((ok, no) => {
      let over = false; const end = (f: () => void) => { if (over) return; over = true; pc.removeEventListener('connectionstatechange', look); f(); };
      const look = () => { if (pc.connectionState === 'connected') end(ok); else if (pc.connectionState === 'failed' || pc.connectionState === 'closed') end(() => no(new Error('no way'))); };
      pc.addEventListener('connectionstatechange', look); this.later(() => end(() => no(new Error('no way in time'))), CONNECT_MS); look();
    });
  }

  // ── what goes up ──────────────────────────────────────────────────────────────────────────

  private nothing = (kind: StreamKind): MediaStreamTrack => (kind === 'audio' ? this.quiet! : kind === 'video' ? this.black! : this.black2!);
  /** What goes in each stream from now on, also after a change of network. Null: silence, or black. */
  async put(kind: StreamKind, track: MediaStreamTrack | null): Promise<void> { this.real[kind] = track; await this.place(kind); }
  private async place(kind: StreamKind): Promise<void> {
    const s = this.senders[kind]; if (!s || !this.up || !this.proved.has(kind)) return;
    await inTurn(this.up, async () => { try { await s.replaceTrack(this.real[kind] ?? this.nothing(kind)); } catch { /* closing */ } });
  }
  /** Which sizes are made, and how good the voice is. */
  ask(o: SfuRoom['asked']): void {
    const same = (x: typeof o) => `${[...x.layers].sort()}|${x.screen}|${x.level}|${x.camera}|${x.voice}`;
    if (same(o) === same(this.asked)) return;
    this.asked = o; void this.tune();
  }
  private async tune(): Promise<void> {
    const pc = this.up; if (!pc) return;
    await inTurn(pc, async () => {
      const o = this.asked;
      const set = async (kind: StreamKind, change: (e: RTCRtpEncodingParameters, i: number) => void, degradation?: RTCDegradationPreference) => {
        const s = this.senders[kind]; if (!s) return;
        try { const p = s.getParameters() as RTCRtpSendParameters & { degradationPreference?: RTCDegradationPreference }; if (!p.encodings?.length) return; p.encodings.forEach(change); if (degradation) p.degradationPreference = degradation; await s.setParameters(p); } catch { /* the browser keeps its way */ }
      };
      await set('audio', (e) => { e.maxBitrate = CLOUD_VOICE[o.voice]; (e as any).priority = 'high'; (e as any).networkPriority = 'high'; });
      await set('video', (e, i) => { const l = CAMERA_LAYERS.find((x) => x.rid === e.rid) ?? CAMERA_LAYERS.at(-1 - i)!; e.active = o.camera ? o.layers.has(l.rid) : l.rid === 'c'; }, 'balanced');
      // The small one is always made: it is what whoever has a poor network gets.
      await set('screen', (e, i) => { const l = SCREEN_LAYERS.find((x) => x.rid === e.rid) ?? SCREEN_LAYERS.at(-1 - i)!; e.active = l.rid === 'b' || (o.screen && o.level === 'full'); }, 'maintain-resolution');
    });
  }

  // ── what comes down ───────────────────────────────────────────────────────────────────────

  /** Everybody whose sound I want, and of each what I show. */
  want(wishes: ReadonlyMap<string, Wish>): void { this.wishes = new Map(wishes); void this.sync(); }

  /** What comes from this person stopped and my road is well: their tracks are asked for again. */
  again(id: string): void { this.redo.add(id); void this.sync(); }
  private redo = new Set<string>();

  private missing(): Array<Sub & { mid: '' }> {
    const out: Array<Sub & { mid: '' }> = [];
    for (const [id, w] of this.wishes) for (const [name, rid] of [['a', undefined], ['v', w.camera], ['s', w.screen]] as const) {
      if (rid === null) continue;
      if (!this.subs.has(`${id}|${name}`)) out.push({ id, name, session: w.session, mid: '', ...(rid ? { rid } : {}) });
    }
    return out;
  }

  private downs: number[] = []; private lines = 0; private failed = 0; private renewing = false;
  /** Another connection for what I receive, and everything that is wanted by it. More than three times in a minute, it is not that. */
  async downAgain(trouble = true): Promise<void> {
    if (this.closed || this.renewing) return;
    const now = this.now(); this.downs = this.downs.filter((t) => now - t < 60_000); if (trouble) { if (this.downs.length >= 3) { this.d.onLost(); return; } this.downs.push(now); }
    this.renewing = true; const before = this.down;
    try { await this.openDown(); } catch (e) {
      if (this.closed) return;
      // The operator took the server away in the middle of the call: there is nothing to wait for.
      if (e instanceof SfuError && e.off) { this.d.onLost(); return; }
      this.later(() => void this.downAgain(false), Math.min(8_000, 1_000 * 2 ** (this.failed += 1))); return;
    } finally { this.renewing = false; }
    if (this.closed) return;
    this.failed = 0; this.subs.clear(); this.tries.clear(); this.refused = 0; this.lines = 0; void this.sync();
    // What still comes by the old one is heard until the new one has it.
    this.later(() => { if (before) { before.ontrack = null; try { before.close(); } catch { /* closed */ } } }, 1_000);
  }

  private async sync(): Promise<void> {
    if (this.running) { this.dirty = true; return; }
    if (this.renewing) return; // it does it at its end
    this.running = true;
    try { do { this.dirty = false; await this.pass(); } while (this.dirty && !this.closed); }
    catch (e) {
      if (this.closed) return;
      if (e instanceof SfuError && e.status === 429) { this.later(() => void this.sync(), 5_000); return; }
      // Gone at the server, or an exchange that was cut in the middle: this connection cannot be trusted. Only this one: what
      // goes up goes on, and nobody else has to do anything.
      console.warn('[Group call]', 'what comes down starts again:', String((e as Error)?.message ?? e).slice(0, 160));
      this.later(() => void this.downAgain(), 0);
    } finally { this.running = false; }
  }

  private async pass(): Promise<void> {
    const pc = this.down; const s = this.downSession; if (!pc || !s || this.closed) return;
    const stale = () => this.closed || this.down !== pc;
    const gone = [...this.subs].filter(([, x]) => { const w = this.wishes.get(x.id); return !w || this.redo.has(x.id) || w.session !== x.session || (x.name === 'v' && w.camera === null) || (x.name === 's' && w.screen === null); });
    this.redo.clear();
    if (gone.length) {
      for (const [k, x] of gone) { this.subs.delete(k); this.d.onTrack(x.id, KIND[x.name], null); }
      for (let i = 0; i < gone.length; i += 64) { await this.d.api.close(s, gone.slice(i, i + 64).map(([, x]) => x.mid)).catch(soft); if (stale()) return; }
    }
    const now = this.now(); const all = this.missing(); const due = all.filter((x) => (this.tries.get(`${x.id}|${x.name}|${x.session}`)?.at ?? 0) <= now).slice(0, 64);
    if (due.length) {
      let got: Awaited<ReturnType<SfuApi['pull']>>;
      try { got = await this.d.api.pull(s, due.map((x): Wanted => ({ session: x.session, name: x.name, ...(x.rid ? { rid: x.rid } : {}) }))); this.refused = 0; } catch (e) {
        // Nothing was agreed yet, so it can be asked again. If it is refused three times in a row, it is the connection; if
        // nobody answers, it is not: what already comes goes on coming.
        if (stale()) return;
        const nobody = !(e instanceof SfuError) || e.nobody; this.refused += 1;
        if (!nobody && ((e as SfuError).status !== 502 || this.refused >= 3)) { this.refused = 0; throw e; }
        this.later(() => void this.sync(), Math.min(4_000, 300 * 2 ** this.refused)); return;
      }
      if (stale()) return;
      due.forEach((x, i) => {
        const r = got.tracks[i]; const t = `${x.id}|${x.name}|${x.session}`;
        if (r?.mid) { this.tries.delete(t); this.subs.set(`${x.id}|${x.name}`, { ...x, mid: r.mid }); this.lines += 1; }
        else { const n = this.tries.get(t)?.n ?? 0; this.tries.set(t, { n: n + 1, at: now + AGAIN_MS[Math.min(n, AGAIN_MS.length - 1)] }); }
      });
      if (got.sdp) {
        await pc.setRemoteDescription({ type: 'offer', sdp: got.sdp });
        const answer = await pc.createAnswer(); await pc.setLocalDescription(answer); if (stale()) return;
        const said = (answer.sdp ?? '').split('\r\n').filter((l) => !/^a=(candidate|end-of-candidates)/.test(l)).join('\r\n');
        // Without it the server waits, and agrees nothing more: it is worth saying it again.
        for (let n = 1; ; n += 1) { try { await this.d.api.answer(s, said); break; } catch (e) { if (n === 3 || (e instanceof SfuError && e.status !== 502 && e.status !== 429)) throw e; await new Promise<void>((r) => this.later(r, 300 * n)); if (stale()) return; } }
        if (stale()) return;
      }
      this.dirty = true; // what was wanted may have changed meanwhile
    } else if (all.length) {
      const next = Math.min(...all.map((x) => this.tries.get(`${x.id}|${x.name}|${x.session}`)?.at ?? 0)); this.later(() => void this.sync(), Math.max(20, next - now));
    }
    // Every camera that goes off leaves a line behind, and the next exchange carries them all.
    if (this.lines > 150 && this.lines > this.subs.size * 3) { this.later(() => void this.downAgain(false), 0); return; }
    const sizes = [...this.subs.values()].map((x) => { const w = this.wishes.get(x.id); const rid = x.name === 'v' ? w?.camera : x.name === 's' ? w?.screen : null; return rid && rid !== x.rid ? { x, rid } : null; }).filter((y): y is { x: Sub; rid: Rid } => !!y);
    if (sizes.length) { for (const y of sizes) y.x.rid = y.rid; for (let i = 0; i < sizes.length; i += 64) { await this.d.api.layer(s, sizes.slice(i, i + 64).map((y) => ({ mid: y.x.mid, rid: y.rid }))).catch((e) => { for (const y of sizes) y.x.rid = undefined; this.later(() => void this.sync(), 2_000); soft(e); }); if (stale()) return; } }
  }

  close() {
    if (this.closed) return; this.closed = true;
    this.subs.clear(); this.tries.clear(); this.upSession = null; this.downSession = null; this.senders = {};
    for (const pc of [this.up, this.down]) { if (pc) { pc.ontrack = null; try { pc.close(); } catch { /* closed */ } } }
    this.up = null; this.down = null; this.black?.stop(); this.black2?.stop(); this.quiet?.stop();
  }
}
/** Closing or resizing that did not reach the server costs a little more, and the call goes on. A session that is gone does not. */
const soft = (e: unknown) => { if (e instanceof SfuError && e.status === 410) throw e; };
