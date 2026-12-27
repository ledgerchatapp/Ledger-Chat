/**
 * Designs 163 (group call) and 172 (group call on a computer), wave 105, 27 Dec 2026. Ficha
 * docs/plan/fichas/163-llamada-de-grupo.md, approved by the operator's delegation
 * (docs/plan/DECISIONES_2026-12-27.md): a WebRTC mesh through the relay, the signal through the
 * group's own XMTP conversation, no media server, no room on our server, no cap written.
 *
 * What is proved here: a signal in someone else's name is dropped; each pair is connected once, by
 * the smaller key; a second device of the same person takes the first one's place; whoever leaves
 * the group leaves its call; a device whose network came back connects again; leaving does not end
 * the call for the others; «Call in progress» follows joins, beats and leaves and goes stale; the
 * word «is speaking» does not flicker; the connection always goes through the relay and nothing is
 * posted without one; the screens, the dictionaries, the harness and the map rows.
 */
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  GROUP_CALL_SIGNAL,
  GROUP_CALL_STALE_MS,
  GROUP_CALL_PEER_SILENT_MS,
  SPEAKER_HOLD_MS,
  applyMembers,
  encodeGroupCallSignal,
  expireSilent,
  fitsInPost,
  hearSignal,
  isAnnouncer,
  joinSignal,
  keyOf,
  newRoster,
  noteOngoing,
  offersTo,
  ongoingNow,
  parseGroupCallSignal,
  pickSpeaker,
  tileColumns,
  type GroupCallEffect,
  type GroupCallRoster,
  type GroupCallSignal,
  relayOnlySdp,
} from '@/lib/calls/group-call';
import { GroupCallSession, hasRelay, type GroupCallView } from '@/lib/calls/group-call-session';
import { hearGroupCallHistory, hearGroupCallPost, ongoingGroupCall, onGroupCallSignal, resetGroupCallBus } from '@/lib/calls/group-call-bus';
import { GroupCallBanner, GroupCallScreen, type GroupCallTile } from '@/components/chat/call/GroupCallScreen';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const code = (p: string) => read(p).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');

const A = 'a1'.repeat(32);
const B = 'b2'.repeat(32);
const C = 'c3'.repeat(32);
const CALL = '0123456789abcdef';
const DA = 'aaaaaaaaaaaa';
const DB = 'bbbbbbbbbbbb';
const DC = 'cccccccccccc';
const sdp = 'v=0\r\no=- 1 2 IN IP4 127.0.0.1\r\n';

describe('the signal', () => {
  it('is hidden by every client: it starts with __SIGNAL_, which isSystemSignal already skips', () => {
    expect(GROUP_CALL_SIGNAL.startsWith('__SIGNAL_')).toBe(true);
    expect(code('components/terminal/LedgerChatV2.tsx')).toMatch(/content\.startsWith\('__SIGNAL_'\) \|\|/);
  });

  it('round-trips, and only what the sender can claim', () => {
    const sigs: GroupCallSignal[] = [
      { t: 'join', call: CALL, from: A, dev: DA },
      { t: 'here', call: CALL, from: A, dev: DA, to: keyOf(B, DB) },
      { t: 'beat', call: CALL, from: A, dev: DA, people: [A, B] },
      { t: 'leave', call: CALL, from: A, dev: DA },
      { t: 'offer', call: CALL, from: A, dev: DA, to: keyOf(B, DB), sdp },
      { t: 'answer', call: CALL, from: A, dev: DA, to: keyOf(B, DB), sdp },
    ];
    for (const s of sigs) expect(parseGroupCallSignal(encodeGroupCallSignal(s), A.toUpperCase())).toEqual(s);
  });

  it('drops a signal in someone else name, and anything malformed', () => {
    const join = encodeGroupCallSignal({ t: 'join', call: CALL, from: A, dev: DA });
    expect(parseGroupCallSignal(join, B)).toBeNull();
    expect(parseGroupCallSignal(join, '')).toBeNull();
    expect(parseGroupCallSignal('hello', A)).toBeNull();
    expect(parseGroupCallSignal(42, A)).toBeNull();
    expect(parseGroupCallSignal(GROUP_CALL_SIGNAL + '{bad', A)).toBeNull();
    expect(parseGroupCallSignal(GROUP_CALL_SIGNAL + '[]', A)).toBeNull();
    expect(parseGroupCallSignal(GROUP_CALL_SIGNAL + JSON.stringify({ t: 'join', call: 'short', from: A, dev: DA }), A)).toBeNull();
    expect(parseGroupCallSignal(GROUP_CALL_SIGNAL + JSON.stringify({ t: 'join', call: CALL, from: A, dev: 'x' }), A)).toBeNull();
    expect(parseGroupCallSignal(GROUP_CALL_SIGNAL + JSON.stringify({ t: 'ring', call: CALL, from: A, dev: DA }), A)).toBeNull();
    expect(parseGroupCallSignal(GROUP_CALL_SIGNAL + JSON.stringify({ t: 'offer', call: CALL, from: A, dev: DA, to: keyOf(B, DB), sdp: 'nope' }), A)).toBeNull();
    expect(parseGroupCallSignal(GROUP_CALL_SIGNAL + JSON.stringify({ t: 'here', call: CALL, from: A, dev: DA, to: 'someone' }), A)).toBeNull();
    expect(parseGroupCallSignal(GROUP_CALL_SIGNAL + JSON.stringify({ t: 'beat', call: CALL, from: A, dev: DA, people: [] }), A)).toBeNull();
    expect(parseGroupCallSignal(GROUP_CALL_SIGNAL + JSON.stringify({ t: 'beat', call: CALL, from: A, dev: DA, people: Array(65).fill(A) }), A)).toBeNull();
    expect(parseGroupCallSignal(GROUP_CALL_SIGNAL + JSON.stringify({ t: 'beat', call: CALL, from: A, dev: DA, people: ['<script>'] }), A)).toBeNull();
  });

  it('an offer too long for one group post is not sent (XMTP refuses posts above 10 000 characters)', () => {
    expect(fitsInPost({ t: 'offer', call: CALL, from: A, dev: DA, to: keyOf(B, DB), sdp })).toBe(true);
    expect(fitsInPost({ t: 'offer', call: CALL, from: A, dev: DA, to: keyOf(B, DB), sdp: 'v=0' + 'x'.repeat(9_600) })).toBe(false);
    expect(parseGroupCallSignal(GROUP_CALL_SIGNAL + 'x'.repeat(9_600), A)).toBeNull();
  });
});

