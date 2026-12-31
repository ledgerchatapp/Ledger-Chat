/**
 * Group calls, 27 Dec 2026: a shared screen, what goes out to each person, and a microphone that comes back.
 *
 * What is proved here: the whole of what one person sends does not grow with the number of people; nobody sends what
 * nobody looks at; a weak road loses the picture and never the voice; the screen takes the place of the camera without
 * negotiating again and the camera comes back; the picker opens inside the tap; leaving with the picker open leaves
 * nothing being captured; an app from before screens reads it as a picture; a headset that goes gives its place to the
 * next microphone. With real browsers: scripts/calls/group-engines.mjs.
 */
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { GroupCallSession, type GroupCallView, type SessionDeps } from '@/lib/calls/group-call-session';
import { encodeGroupCallSignal, keyOf, parseGroupCallSignal } from '@/lib/calls/group-call';
import { atFirst, pictureFor, quietOpus, tuneLink, voiceFor, type Want } from '@/lib/calls/group-send';
import { GroupCallScreen, openLarge, stageOf, type GroupCallTile } from '@/components/chat/call/GroupCallScreen';
import { screenShareSays } from '@/components/chat/call/GroupCallHost';

const A = 'a1'.repeat(32); const B = 'b2'.repeat(32); const C = 'c3'.repeat(32);
const CALL = '0123456789abcdef'; const DB = 'bbbbbbbbbbbb'; const DC = 'cccccccccccc';
const SDP = 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\na=rtpmap:111 opus/48000/2\r\na=fmtp:111 minptime=10;useinbandfec=1\r\n';
const flush = async () => { for (let i = 0; i < 12; i++) await new Promise((r) => setTimeout(r, 0)); };

describe('what goes out to each person', () => {
  const camera = (others: number, want: Want = 'big') => pictureFor({ others, want, level: 'full', screen: false })!;

  it('more people, smaller pictures: all of them together stay about the same', () => {
    for (let n = 2; n <= 12; n++) {
      const [before, now] = [camera(n - 1), camera(n)];
      expect(now.bitrate, `${n}`).toBeLessThanOrEqual(before.bitrate);
      expect(now.lines).toBeLessThanOrEqual(before.lines);
      expect(now.bitrate * n, `all for ${n}`).toBeLessThanOrEqual(1_300_000);
      expect(pictureFor({ others: n, want: 'big', level: 'full', screen: true })!.bitrate * n).toBeLessThanOrEqual(3_200_000);
    }
  });

  it('a shared screen keeps the lines its text needs, also on a weak road', () => {
    for (const others of [1, 3, 7, 12]) for (const level of ['full', 'light'] as const) {
      expect(pictureFor({ others, want: 'big', level, screen: true })!.lines).toBeGreaterThanOrEqual(720);
    }
  });

  it('nobody sends what nobody looks at, and a small tile gets a small picture', () => {
    expect(pictureFor({ others: 2, want: 'none', level: 'full', screen: false })).toBeNull();
    expect(pictureFor({ others: 2, want: 'none', level: 'full', screen: true })).toBeNull();
    expect(camera(2, 'small').lines).toBeLessThan(camera(2).lines);
  });

  it('on the worst road the picture stops and the voice goes on', () => {
    expect(pictureFor({ others: 2, want: 'big', level: 'voice', screen: false })).toBeNull();
    for (const others of [1, 3, 9]) for (const level of ['full', 'light', 'voice'] as const) expect(voiceFor(others, level)).toBeGreaterThanOrEqual(24_000);
  });

  it('a new connection starts with few lines and the whole bitrate', () => {
    expect(atFirst(camera(1))).toEqual({ ...camera(1), lines: 180 });
    expect(atFirst(null)).toBeNull();
  });

  it('asks the others not to send silence, once, and touches only the voice', () => {
    const out = quietOpus(SDP + 'm=video 9 X 96\r\na=rtpmap:96 VP8/90000\r\na=fmtp:96 x=1\r\n');
    expect(out).toContain('a=fmtp:111 minptime=10;useinbandfec=1;usedtx=1\r\n');
    expect(out).toContain('a=fmtp:96 x=1\r\n');
    expect(quietOpus(out)).toBe(out);
  });

  it('puts it on the connection; a browser that refuses keeps its own way', async () => {
    const asked: RTCRtpSendParameters[] = [];
    const sender = (kind: string, fails = false) => ({ track: { kind, getSettings: () => ({ width: 1920, height: 1080 }) }, getParameters: () => ({ encodings: [{}] }), setParameters: async (p: RTCRtpSendParameters) => { if (fails) throw new Error('no'); asked.push(p); } });
    const pc = (...s: unknown[]) => ({ getSenders: () => s }) as unknown as RTCPeerConnection;
    await tuneLink(pc(sender('audio'), sender('video')), { picture: { lines: 720, fps: 5, bitrate: 450_000 }, voice: 24_000, screen: true });
    expect(asked[0].encodings[0]).toMatchObject({ maxBitrate: 24_000, priority: 'high' });
    expect(asked[1]).toMatchObject({ degradationPreference: 'maintain-resolution', encodings: [{ active: true, maxFramerate: 5, maxBitrate: 450_000, scaleResolutionDownBy: 1.5 }] });
    await tuneLink(pc(sender('video')), { picture: null, voice: 24_000, screen: false });
    expect(asked[2].encodings[0].active).toBe(false);
    await expect(tuneLink(pc(sender('video', true)), { picture: null, voice: 1, screen: false })).resolves.toBeUndefined();
  });
});

