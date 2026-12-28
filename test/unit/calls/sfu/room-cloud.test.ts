// The two connections with the server (lib/calls/sfu/room.ts) and this device in the call (lib/calls/sfu/cloud.ts), with a browser
// and a server that are played. The real ones are in scripts/calls/group-engines.mjs, with CLOUD=1.
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { applyMembers, encodeGroupCallSignal, hearSignal, joinSignal, leaveSignal, newRoster, parseGroupCallSignal, type GroupCallRoster, type GroupCallSignal } from '@/lib/calls/group-call';
import { SfuError, type SfuApi, type Wanted } from '@/lib/calls/sfu/api';
import { CloudSide } from '@/lib/calls/sfu/cloud';
import { offerFor, offerSaid, SfuRoom, voiceIn, type Wish } from '@/lib/calls/sfu/room';

class Track { readyState = 'live'; enabled = true; stopped = false; constructor(readonly kind: string, readonly name = '') {} stop() { this.stopped = true; this.readyState = 'ended'; } }
class Stream { constructor(readonly tracks: any[] = []) {} getTracks() { return this.tracks; } }
beforeAll(() => { (globalThis as any).MediaStream ??= Stream; });

class Pc {
  static all: Pc[] = []; connectionState = 'new'; ontrack: any = null; closed = false; transceivers: any[] = []; remote: any[] = []; private on: Record<string, Array<() => void>> = {}; breaks = false;
  constructor() { Pc.all.push(this); }
  addTransceiver(track: any, o: any) { const encodings = o.sendEncodings.map((e: any) => ({ ...e })); const sender = { track, encodings, getParameters: () => ({ encodings: encodings.map((e: any) => ({ ...e })) }), setParameters: async (p: any) => { p.encodings.forEach((e: any, i: number) => Object.assign(encodings[i], e)); }, replaceTrack: async (t: any) => { sender.track = t; } }; const tr = { mid: String(this.transceivers.length), sender }; this.transceivers.push(tr); return tr; }
  async createOffer() { return { sdp: 'v=0\r\n' }; } async createAnswer() { return { type: 'answer', sdp: 'v=0\r\na=candidate:1 1 udp 1 192.168.1.7 5 typ host\r\n' }; } async setLocalDescription() {}
  async setRemoteDescription(d: any) { if (this.breaks) throw new Error('broken'); this.remote.push(d); if (d.type === 'answer') { this.connectionState = 'connected'; this.on.connectionstatechange?.forEach((f) => f()); } else for (const mid of JSON.parse(d.sdp.split('\n')[1])) this.ontrack?.({ transceiver: { mid }, receiver: { mid }, track: new Track('x', mid) }); }
  addEventListener(n: string, f: () => void) { (this.on[n] ??= []).push(f); } removeEventListener() {} close() { this.closed = true; this.connectionState = 'closed'; }
  async getStats() { return new Map(); }
}
/** Every request, and answers as the server does: each track has its line, and they are never the same. */
function server() {
  const asked: string[] = []; let n = 0; let line = 0; const fail: Record<string, unknown[]> = {}; let going = 0;
  const step = async (what: string) => { asked.push(what); expect(going).toBe(0); const e = fail[what.split(' ')[0]]?.shift(); if (e) throw e; };
  const api: SfuApi = {
    open: async (o) => { asked.push(o ? 'publish' : 'open'); const e = fail.open?.shift(); if (e) throw e; n += 1; return { session: `session_${n}`, ticket: 't', ...(o ? { sdp: 'v=0\r\n' } : {}) }; },
    pull: async (_, tracks: Wanted[]) => { await step(`pull ${tracks.map((t) => `${t.session}.${t.name}${t.rid ?? ''}`).join(',')}`); going += 1; await Promise.resolve(); going -= 1; const got = tracks.map((t) => (missing.has(`${t.session}.${t.name}`) ? { error: 'empty_track_error' } : { mid: String(line++) })); const mids = got.filter((g) => 'mid' in g).map((g: any) => g.mid); return { sdp: mids.length ? `v=0\n${JSON.stringify(mids)}` : null, tracks: got as any }; },
    answer: async (_, sdp) => { await step('answer'); expect(sdp).not.toContain('192.168'); }, layer: async (_, t) => step(`layer ${t.map((x) => `${x.mid}${x.rid}`).join()}`), close: async (_, m) => step(`close ${m.join()}`),
  };
  const missing = new Set<string>(); return { api, asked, fail, missing };
}
const frames = () => ({ closing: [] as any[], opening: {} as Record<string, any[]>, said: [] as any[], onSaid: (..._: any[]) => {}, onShut: (_: string) => {}, onOpened: () => {}, dressSender: vi.fn(), dressReceiver: vi.fn(), flowing: vi.fn(async () => true), closeWith(k: any) { this.closing.push(k); }, openWith(id: string, k: any) { (this.opening[id] ??= []).push(k); }, gone(id: string) { delete this.opening[id]; }, flags() {}, wants(w: any) { this.said.push(w); }, close: vi.fn() });
/** The clock of these tests is ours, and the cipher takes real time: on a busy machine the clock got to the end before the keys were made. */
const realTimeout = globalThis.setTimeout;
const breathe = (ms: number) => new Promise<void>((r) => { realTimeout(r, ms); });
const settle = async (ms = 0) => { await vi.advanceTimersByTimeAsync(ms); for (let i = 0; i < 12; i++) await new Promise<void>((r) => setImmediate(r)); };