/** Every device hears every post of the group (as XMTP delivers it), until nothing new is said. */
function simulate(devices: GroupCallRoster[], first: GroupCallSignal[]) {
  const offers: Array<[string, string]> = [];
  const ended: Record<string, string> = {};
  let queue = [...first];
  const rosters = new Map(devices.map((r) => [r.self.key, r]));
  for (let round = 0; queue.length && round < 50; round++) {
    const next: GroupCallSignal[] = [];
    for (const sig of queue) {
      for (const [key, r] of rosters) {
        if (ended[key]) continue;
        const { roster, effects } = hearSignal(r, sig, 1000);
        rosters.set(key, roster);
        for (const e of effects) {
          if (e.kind === 'send') next.push(e.signal);
          if (e.kind === 'offer') {
            offers.push([key, e.to]);
            next.push({ t: 'offer', call: r.call, from: r.self.inbox, dev: r.self.dev, to: e.to, sdp });
          }
          if (e.kind === 'answer') next.push({ t: 'answer', call: r.call, from: r.self.inbox, dev: r.self.dev, to: e.from, sdp });
          if (e.kind === 'end') ended[key] = e.reason;
        }
      }
    }
    queue = next;
  }
  return { offers, ended, rosters };
}

describe('the mesh', () => {
  it('connects each pair once, opened by the smaller key, whoever joins first', () => {
    for (const order of [[A, B, C], [C, B, A], [B, C, A]]) {
      const devs = order.map((inbox) => newRoster(CALL, inbox, inbox === A ? DA : inbox === B ? DB : DC));
      const offers: Array<[string, string]> = [];
      let live: GroupCallRoster[] = [];
      let rosters = new Map<string, GroupCallRoster>();
      for (const d of devs) {
        live = [...live.map((r) => rosters.get(r.self.key) ?? r), d];
        const run = simulate(live, [joinSignal(d)]);
        offers.push(...run.offers);
        rosters = run.rosters;
      }
      const pairs = offers.map(([a, b]) => [a, b].sort().join('|'));
      expect(new Set(pairs).size).toBe(3);
      expect(pairs.length).toBe(3);
      for (const [from, to] of offers) expect(from < to).toBe(true);
      for (const r of rosters.values()) expect(Object.keys(r.peers).length).toBe(2);
    }
  });

  it('an offer from the side that should not offer, for someone else or of another call changes nothing', () => {
    const b = newRoster(CALL, B, DB);
    const fromC = { t: 'offer', call: CALL, from: C, dev: DC, to: b.self.key, sdp } as const;
    expect(offersTo(b.self.key, keyOf(C, DC))).toBe(true);
    expect(hearSignal(b, fromC, 1).effects).toEqual([]);
    const a = newRoster(CALL, A, DA);
    expect(hearSignal(b, { t: 'offer', call: CALL, from: A, dev: DA, to: keyOf(C, DC), sdp }, 1).effects).toEqual([]);
    expect(hearSignal(b, { t: 'join', call: 'fedcba9876543210', from: A, dev: DA }, 1).effects).toEqual([]);
    expect(hearSignal(b, { t: 'answer', call: CALL, from: A, dev: DA, to: b.self.key, sdp }, 1).effects).toEqual([]);
    expect(hearSignal(a, joinSignal(a), 1).effects).toEqual([]);
  });

  it('a second device of the same person takes the first one place', () => {
    let a = newRoster(CALL, A, DA);
    a = hearSignal(a, { t: 'join', call: CALL, from: B, dev: DB }, 1).roster;
    const again = hearSignal(a, { t: 'join', call: CALL, from: B, dev: 'b0b0b0b0b0b0' }, 2);
    expect(again.effects).toContainEqual({ kind: 'drop', key: keyOf(B, DB) });
    expect(Object.keys(again.roster.peers)).toEqual([keyOf(B, 'b0b0b0b0b0b0')]);
    // Yours: this device leaves, and says so.
    const mine = hearSignal(a, { t: 'join', call: CALL, from: A, dev: 'a0a0a0a0a0a0' }, 3).effects;
    expect(mine.map((e) => e.kind)).toEqual(['send', 'end']);
    expect(mine[0]).toMatchObject({ signal: { t: 'leave' } });
    expect(mine[1]).toEqual({ kind: 'end', reason: 'other-device' });
  });

  it('a device whose network came back joins again and is connected again', () => {
    let a = newRoster(CALL, A, DA);
    a = hearSignal(a, { t: 'join', call: CALL, from: B, dev: DB }, 1).roster;
    const back = hearSignal(a, { t: 'join', call: CALL, from: B, dev: DB }, 9).effects.map((e) => e.kind);
    expect(back).toEqual(['drop', 'send', 'offer']);
  });

  it('leaving takes one person away and nobody else', () => {
    let a = newRoster(CALL, A, DA);
    a = hearSignal(a, { t: 'join', call: CALL, from: B, dev: DB }, 1).roster;
    a = hearSignal(a, { t: 'join', call: CALL, from: C, dev: DC }, 1).roster;
    const left = hearSignal(a, { t: 'leave', call: CALL, from: B, dev: DB }, 2);
    expect(left.effects).toEqual([{ kind: 'drop', key: keyOf(B, DB) }]);
    expect(Object.keys(left.roster.peers)).toEqual([keyOf(C, DC)]);
  });

  it('whoever leaves the group leaves its call; an unknown member list changes nothing', () => {
    let a = newRoster(CALL, A, DA);
    a = hearSignal(a, { t: 'join', call: CALL, from: B, dev: DB }, 1).roster;
    a = hearSignal(a, { t: 'join', call: CALL, from: C, dev: DC }, 1).roster;
    expect(applyMembers(a, null).effects).toEqual([]);
    const out = applyMembers(a, [A.toUpperCase(), C]);
    expect(out.effects).toEqual([{ kind: 'drop', key: keyOf(B, DB) }]);
    expect(applyMembers(a, [B, C]).effects).toEqual([{ kind: 'end', reason: 'removed' }]);
  });

  it('someone silent for a minute leaves the call on this device', () => {
    let a = newRoster(CALL, A, DA);
    a = hearSignal(a, { t: 'join', call: CALL, from: B, dev: DB }, 0).roster;
    expect(expireSilent(a, GROUP_CALL_PEER_SILENT_MS).effects).toEqual([]);
    expect(expireSilent(a, GROUP_CALL_PEER_SILENT_MS + 1).effects).toEqual([{ kind: 'drop', key: keyOf(B, DB) }]);
  });

  it('one beat a minute for the whole call: only the smallest key beats', () => {
    let a = newRoster(CALL, A, DA);
    let b = newRoster(CALL, B, DB);
    expect(isAnnouncer(b)).toBe(true); // alone
    a = hearSignal(a, joinSignal(b), 1).roster;
    b = hearSignal(b, joinSignal(a), 1).roster;
    expect(isAnnouncer(a)).toBe(true);
    expect(isAnnouncer(b)).toBe(false);
  });
});