// ── The session, with connections that remember what was put on them ──────────────────────────

class Track {
  enabled = true; readyState = 'live'; contentHint = ''; muted = false; private on = new Map<string, Array<() => void>>();
  constructor(readonly kind: 'audio' | 'video', readonly name: string) {}
  addEventListener(t: string, f: () => void) { this.on.set(t, [...(this.on.get(t) ?? []), f]); }
  removeEventListener() {}
  getSettings() { return { width: 1280, height: 720 }; }
  stop() { this.readyState = 'ended'; }
  /** The system ends it: unlike stop(), this is said. */
  end() { this.readyState = 'ended'; for (const f of this.on.get('ended') ?? []) f(); }
}
class Stream {
  constructor(public tracks: Track[]) {}
  getTracks() { return this.tracks; }
  getAudioTracks() { return this.tracks.filter((t) => t.kind === 'audio'); }
  getVideoTracks() { return this.tracks.filter((t) => t.kind === 'video'); }
  addTrack(t: Track) { this.tracks.push(t); }
  removeTrack(t: Track) { this.tracks = this.tracks.filter((x) => x !== t); }
}
class Pc {
  iceGatheringState = 'complete'; signalingState = 'stable'; connectionState = 'new'; localDescription: { sdp: string } | null = null;
  offers = 0; said: Array<Record<string, unknown>> = [];
  channel = { readyState: 'open', onopen: null as null | (() => void), onmessage: null as null | ((e: { data: string }) => void), send: (s: string) => { this.said.push(JSON.parse(s)); }, close() {} };
  tr: Array<{ receiver: { track: { kind: string } }; sender: { track: Track | null; params: { encodings: Array<Record<string, unknown>> }; replaceTrack: (t: Track | null) => Promise<void>; getParameters: () => unknown; setParameters: (p: { encodings: Array<Record<string, unknown>> }) => Promise<void> }; direction: string }> = [];
  onconnectionstatechange: null | (() => void) = null; ontrack = null; ondatachannel = null;
  createDataChannel() { return this.channel; }
  addTransceiver(k: string | Track) {
    const sender = { track: typeof k === 'string' ? null : k, params: { encodings: [{}] as Array<Record<string, unknown>> }, replaceTrack: async (t: Track | null) => { sender.track = t; }, getParameters: () => ({ encodings: [{ ...sender.params.encodings[0] }] }), setParameters: async (p: { encodings: Array<Record<string, unknown>> }) => { sender.params = p; } };
    this.tr.push({ receiver: { track: { kind: typeof k === 'string' ? k : k.kind } }, sender, direction: 'sendrecv' });
  }
  getTransceivers() { return this.tr; }
  getSenders() { return this.tr.map((t) => t.sender); }
  arrived = 0;
  async getStats() { this.arrived += this.talks ? 100 : 0; return new Map([['p', { type: 'candidate-pair', bytesReceived: this.arrived }]]); }
  talks = true;
  async createOffer() { this.offers += 1; return { type: 'offer', sdp: SDP }; }
  async createAnswer() { return { type: 'answer', sdp: SDP }; }
  async setLocalDescription(d: { sdp: string }) { this.localDescription = d; this.signalingState = 'have-local-offer'; }
  async setRemoteDescription() { this.signalingState = 'stable'; }
  close() {}
  get video() { return this.tr[1].sender; }
  connect() { this.connectionState = 'connected'; this.onconnectionstatechange?.(); this.channel.onopen?.(); }
  hear(o: unknown) { this.channel.onmessage?.({ data: JSON.stringify(o) }); }
}