describe('what is offered to the server', () => {
  const offer = ['v=0', 'm=audio 9 UDP/TLS/RTP/SAVPF 111 63 0', 'a=rtpmap:111 opus/48000/2', 'a=rtpmap:63 red/48000/2', 'a=fmtp:63 111/111', 'a=rtpmap:0 PCMU/8000', 'a=extmap:1 urn:ietf:params:rtp-hdrext:ssrc-audio-level', 'a=extmap:4 urn:ietf:params:rtp-hdrext:sdes:mid', 'a=candidate:1 1 udp 1 192.168.1.7 5 typ host', 'm=video 9 UDP/TLS/RTP/SAVPF 96 97 102 103', 'a=rtpmap:96 VP8/90000', 'a=rtpmap:97 rtx/90000', 'a=fmtp:97 apt=96', 'a=rtpmap:102 H264/90000', 'a=rtpmap:103 rtx/90000', 'a=fmtp:103 apt=102', 'a=simulcast:send c;~b;~a', ''].join('\r\n');
  it('one kind of picture, no address of this device, and nothing about how loud somebody speaks', () => {
    const o = offerFor(offer); expect(o).toContain('m=video 9 UDP/TLS/RTP/SAVPF 96 97\r\n'); expect(o).toContain('m=audio 9 UDP/TLS/RTP/SAVPF 111\r\n'); expect(o).not.toMatch(/H264|:103 |PCMU|red\/|candidate|192\.168/); expect(o).toContain('a=rtpmap:111 opus/48000/2'); expect(o).not.toContain('audio-level'); expect(o).toContain('a=extmap:4 urn'); expect(offerSaid(o)).toContain('a=simulcast:send c;b;a');
  });
  it('the voice in the whole band, ready for losses, and silence not sent', () => {
    for (const a of ['a=rtpmap:111 opus/48000/2\r\na=fmtp:111 minptime=20;useinbandfec=0\r\n', 'a=rtpmap:111 opus/48000/2\r\n']) { const o = voiceIn(a); expect(o.match(/a=fmtp:111/g)).toHaveLength(1); expect(o).toMatch(/useinbandfec=1/); expect(o).toMatch(/usedtx=1/); expect(o).toMatch(/maxaveragebitrate=64000/); }
  });
});