describe('«Call in progress» in the group', () => {
  const s = (sig: Partial<GroupCallSignal> & { t: GroupCallSignal['t'] }) => ({ call: CALL, from: A, dev: DA, ...sig }) as GroupCallSignal;
  it('follows joins, beats and leaves, and goes when the last person leaves', () => {
    let o = noteOngoing(null, s({ t: 'join' }), 1_000);
    o = noteOngoing(o, s({ t: 'join', from: B, dev: DB }), 2_000);
    expect(o?.people.sort()).toEqual([A, B].sort());
    o = noteOngoing(o, s({ t: 'beat', people: [A, B, C] }), 3_000);
    expect(o?.people.length).toBe(3);
    o = noteOngoing(o, s({ t: 'leave', from: C, dev: DC }), 4_000);
    o = noteOngoing(o, s({ t: 'leave', from: B, dev: DB }), 5_000);
    expect(o?.people).toEqual([A]);
    expect(noteOngoing(o, s({ t: 'leave' }), 6_000)).toBeNull();
  });

  it('goes stale without a beat, and an older signal of another call does not replace a newer one', () => {
    const o = noteOngoing(null, s({ t: 'join' }), 1_000);
    expect(ongoingNow(o, 1_000 + GROUP_CALL_STALE_MS)).not.toBeNull();
    expect(ongoingNow(o, 1_001 + GROUP_CALL_STALE_MS)).toBeNull();
    const other = noteOngoing(o, { t: 'join', call: 'fedcba9876543210', from: B, dev: DB }, 500);
    expect(other?.call).toBe(CALL);
    const newer = noteOngoing(o, { t: 'join', call: 'fedcba9876543210', from: B, dev: DB }, 2_000);
    expect(newer?.call).toBe('fedcba9876543210');
  });
});