async function call(o: Partial<SessionDeps> = {}, media: 'audio' | 'video' = 'video') {
  const pcs: Pc[] = []; const views: GroupCallView[] = []; const posts: string[] = []; const opened: Track[] = [];
  const s = new GroupCallSession({
    groupId: 'g', selfInbox: A, post: async (c) => { posts.push(c); }, readMembers: async () => [A, B, C],
    iceServers: async () => [{ urls: 'turn:relay.example', username: 'u', credential: 'c' }],
    getMedia: async (c) => { const t = [...(c.audio ? [new Track('audio', 'mic')] : []), ...(c.video ? [new Track('video', 'camera')] : [])]; opened.push(...t); return new Stream(t) as unknown as MediaStream; },
    makeConnection: () => { const pc = new Pc(); pcs.push(pc); return pc as unknown as RTCPeerConnection; },
    onChange: (v) => views.push(v), setTimer: () => 0, clearTimer: () => {}, later: (f) => { f(); return 0; },
    ...o,
  }, media, CALL);
  await s.start();
  const join = async (inbox: string, dev: string) => { s.hear({ t: 'join', call: CALL, from: inbox, dev }); await flush(); const pc = pcs.at(-1)!; pc.connect(); await flush(); return pc; };
  return { s, pcs, views, posts, opened, join, last: () => views.at(-1)! };
}
const screenOf = (t: Track) => async () => new Stream([t]) as unknown as MediaStream;

describe('a shared screen', () => {
  it('takes the place of the camera without negotiating again, says so, and the camera comes back', async () => {
    const screen = new Track('video', 'screen');
    const { s, join, last } = await call({ getScreen: screenOf(screen) });
    const pc = await join(B, DB);
    expect(pc.video.track?.name).toBe('camera');
    expect(await s.setScreen(true)).toBeNull(); await flush();
    expect(pc.video.track).toBe(screen);
    expect(screen.contentHint).toBe('detail');
    expect(pc.offers).toBe(1);
    expect(pc.said.at(-1)).toMatchObject({ screen: true, cam: true });
    expect(last().me.screen).toBe(true);
    await s.setScreen(false); await flush();
    expect(screen.readyState).toBe('ended');
    expect(pc.video.track?.name).toBe('camera');
    expect(pc.said.at(-1)).toMatchObject({ screen: false, cam: true });
  });

  it('the picker opens inside the tap, before anything is waited for', async () => {
    let asked = false;
    const { s } = await call({ getScreen: () => { asked = true; return new Promise(() => {}); } });
    void s.setScreen(true);
    expect(asked).toBe(true);
  });

  it('a second tap with the picker open does not open another; leaving with it open leaves nothing captured', async () => {
    const screen = new Track('video', 'screen'); let give: (m: MediaStream) => void = () => {}; let times = 0;
    const { s } = await call({ getScreen: () => { times += 1; return new Promise((r) => { give = r; }); } });
    const first = s.setScreen(true); await s.setScreen(true);
    expect(times).toBe(1);
    await s.leave();
    give(new Stream([screen]) as unknown as MediaStream); await first;
    expect(screen.readyState).toBe('ended');
    expect(s.view().me.screen).toBe(false);
  });

  it('«Stop sharing» of the browser ends it, and so does the end of the call', async () => {
    const one = new Track('video', 'screen'); const { s, join } = await call({ getScreen: screenOf(one) });
    const pc = await join(B, DB);
    await s.setScreen(true); one.end(); await flush();
    expect(s.view().me.screen).toBe(false);
    expect(pc.video.track?.name).toBe('camera');
    const two = new Track('video', 'screen'); const again = await call({ getScreen: screenOf(two) });
    await again.s.setScreen(true); await again.s.leave();
    expect(two.readyState).toBe('ended');
  });

  it('who joins while it is shared gets the screen, also in a call of voice', async () => {
    const screen = new Track('video', 'screen'); const { s, join } = await call({ getScreen: screenOf(screen) }, 'audio');
    await s.setScreen(true);
    const pc = await join(C, DC);
    expect(pc.video.track).toBe(screen);
    expect(pc.said.at(-1)).toMatchObject({ screen: true });
    await s.setScreen(false); await flush();
    expect(pc.video.track).toBeNull();
    expect(pc.said.at(-1)).toMatchObject({ screen: false, cam: false });
  });

  it('turning the camera on or off meanwhile does not take the screen away', async () => {
    const screen = new Track('video', 'screen'); const { s, join } = await call({ getScreen: screenOf(screen) });
    const pc = await join(B, DB); await s.setScreen(true); await flush();
    await s.setCam(false); await flush(); expect(pc.video.track).toBe(screen);
    await s.setCam(true); await flush(); expect(pc.video.track).toBe(screen);
  });

  it('closing the picker changes nothing and is told to whoever asked', async () => {
    const no = Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' });
    const { s, last } = await call({ getScreen: () => Promise.reject(no) });
    expect(await s.setScreen(true)).toBe(no);
    expect(last().me.screen).toBe(false);
    expect(screenShareSays(no)).toBeNull();
    expect(screenShareSays({ name: 'NotAllowedError', message: 'Permission denied by system' })).toMatch(/System Settings/);
    expect(screenShareSays({ name: 'NotReadableError' })).toMatch(/could not be captured/);
    expect(screenShareSays(undefined)).toMatch(/Could not share/);
  });
});