describe('the two connections with the server', () => {
  const room = async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] }); Pc.all = []; const s = server(); const f = frames(); const tracks: string[] = []; const lost = vi.fn();
    const r = new SfuRoom({ api: s.api, frames: f as any, iceServers: [], makeConnection: () => new Pc() as any, blank: () => new Track('video', 'black') as any, silence: () => new Track('audio', 'silence') as any, onTrack: (id, kind, t) => tracks.push(`${id} ${kind} ${t ? 'on' : 'off'}`), onLost: lost });
    const p = r.open(); await settle(); await p; s.asked.length = 0; return { r, s, f, tracks, lost };
  };
  const want = (o: Record<string, Wish>) => new Map(Object.entries(o)); const ana: Wish = { session: 'ana_session', camera: 'a', screen: null };

  it('sends silence and black until the browser has shown that it passes the stream through the worker', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] }); Pc.all = []; const s = server(); const f = frames(); const goes: Record<string, (v: boolean) => void> = {}; f.flowing = vi.fn((kind: string) => new Promise<boolean>((r) => { goes[kind] = r; })) as any;
    const r = new SfuRoom({ api: s.api, frames: f as any, iceServers: [], makeConnection: () => new Pc() as any, blank: () => new Track('video', 'black') as any, silence: () => new Track('audio', 'silence') as any, onTrack: () => {}, onLost: () => {} });
    const p = r.open(); const end = p.catch((e) => e); await r.put('audio', new Track('audio', 'microphone') as any); await r.put('video', new Track('video', 'camera') as any); await settle();
    const names = () => Pc.all.find((x) => x.transceivers.length)!.transceivers.map((t) => t.sender.track.name); expect(names()).toEqual(['silence', 'black', 'black']);
    goes.audio(true); await settle(); expect(names()).toEqual(['microphone', 'black', 'black']); goes.video(false); await settle(); expect(names()).toEqual(['microphone', 'black', 'black']); expect(await end).toBe(r.session);
    const q = new SfuRoom({ api: s.api, frames: { ...f, flowing: async () => false } as any, iceServers: [], makeConnection: () => new Pc() as any, blank: () => new Track('video', 'black') as any, silence: () => new Track('audio', 'silence') as any, onTrack: () => {}, onLost: () => {} });
    const bad = q.open().catch((e) => String(e)); await settle(); expect(await bad).toMatch(/does not go through the worker/); vi.useRealTimers();
  });

  it('offers its sizes from the smallest to the largest, and makes only those that are asked for', async () => {
    const { r } = await room(); const cam = Pc.all.find((x) => x.transceivers.length)!.transceivers[1].sender; expect(cam.encodings.map((e: any) => e.rid)).toEqual(['c', 'b', 'a']);
    const on = () => cam.encodings.filter((e: any) => e.active).map((e: any) => e.rid); expect(on()).toEqual(['c']);
    r.ask({ layers: new Set(['a', 'b', 'c']), screen: false, level: 'full', camera: true, voice: 'full' }); await settle(); expect(on()).toEqual(['c', 'b', 'a']); r.ask({ layers: new Set(['c', 'b']), screen: false, level: 'full', camera: true, voice: 'full' }); await settle(); expect(on()).toEqual(['c', 'b']); vi.useRealTimers();
  });

  it('asks for what is wanted, in one exchange; changes sizes without one; and closes what is not wanted', async () => {
    const { r, s, tracks } = await room(); r.want(want({ ana, bea: { session: 'bea_session', camera: 'c', screen: 'a' } })); await settle();
    expect(s.asked).toEqual(['pull ana_session.a,ana_session.va,bea_session.a,bea_session.vc,bea_session.sa', 'answer']); expect(tracks).toEqual(['ana audio on', 'ana video on', 'bea audio on', 'bea video on', 'bea screen on']);
    s.asked.length = 0; r.want(want({ ana: { ...ana, camera: 'b' }, bea: { session: 'bea_session', camera: 'c', screen: null } })); await settle(); expect(s.asked).toEqual(['close 4', 'layer 1b']);
    s.asked.length = 0; r.want(want({ ana: { ...ana, camera: 'b' } })); await settle(); expect(s.asked).toEqual(['close 2,3']); s.asked.length = 0; r.want(want({ ana: { ...ana, camera: 'b' } })); await settle(); expect(s.asked).toEqual([]); vi.useRealTimers();
  });

  it('somebody who is only just arriving is asked for again, and the others do not wait', async () => {
    const { r, s, tracks } = await room(); s.missing.add('ana_session.a'); r.want(want({ ana: { ...ana, camera: null }, bea: { session: 'bea_session', camera: null, screen: null } })); await settle(); expect(tracks).toEqual(['bea audio on']);
    await settle(160); s.missing.clear(); await settle(320); expect(tracks).toEqual(['bea audio on', 'ana audio on']); vi.useRealTimers();
  });

  it('somebody who changed network is asked for where they are now', async () => {
    const { r, s } = await room(); r.want(want({ ana })); await settle(); s.asked.length = 0; r.want(want({ ana: { ...ana, session: 'ana_new_place' } })); await settle(); expect(s.asked).toEqual(['close 0,1', 'pull ana_new_place.a,ana_new_place.va', 'answer']); vi.useRealTimers();
  });

  it('a server that does not answer cuts nothing, and one that refuses three times has the connection made again, only for what comes', async () => {
    const { r, s, lost } = await room(); const nobody = () => new SfuError(502, 'unreachable'); const no = () => new SfuError(502, 'renegotiation_pending'); const conns = Pc.all.length;
    s.fail.pull = Array.from({ length: 6 }, nobody); r.want(want({ ana })); await settle(30_000); expect(Pc.all.length).toBe(conns); expect(s.asked.at(-1)).toBe('answer');
    s.fail.pull = [no(), no(), no()]; s.asked.length = 0; r.want(want({ ana, bea: { session: 'bea_session', camera: null, screen: null } })); await settle(8_000);
    expect(Pc.all.length).toBe(conns + 1); expect(s.asked).toContain('open'); expect(s.asked).not.toContain('publish'); expect(s.asked.at(-2)).toBe('pull ana_session.a,ana_session.va,bea_session.a'); expect(lost).not.toHaveBeenCalled(); vi.useRealTimers();
  });

  it('a ticket that is no longer good is changed for another; a server that was taken away is not asked without end', async () => {
    const { r, s, lost } = await room(); const conns = Pc.all.length; s.fail.pull = [new SfuError(403, 'not_yours')]; r.want(want({ ana })); await settle(200); expect(Pc.all.length).toBe(conns + 1); expect(s.asked.at(-1)).toBe('answer'); expect(lost).not.toHaveBeenCalled();
    s.fail.pull = [new SfuError(503, 'off')]; s.fail.open = [new SfuError(503, 'off')]; r.want(want({ ana, bea: { session: 'bea_session', camera: null, screen: null } })); await settle(200); expect(lost).toHaveBeenCalledTimes(1); s.asked.length = 0; await settle(30_000); expect(s.asked).toEqual([]); vi.useRealTimers();
  });

  it('nothing is asked of the server once the call is over', async () => {
    const { r, s } = await room(); s.missing.add('ana_session.a'); r.want(want({ ana })); await settle(); r.close(); s.asked.length = 0; await settle(60_000); expect(s.asked).toEqual([]); expect(Pc.all.every((p) => p.closed)).toBe(true); vi.useRealTimers();
  });
});