describe('who is speaking', () => {
  it('the loudest above the level, held so the word does not flicker', () => {
    let sp = pickSpeaker({ a: 0.2, b: 0.1 }, { key: null, since: 0 }, 0);
    expect(sp.key).toBe('a');
    sp = pickSpeaker({ a: 0.01, b: 0.3 }, sp, SPEAKER_HOLD_MS - 1);
    expect(sp.key).toBe('a');
    sp = pickSpeaker({ a: 0.01, b: 0.3 }, sp, SPEAKER_HOLD_MS + 1);
    expect(sp.key).toBe('b');
    expect(pickSpeaker({ a: 0.001, b: NaN }, { key: null, since: 0 }, 5).key).toBeNull();
    expect(pickSpeaker({}, { key: 'b', since: 0 }, SPEAKER_HOLD_MS * 2).key).toBeNull();
  });
  it('two columns up to four people, as the boards', () => {
    expect([1, 2, 3, 4, 5, 9].map(tileColumns)).toEqual([1, 2, 2, 2, 3, 3]);
  });
});

// ── The session, with fake connections ───────────────────────────────────────────────────────

class FakeTrack {
  enabled = true;
  readyState = 'live';
  stopped = false;
  constructor(readonly kind: 'audio' | 'video') {}
  stop() { this.stopped = true; this.readyState = 'ended'; }
}
class FakeStream {
  id = 'local';
  constructor(public tracks: FakeTrack[]) {}
  getTracks() { return this.tracks; }
  getAudioTracks() { return this.tracks.filter((t) => t.kind === 'audio'); }
  getVideoTracks() { return this.tracks.filter((t) => t.kind === 'video'); }
  addTrack(t: FakeTrack) { this.tracks.push(t); }
  removeTrack(t: FakeTrack) { this.tracks = this.tracks.filter((x) => x !== t); }
}
const configs: RTCConfiguration[] = [];
class FakePc {
  iceGatheringState = 'complete';
  signalingState = 'stable';
  connectionState = 'new';
  localDescription: { sdp: string } | null = null;
  transceivers: Array<{ receiver: { track: { kind: string } }; sender: { replaceTrack: (t: unknown) => Promise<void> }; direction: string }> = [];
  closed = false;
  ontrack: unknown = null; ondatachannel: unknown = null; onconnectionstatechange: unknown = null;
  constructor(config: RTCConfiguration) { configs.push(config); }
  createDataChannel() { return { readyState: 'connecting', send() {}, close() {} }; }
  addTransceiver(kind: unknown) {
    const k = typeof kind === 'string' ? kind : (kind as FakeTrack).kind;
    this.transceivers.push({ receiver: { track: { kind: k } }, sender: { replaceTrack: async () => {} }, direction: 'sendrecv' });
  }
  getTransceivers() { return this.transceivers; }
  async createOffer() { return { type: 'offer', sdp: sdp + 'a=offer\r\n' }; }
  async createAnswer() { return { type: 'answer', sdp: sdp + 'a=answer\r\n' }; }
  async setLocalDescription(d: { type: string; sdp: string }) { this.localDescription = d; this.signalingState = d.type === 'offer' ? 'have-local-offer' : 'stable'; }
  async setRemoteDescription(d: { type: string }) {
    if (d.type === 'offer') this.transceivers.push(
      { receiver: { track: { kind: 'audio' } }, sender: { replaceTrack: async () => {} }, direction: 'recvonly' },
      { receiver: { track: { kind: 'video' } }, sender: { replaceTrack: async () => {} }, direction: 'recvonly' },
    );
    this.signalingState = 'stable';
  }
  close() { this.closed = true; }
}