describe('who sees what', () => {
  it('each person is told how they are shown, and stops sending to who does not look', async () => {
    const { s, join } = await call();
    const pc = await join(B, DB);
    expect(pc.video.params.encodings[0].active).toBe(true);
    pc.hear({ mic: true, cam: true, want: 'none' }); await flush();
    expect(pc.video.params.encodings[0].active).toBe(false);
    pc.hear({ mic: true, cam: true, want: 'big' }); await flush();
    expect(pc.video.params.encodings[0].active).toBe(true);
    pc.hear({ mic: true, cam: true, want: 'everything' }); await flush();
    expect(pc.video.params.encodings[0].active).toBe(true);
    s.look({ [keyOf(B, DB)]: 'small' });
    expect(pc.said.at(-1)).toMatchObject({ want: 'small' });
  });

  it('an app from before this says nothing of screens: it is a camera, and it gets the picture', async () => {
    const { join, last } = await call();
    const pc = await join(B, DB); pc.hear({ mic: true, cam: true }); await flush();
    expect(last().peers[0]).toMatchObject({ cam: true, screen: false, held: false });
    expect(pc.video.params.encodings[0].active).toBe(true);
  });

  it('when somebody comes in, what goes to each is shared out again', async () => {
    const { join } = await call();
    const first = await join(B, DB); const alone = Number(first.video.params.encodings[0].maxBitrate);
    await join(C, DC);
    expect(Number(first.video.params.encodings[0].maxBitrate)).toBeLessThan(alone);
  });

  it('what is posted asks for quiet silence and still fits', async () => {
    const { posts, join } = await call(); await join(B, DB);
    const offer = posts.map((p) => parseGroupCallSignal(p, A)).find((x) => x?.t === 'offer') as { sdp: string };
    expect(offer.sdp).toContain('usedtx=1');
    expect(encodeGroupCallSignal({ t: 'leave', call: CALL, from: A, dev: DB })).not.toContain('sdp');
  });
});

describe('joining', () => {
  it('goes on with the first way through the relay; an address that never answers holds nobody', async () => {
    const waits: Array<{ f: () => void; ms: number }> = []; const heard: Record<string, (e: unknown) => void> = {}; const posts: string[] = [];
    const { s } = await call({
      post: async (c) => { posts.push(c); }, later: (f, ms) => { waits.push({ f, ms }); return 0; },
      makeConnection: () => { const pc = new Pc(); pc.iceGatheringState = 'gathering'; Object.assign(pc, { addEventListener: (t: string, f: (e: unknown) => void) => { heard[t] = f; }, removeEventListener: () => {} }); return pc as unknown as RTCPeerConnection; },
    });
    const offers = () => posts.filter((p) => parseGroupCallSignal(p, A)?.t === 'offer').length;
    s.hear({ t: 'join', call: CALL, from: B, dev: DB }); await flush();
    const before = waits.length;
    heard.icecandidate({ candidate: { candidate: 'candidate:1 1 udp 1 192.0.2.1 9 typ host' } });
    expect(waits.length).toBe(before); // not a way anybody in the group may use
    heard.icecandidate({ candidate: { candidate: 'candidate:2 1 udp 1 203.0.113.9 9 typ relay raddr 0.0.0.0 rport 0' } });
    heard.icecandidate({ candidate: { candidate: 'candidate:3 1 udp 1 203.0.113.9 10 typ relay raddr 0.0.0.0 rport 0' } });
    expect(waits.length).toBe(before + 1);
    expect(waits.at(-1)!.ms).toBeLessThanOrEqual(300);
    expect(offers()).toBe(0);
    waits.at(-1)!.f(); await flush();
    expect(offers()).toBe(1);
  });
});