describe('a call of several through the server', { timeout: 30_000 }, () => {
  /** Devices that hear each other as the group does: everybody hears everything, in the same order. */
  async function call(names: string[]) {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] }); Pc.all = []; const people = new Map<string, { roster: GroupCallRoster; side: CloudSide; f: ReturnType<typeof frames>; in: boolean; giveUp: any; s: ReturnType<typeof server> }>(); const posts: Array<{ t: string; size: number }> = [];
    const hear = (sig: GroupCallSignal) => { const text = encodeGroupCallSignal(sig); posts.push({ t: sig.t, size: text.length }); for (const p of people.values()) { if (!p.in) continue; const got = parseGroupCallSignal(text, sig.from)!; const { roster, effects } = hearSignal(p.roster, got, Date.now()); p.roster = roster; for (const e of effects) p.side.run(e); } };
    const join = async (name: string) => {
      const inbox = Buffer.from(name).toString('hex').padEnd(64, '0'); const dev = Buffer.from(`${name}${people.size}`).toString('hex').padEnd(12, 'a').slice(0, 12); const roster = { ...newRoster('0123456789abcdef', inbox, dev), cloud: true }; const f = frames(); const s = server(); const giveUp = vi.fn();
      const making = CloudSide.start({ parts: { api: s.api, frames: f as any, blank: () => new Track('video') as any, silence: () => new Track('audio') as any }, call: roster.call, me: roster.self, iceServers: [], makeConnection: () => new Pc() as any, send: async (sig) => { hear(sig); return true; }, onChange: () => {}, onHeard: () => {}, askAgain: () => {}, giveUp });
      let side: CloudSide | null = null; void making.then((x) => { side = x; }); for (let i = 0; i < 40 && !side; i++) await settle(10); side = await making; people.set(name, { roster, side, f, in: true, giveUp, s }); hear(joinSignal(roster, side.place)); await settle(400);
    };
    for (const n of names) await join(n);
    const leave = async (name: string) => { const p = people.get(name)!; p.in = false; hear(leaveSignal(p.roster)); p.side.close(); await settle(); };
    /** Whether `a` can open what `b` closes now. */
    const opens = (a: string, b: string) => { const mine = people.get(b)!.f.closing.at(-1); return !!people.get(a)!.f.opening[people.get(b)!.roster.self.key]?.some((k) => k.epoch === mine.epoch && Buffer.from(k.secret).equals(Buffer.from(mine.secret))); };
    return { people, posts, join, leave, opens, hear };
  }
  /** Four seconds of our clock, as before, each step with time for the cipher; then up to ten real seconds with our clock stopped. */
  const real = async (f: () => boolean) => {
    for (let i = 0; i < 80 && !f(); i++) { await settle(50); await breathe(2); }
    for (const until = performance.now() + 10_000; !f() && performance.now() < until;) { await settle(); await breathe(10); }
    return f();
  };

  it('everybody ends with the secret of everybody, and with few posts', async () => {
    const c = await call(['ana', 'bea', 'cid']); const all = ['ana', 'bea', 'cid'];
    // Who was in follows by steps what came later, so what they hold is of a turn before: it is the worker that takes it on.
    expect(await real(() => all.every((a) => all.every((b) => a === b || !!c.people.get(a)!.f.opening[c.people.get(b)!.roster.self.key]?.length)))).toBe(true);
    expect(c.opens('cid', 'ana') && c.opens('cid', 'bea')).toBe(true); expect(c.posts.map((p) => p.t).filter((t) => t === 'here')).toHaveLength(3); expect(Math.max(...c.posts.map((p) => p.size))).toBeLessThan(2_500); vi.useRealTimers();
  });

  it('who leaves does not have the secret that the others close with afterwards', async () => {
    const c = await call(['ana', 'bea', 'cid']); const all = ['ana', 'bea', 'cid']; expect(await real(() => all.every((a) => all.every((b) => a === b || !!c.people.get(a)!.f.opening[c.people.get(b)!.roster.self.key]?.length)))).toBe(true);
    const had = { ...c.people.get('cid')!.f.opening }; const before = c.people.get('ana')!.f.closing.at(-1); await c.leave('cid');
    expect(await real(() => c.people.get('ana')!.f.closing.at(-1).epoch > before.epoch && c.opens('bea', 'ana') && c.opens('ana', 'bea'))).toBe(true);
    const { stepOn } = await import('@/lib/calls/sfu/keys'); const now = Buffer.from(c.people.get('ana')!.f.closing.at(-1).secret);
    for (const k of had[c.people.get('ana')!.roster.self.key]) { let s: Uint8Array = k.secret; for (let i = 0; i < 6; i++) { expect(Buffer.from(s).equals(now)).toBe(false); s = await stepOn(s); } } vi.useRealTimers();
  });

  it('a connection that is over is opened again, in a browser that refuses to say how it is', async () => {
    const c = await call(['ana', 'bea']); const ana = c.people.get('ana')!; const before = ana.side.place!.s; const mine = Pc.all.filter((p) => p.transceivers.length)[0]; mine.close(); mine.getStats = async () => { throw new Error('closed'); };
    await ana.side.tick(); expect(await real(() => ana.side.place?.s !== before && !!ana.side.place)).toBe(true); expect(await real(() => c.posts.some((p) => p.t === 'move'))).toBe(true); vi.useRealTimers();
  });

  it('somebody put out of the group is dropped, and whoever has an older app is called one with one', async () => {
    const c = await call(['ana', 'bea']); const ana = c.people.get('ana')!; const out = applyMembers(ana.roster, [ana.roster.self.inbox]); expect(out.effects).toEqual([{ kind: 'drop', key: c.people.get('bea')!.roster.self.key }]);
    const old = newRoster(ana.roster.call, 'dd'.repeat(32), 'dddddddddddd'); const { effects, roster } = hearSignal(ana.roster, parseGroupCallSignal(encodeGroupCallSignal(joinSignal(old)), old.self.inbox)!, 1); expect(effects.some((e) => e.kind === 'offer' || e.kind === 'send')).toBe(true); expect(effects.some((e) => e.kind === 'meet')).toBe(false); expect(roster.peers[old.self.key].s).toBeUndefined();
    // And they, who do not know the server, are not told of anything else by our signals.
    const heard = hearSignal(old, parseGroupCallSignal(encodeGroupCallSignal(joinSignal(ana.roster, ana.side.place)), ana.roster.self.inbox)!, 1); expect(heard.effects.some((e) => e.kind === 'meet')).toBe(false); expect(heard.effects.length).toBeGreaterThan(0); vi.useRealTimers();
  });
});