const RELAY: RTCIceServer[] = [{ urls: ['turn:relay.example:3478?transport=udp'], username: 'u', credential: 'c' }];
const tick = () => new Promise((r) => setTimeout(r, 0));

function session(opts: { ice?: RTCIceServer[]; media?: 'audio' | 'video'; deny?: Array<'audio' | 'video'> } = {}) {
  const posts: GroupCallSignal[] = [];
  const views: GroupCallView[] = [];
  const pcs: FakePc[] = [];
  const streams: FakeStream[] = [];
  let n = 0;
  const s = new GroupCallSession({
    groupId: 'group-1',
    selfInbox: A,
    post: async (c) => { posts.push(parseGroupCallSignal(c, A)!); return 'id'; },
    readMembers: async () => [A, B],
    iceServers: async () => opts.ice ?? RELAY,
    getMedia: async (c) => {
      if (c.video && opts.deny?.includes('video')) throw new Error('NotAllowedError');
      if (c.audio && opts.deny?.includes('audio')) throw new Error('NotAllowedError');
      const st = new FakeStream([...(c.audio ? [new FakeTrack('audio')] : []), ...(c.video ? [new FakeTrack('video')] : [])]);
      streams.push(st);
      return st as unknown as MediaStream;
    },
    makeConnection: (config) => { const pc = new FakePc(config); pcs.push(pc); return pc as unknown as RTCPeerConnection; },
    onChange: (v) => views.push(v),
    bytes: (k) => new Uint8Array(k).map(() => (n++ * 37) & 0xff),
    setTimer: () => 0,
    clearTimer: () => {},
    later: (fn) => { fn(); return 0; },
  }, opts.media ?? 'audio', CALL);
  return { s, posts, views, pcs, streams };
}