describe('a road that is lost', () => {
  const inTime = async (people: Array<[string, string]>) => {
    let now = 1_000; const ticks: Array<{ f: () => void; ms: number }> = [];
    const c = await call({ now: () => now, setTimer: (f, ms) => { ticks.push({ f, ms }); return 0; } });
    const pcs: Pc[] = []; for (const [inbox, dev] of people) pcs.push(await c.join(inbox, dev));
    const pass = async (seconds: number) => { for (let i = 0; i < seconds; i++) { now += 1_000; for (const t of ticks) if (t.ms === 1_000) t.f(); await flush(); } };
    const joins = () => c.posts.filter((p) => parseGroupCallSignal(p, A)?.t === 'join').length;
    return { ...c, pcs, pass, joins };
  };

  it('nothing comes from anybody: this device joins again, in seconds and not without end', async () => {
    const { pcs, pass, joins, last } = await inTime([[B, DB], [C, DC]]);
    await pass(5); expect(joins()).toBe(1);
    for (const pc of pcs) pc.talks = false;
    await pass(2); expect(joins()).toBe(1);
    await pass(2); expect(joins()).toBe(2);
    expect(last().peers).toEqual([]);
    await pass(120); expect(joins()).toBe(4); // two more tries with nobody there, and it waits to be back online
  });

  it('only one is quiet: it is their road, they are shown as lost and nobody is asked again', async () => {
    const { pcs, pass, joins, last } = await inTime([[B, DB], [C, DC]]);
    pcs[0].talks = false; await pass(6);
    expect(joins()).toBe(1);
    expect(last().peers.map((p) => p.link)).toEqual(['lost', 'connected']);
    pcs[0].talks = true; await pass(2);
    expect(last().peers.map((p) => p.link)).toEqual(['connected', 'connected']);
  });

  it('after a change of network it is believed sooner', async () => {
    const { s, pcs, pass, joins } = await inTime([[B, DB]]);
    await pass(3); s.moved(); pcs[0].talks = false;
    await pass(2); expect(joins()).toBe(2);
  });
});

describe('a headset that goes', () => {
  it('the next microphone takes its place, muted if it was muted', async () => {
    let got: (t: MediaStreamTrack) => void | Promise<void> = () => {}; let failed = () => {}; let wanted = () => false;
    const { s, join, opened, last } = await call({ recoverMic: (o) => { ({ got, failed, wanted } = o); return () => {}; } });
    const pc = await join(B, DB); s.setMic(false);
    opened.find((t) => t.kind === 'audio')!.end();
    expect(wanted()).toBe(true);
    failed(); expect(last().me.micLost).toBe(true);
    expect(pc.said.at(-1)).toMatchObject({ mic: false });
    const next = new Track('audio', 'phone'); await got(next as unknown as MediaStreamTrack); await flush();
    expect(pc.tr[0].sender.track).toBe(next);
    expect(next.enabled).toBe(false);
    expect(last().me.micLost).toBe(false);
  });

  it('is not looked for once you left, and one that comes late is let go', async () => {
    let got: (t: MediaStreamTrack) => void | Promise<void> = () => {}; const stop = vi.fn();
    const { s, opened } = await call({ recoverMic: (o) => { got = o.got; return stop; } });
    opened.find((t) => t.kind === 'audio')!.end(); await s.leave();
    expect(stop).toHaveBeenCalled();
    const late = new Track('audio', 'late'); await got(late as unknown as MediaStreamTrack);
    expect(late.readyState).toBe('ended');
  });
});

describe('the screen of the call', () => {
  const st = { getVideoTracks: () => [{ readyState: 'live', enabled: true }] } as unknown as MediaStream; const noop = () => undefined;
  const tile = (key: string, o: Partial<GroupCallTile> = {}): GroupCallTile => ({ key, name: key, address: null, me: false, stream: st, mic: true, cam: true, link: 'connected', ...o });
  const draw = (o: Partial<React.ComponentProps<typeof GroupCallScreen>>) => renderToStaticMarkup(React.createElement(GroupCallScreen, { groupName: 'G', elapsed: 1, tiles: [], speakerKey: null, mic: true, cam: true, micDenied: false, camDenied: false, onMic: noop, onCam: noop, onLeave: noop, onMinimize: noop, onClose: noop, ...o }));

  it('shows large the screen that began last, never your own', () => {
    expect(stageOf([tile('ana', { screen: true, screenAt: 1 }), tile('bea', { screen: true, screenAt: 5 }), tile('me', { me: true, screen: true, screenAt: 9 })])?.key).toBe('bea');
    expect(stageOf([tile('ana'), tile('bea', { screen: true, stream: null })])).toBeNull();
  });

  it('says whose server the call goes through, and never names another company when it is ours', () => {
    const said = (o: Partial<React.ComponentProps<typeof GroupCallScreen>>) => ['Through Cloudflare,', 'Through a server of this app,', 'Through the relay,'].filter((t) => draw({ tiles: [tile('Ana')], ...o }).includes(t));
    expect([said({ cloud: true }), said({ cloud: true, ours: true }), said({}), said({ ours: true })]).toEqual([['Through Cloudflare,'], ['Through a server of this app,'], ['Through the relay,'], ['Through the relay,']]);
  });

  it('says who shares, offers full screen, and keeps everybody under it', () => {
    const html = draw({ tiles: [tile('Ana', { screen: true, screenAt: 1 }), tile('Bea'), tile('You', { me: true, stream: null })] });
    expect(html).toContain('Ana is sharing their screen');
    expect(html).toContain('Full screen');
    expect(html.match(/data-testid="group-call-tile"/g)?.length).toBe(3);
  });

  it('the key to share is there only where the browser can, and tells what everybody sees', () => {
    expect(draw({ tiles: [tile('You', { me: true })] })).not.toContain('Share screen');
    expect(draw({ tiles: [tile('You', { me: true })], onScreen: noop })).toContain('aria-label="Share screen"');
    const on = draw({ tiles: [tile('You', { me: true })], onScreen: noop, sharing: true });
    expect(on).toContain('also notifications');
    expect(on).toContain('Stop sharing');
  });

  it('a weak connection, a lost microphone and the way out of the sound are said in words', () => {
    const html = draw({ tiles: [tile('Ana', { held: true, cam: false })], micLost: true, onOutput: noop, outputs: [{ id: 'default', label: 'Speakers' }, { id: 'bt', label: 'Headset' }], output: 'bt' });
    expect(html).toContain('Video paused: weak connection');
    expect(html).toContain('the others do not hear you');
    expect(html).toMatch(/<option value="bt" selected="">Headset/);
    expect(draw({ outputs: [{ id: 'default', label: 'Speakers' }], onOutput: noop })).not.toContain('<select');
  });

  it('full screen: the page where it can, the player of the phone where it cannot', () => {
    const page = vi.fn(async () => {}); const phone = vi.fn();
    openLarge({ requestFullscreen: page, webkitEnterFullscreen: phone } as unknown as HTMLVideoElement);
    expect(page).toHaveBeenCalled(); expect(phone).not.toHaveBeenCalled();
    openLarge({ webkitEnterFullscreen: phone } as unknown as HTMLVideoElement);
    expect(phone).toHaveBeenCalledTimes(1);
    expect(() => openLarge(null)).not.toThrow();
  });

  it('the sound of the computer is not asked for, and the key follows the browser and not the size of the window', () => {
    const host = fs.readFileSync('components/chat/call/GroupCallHost.tsx', 'utf8');
    expect(host).toContain('getDisplayMedia({ video: true, audio: false })');
    expect(host).toContain('onScreen={canShare ? share : undefined}');
    expect(fs.readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8')).not.toMatch(/canShareScreen && !isMobile/);
  });
});