describe('the session', () => {
  it('without a relay it does not start, and nothing is posted', async () => {
    const { s, posts, views } = session({ ice: [{ urls: 'stun:stun.example:3478' }] });
    await s.start();
    expect(posts).toEqual([]);
    expect(views.at(-1)).toMatchObject({ phase: 'ended', end: 'no-relay' });
    expect(hasRelay(RELAY)).toBe(true);
    expect(hasRelay([{ urls: 'turns:relay.example:443' }])).toBe(true);
    expect(hasRelay([])).toBe(false);
  });

  it('says «I am in», answers a newcomer and opens the connection through the relay only', async () => {
    const { s, posts, pcs } = session();
    await s.start();
    expect(posts.map((p) => p.t)).toEqual(['join']);
    expect(posts[0]).toMatchObject({ call: CALL, from: A });
    s.hear({ t: 'join', call: CALL, from: B, dev: DB });
    await tick(); await tick(); await tick();
    expect(posts.map((p) => p.t)).toEqual(['join', 'here', 'offer']);
    expect(posts[2]).toMatchObject({ to: keyOf(B, DB) });
    expect(pcs.length).toBe(1);
    expect(configs.at(-1)).toMatchObject({ iceTransportPolicy: 'relay', iceServers: RELAY });
    // Their answer is applied to that connection.
    s.hear({ t: 'answer', call: CALL, from: B, dev: DB, to: s.key, sdp });
    await tick();
    expect(pcs[0].signalingState).toBe('stable');
  });

  it('answers an offer from a smaller key with its own tracks', async () => {
    const { s, posts, pcs } = session();
    await s.start();
    const small = '00'.repeat(32);
    s.hear({ t: 'offer', call: CALL, from: small, dev: DB, to: s.key, sdp });
    await tick(); await tick(); await tick();
    expect(posts.map((p) => p.t)).toEqual(['join', 'answer']);
    expect(pcs[0].transceivers.every((t) => t.direction === 'sendrecv')).toBe(true);
  });

  it('leaving says so once, closes every connection and turns the microphone off', async () => {
    const { s, posts, pcs, streams } = session();
    await s.start();
    s.hear({ t: 'join', call: CALL, from: B, dev: DB });
    await tick(); await tick(); await tick();
    await s.leave();
    await s.leave();
    expect(posts.filter((p) => p.t === 'leave').length).toBe(1);
    expect(pcs.every((pc) => pc.closed)).toBe(true);
    expect(streams[0].tracks.every((t) => t.stopped)).toBe(true);
    s.hear({ t: 'join', call: CALL, from: C, dev: DC });
    await tick();
    expect(posts.filter((p) => p.t === 'here').length).toBe(1);
  });

  it('without the camera it goes on with sound; without the microphone it still hears', async () => {
    const cam = session({ media: 'video', deny: ['video'] });
    await cam.s.start();
    expect(cam.views.at(-1)?.me).toMatchObject({ cam: false, camDenied: true, mic: true });
    const mic = session({ deny: ['audio'] });
    await mic.s.start();
    expect(mic.views.at(-1)?.me).toMatchObject({ mic: false, micDenied: true });
    expect(mic.posts.map((p) => p.t)).toEqual(['join']);
  });

  it('the microphone switch mutes the track; the camera off stops it', async () => {
    const { s, streams } = session({ media: 'video' });
    await s.start();
    s.setMic(false);
    expect(streams[0].getAudioTracks()[0].enabled).toBe(false);
    const video = streams[0].getVideoTracks()[0];
    await s.setCam(false);
    expect(video.stopped).toBe(true);
    expect(s.view().me.cam).toBe(false);
  });

  it('a camera allowed after you left goes off at once; leaving before the relay answers asks for nothing', async () => {
    const tracks: FakeTrack[] = [];
    let allow: () => void = () => {};
    let asked = 0;
    const make = (iceServers: () => Promise<RTCIceServer[]>) => new GroupCallSession({
      groupId: 'group-1', selfInbox: A, post: async () => 'id', readMembers: async () => [A], iceServers,
      getMedia: async (c) => {
        asked++;
        if (c.video) await new Promise<void>((r) => { allow = r; });
        const t = new FakeTrack(c.video ? 'video' : 'audio');
        tracks.push(t);
        return new FakeStream([t]) as unknown as MediaStream;
      },
      makeConnection: (config) => new FakePc(config) as unknown as RTCPeerConnection,
      onChange: () => {}, setTimer: () => 0, clearTimer: () => {},
    }, 'audio', CALL);
    const s = make(async () => RELAY);
    await s.start();
    const camera = s.setCam(true);
    await tick();
    await s.leave();
    allow();
    await camera;
    expect(tracks.map((t) => t.kind)).toEqual(['audio', 'video']);
    expect(tracks.every((t) => t.stopped)).toBe(true);

    asked = 0;
    let relay: (v: RTCIceServer[]) => void = () => {};
    const early = make(() => new Promise((r) => { relay = r; }));
    const starting = early.start();
    await early.leave();
    relay(RELAY);
    await starting;
    expect(asked).toBe(0);
    expect(early.view()).toMatchObject({ phase: 'ended', end: 'left' });
  });

  it('one person cannot make this device answer without end', async () => {
    const { s, posts, pcs } = session();
    await s.start();
    for (let i = 0; i < 100; i++) s.hear({ t: 'join', call: CALL, from: B, dev: i.toString(16).padStart(12, '0') });
    await tick(); await tick(); await tick();
    expect(posts.filter((p) => p.t === 'here').length).toBe(12);
    expect(pcs.length).toBeLessThanOrEqual(12);
    s.hear({ t: 'join', call: CALL, from: C, dev: DC });
    await tick();
    expect(posts.filter((p) => p.t === 'here').length).toBe(13);
  });

  it('an offer tells the group no address of this device, whatever the browser wrote', () => {
    const relay = 'a=candidate:3 1 udp 41885439 203.0.113.9 50000 typ relay raddr 198.51.100.7 rport 61000 generation 0';
    const v6 = 'a=candidate:4 1 udp 41885439 2001:db8::9 50001 typ relay raddr 2001:db8:1::7 rport 61001';
    const out = relayOnlySdp(['v=0', 'a=candidate:1 1 udp 2122260223 192.168.1.20 54321 typ host', 'a=candidate:2 1 udp 1686052607 198.51.100.7 61000 typ srflx raddr 192.168.1.20 rport 54321', relay, v6, 'a=end-of-candidates', ''].join('\r\n'));
    expect(out).not.toMatch(/192\.168|198\.51\.100|2001:db8:1::7|typ host|typ srflx/);
    expect(out).toContain('203.0.113.9 50000 typ relay raddr 0.0.0.0 rport 0 generation 0');
    expect(out).toContain('2001:db8::9 50001 typ relay raddr :: rport 0');
    expect(out.startsWith('v=0\r\n')).toBe(true);
    expect(out.endsWith('a=end-of-candidates\r\n')).toBe(true);
    expect(code('lib/calls/group-call-session.ts').match(/sdp: relayOnlySdp\(/g)?.length).toBe(2);
  });
});

describe('the bus between the message stream and the call', () => {
  beforeEach(() => resetGroupCallBus());
  it('takes group-call signals (the stream then skips them) and leaves every other post alone', () => {
    const heard: string[] = [];
    const off = onGroupCallSignal((gid, sig) => heard.push(`${gid}:${sig.t}`));
    expect(hearGroupCallPost('G1', A, 'hola', 1)).toBe(false);
    expect(hearGroupCallPost('G1', B, encodeGroupCallSignal({ t: 'join', call: CALL, from: A, dev: DA }), 1)).toBe(false);
    expect(hearGroupCallPost('G1', A, encodeGroupCallSignal({ t: 'join', call: CALL, from: A, dev: DA }), Date.now())).toBe(true);
    expect(heard).toEqual(['g1:join']);
    expect(ongoingGroupCall('g1')?.people).toEqual([A]);
    off();
  });
  it('a group history shows a call that began while the app was closed, and never an old one', () => {
    const now = Date.now();
    hearGroupCallHistory('g2', [
      { senderInboxId: B, content: encodeGroupCallSignal({ t: 'join', call: CALL, from: B, dev: DB }), sentAt: now - 20_000 },
      { senderInboxId: B, content: 'not a signal', sentAt: now - 10_000 },
    ]);
    expect(ongoingGroupCall('g2', now)?.people).toEqual([B]);
    hearGroupCallHistory('g3', [{ senderInboxId: B, content: encodeGroupCallSignal({ t: 'join', call: CALL, from: B, dev: DB }), sentAt: now - GROUP_CALL_STALE_MS - 5 }]);
    expect(ongoingGroupCall('g3', now)).toBeNull();
  });
});

// ── The screens ──────────────────────────────────────────────────────────────────────────────

const echo = (text: string, vars?: Record<string, string | number>) => (vars ? text.replace(/\{(\w+)\}/g, (_, k) => String(vars[k])) : text);
const tiles: GroupCallTile[] = [
  { key: 'p', name: 'Pablo', address: '0x' + '11'.repeat(20), me: false, stream: null, mic: true, cam: false, link: 'connected' },
  { key: 'n', name: 'Nuria', address: '0x' + '22'.repeat(20), me: false, stream: null, mic: false, cam: false, link: 'connected' },
  { key: 'm', name: 'Marc', address: null, me: false, stream: null, mic: null, cam: null, link: 'connecting' },
  { key: 'y', name: 'You', address: '0x' + '33'.repeat(20), me: true, stream: null, mic: true, cam: false, link: 'connected' },
];
const noop = () => undefined;

describe('the screens (163 on a phone, 172 on a computer)', () => {
  it('draws the board: name, people and time, the mosaic, who speaks, the microphone off, three keys', () => {
    const html = renderToStaticMarkup(React.createElement(GroupCallScreen, {
      groupName: 'Estudio Arce', elapsed: 1930, tiles, speakerKey: 'p', mic: true, cam: false, micDenied: false, camDenied: false,
      onMic: noop, onCam: noop, onLeave: noop, onMinimize: noop, onClose: noop,
    }));
    expect(html.match(/<h1/g)?.length).toBe(1);
    expect(html).toContain('Estudio Arce');
    expect(html).toContain('4 people · 32:10');
    expect(html).toContain('Pablo is speaking');
    expect(html).toContain('Pablo · speaking');
    expect(html).toContain('Microphone off');
    expect(html).toContain('Connecting');
    expect(html.match(/data-testid="group-call-tile"/g)?.length).toBe(4);
    for (const l of ['Mute microphone', 'Turn camera on', 'Leave the call']) expect(html).toContain(`aria-label="${l}"`);
    expect(html).not.toMatch(/Add people|Speaker|Share screen/);
  });

  it('says why a call ended, and the line in the chat offers to join', () => {
    const html = renderToStaticMarkup(React.createElement(GroupCallScreen, {
      groupName: 'Estudio Arce', elapsed: 0, tiles: tiles.slice(3), speakerKey: null, mic: true, cam: false, micDenied: false, camDenied: false, end: 'no-relay',
      onMic: noop, onCam: noop, onLeave: noop, onMinimize: noop, onClose: noop,
    }));
    expect(html).toContain('none is available right now. Nothing was sent.');
    const line = renderToStaticMarkup(React.createElement(GroupCallBanner, { count: 3, inIt: false, onJoin: noop }));
    expect(line).toContain('Call in progress');
    expect(line).toContain('3 people');
    expect(line).toContain('Join');
  });

  it('every visible text goes through tr() and is in the four dictionaries', () => {
    const files = ['components/chat/call/GroupCallScreen.tsx', 'components/chat/call/GroupCallHost.tsx'];
    const keys = new Set<string>();
    for (const f of files) for (const m of code(f).matchAll(/tr\((['"])((?:(?!\1).)+)\1/g)) keys.add(m[2]);
    for (const m of code('components/chat/call/GroupCallScreen.tsx').matchAll(/^\s+'?[\w-]+'?: '([^']+)',$/gm)) keys.add(m[1]);
    expect(keys.size).toBeGreaterThan(20);
    for (const lang of ['es', 'de', 'ru', 'zh']) {
      // The base dictionary and its fragments (lib/i18n/fragments.ts): «Back to the chat» was already in one.
      const dir = `lib/i18n/messages/${lang}.d`;
      const dict = Object.assign(
        {},
        JSON.parse(read(`lib/i18n/messages/${lang}.json`)),
        ...fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(read(`${dir}/${f}`))),
      );
      for (const k of keys) expect(dict[k], `${lang}: ${k}`).toBeTruthy();
    }
    expect(echo('{name} is speaking', { name: 'Pablo' })).toBe('Pablo is speaking');
  });

  it('nothing depends on hover, pulses or loops, and the colours are tokens', () => {
    for (const f of ['components/chat/call/GroupCallScreen.tsx', 'components/chat/call/GroupCallHost.tsx', 'lib/calls/group-call.ts']) {
      expect(code(f), f).not.toMatch(/group-hover:|hover:|animate-|#25D366/i);
    }
    const css = read('components/chat/call/GroupCall.module.css').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|animation|transition|:hover/i);
    expect(css).toMatch(/var\(--ld-ink\)/);
  });
});

describe('wiring, harness and map', () => {
  it('LedgerChatV2 hands the signals to the call, offers the call in groups and mounts the host once', () => {
    const v2 = code('components/terminal/LedgerChatV2.tsx');
    expect(v2).toContain("if (route.kind === 'group' && hearGroupCallPost(route.groupId, msg.senderInboxId, content, sentAtNs)) continue;");
    expect(v2).toContain("activeGroup ? groupCallRef.current?.start(activePeer!, 'audio') : handleStartCall('audio')");
    expect(v2).toContain("activeGroup ? groupCallRef.current?.start(activePeer!, 'video') : handleStartCall('video')");
    expect(v2.match(/<GroupCallHost\b/g)?.length).toBe(1);
    // One call at a time: no call to one person while in a group call, and answering one leaves it.
    const start = v2.slice(v2.indexOf('const startCall = async'), v2.indexOf('const answerCall = async'));
    expect(start).toMatch(/if \(groupCallRef\.current\?\.inCall\(\)\) \{\s*toast\(tr\("You are already in a call\."\)\);\s*return;/);
    expect(v2.slice(v2.indexOf('const answerCall = async')).slice(0, 2_500)).toContain('groupCallRef.current?.leave();');
    expect(v2).toMatch(/<GroupCallLine client=\{client\} groupId=\{activePeer\}/);
  });

  it('no ring for the others, no route of ours, and the old room routes stay retired', () => {
    const src = ['lib/calls/group-call.ts', 'lib/calls/group-call-session.ts', 'lib/calls/group-call-client.ts', 'components/chat/call/GroupCallHost.tsx'].map(code).join('\n');
    expect(src).not.toMatch(/\/api\/call\/room|\/api\/call\/token|ringtone|playRing|Notification\(/);
    expect(code('lib/calls/group-call-session.ts')).toContain("iceTransportPolicy: 'relay'");
    expect(read('lib/security/retiredRoutes.ts')).toMatch(/\/api\/call\/room/);
  });

  it('the harness shows the call and the line, and the screenshots take them', () => {
    const hs = read('components/chat/e2e/GroupHarness.tsx');
    expect(hs).toContain("view === 'call'");
    expect(hs).toContain("view === 'call-line'");
    const shots = read('scripts/ui/screenshots.mjs');
    expect(shots).toContain("['harness-group-call', '/chat?e2e=group&view=call']");
    expect(shots).toContain("['harness-group-call-line', '/chat?e2e=group&view=call-line']");
  });

  it('the map says Integrado for 163 and 172, with the note in the component column', () => {
    const rows = read('docs/design/INTEGRATION_MAP.md').split('\n');
    for (const n of ['163', '172']) {
      const row = rows.find((r) => r.startsWith(`| ${n} |`));
      expect(row, n).toMatch(/ \| Integrado \|$/);
      expect(row).toContain('ola 105');
    }
    const pend = read('docs/design/PENDIENTE_2026-12-14.md').split('\n');
    for (const n of ['163', '172']) expect(pend.find((r) => r.startsWith(`| ${n} |`))).toContain('**Integrado** (ola 105)');
    expect(read('docs/plan/fichas/163-llamada-de-grupo.md')).toContain('ola 105');
  });
});

// Keep the effect type used, so a change to its shape shows here.
const _effect: GroupCallEffect = { kind: 'offer', to: keyOf(B, DB) };
void _effect;
