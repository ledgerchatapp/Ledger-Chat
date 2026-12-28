// Another path for a connection that lost its own (lib/calls/repath.ts), with two sides that keep the rules of the
// browser. In real browsers: scripts/calls/change-engines.mjs. With the path really lost: scripts/ui/calls-two-person.mjs.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import chrome from '../../fixtures/calls/chrome-159-descriptions.json';
import { askForPath, callRepathOn, hearPathWord, onPathWords, readPathWord, repathHeadStartMs, REPLY_MS, withCredentials, type PathConn } from '@/lib/calls/repath';
import { setPacketMs, packetMsOf } from '@/lib/calls/packets';
import { inTurn } from '@/lib/calls/in-turn';
import { takeBack } from '@/lib/calls/take-back';
import { encodeControl, parseControl } from '@/lib/calls/control';

const TRIP = 50; let serial = 0;
const nameIn = (sdp: string) => /a=ice-ufrag:(\S+)/.exec(sdp)![1];
function pcOf(first: 'offer' | 'answer') {
  const other = first === 'offer' ? 'answer' : 'offer'; const listeners = new Set<(e: any) => void>(); let name = `name${++serial}`;
  const fresh = (sdp: string) => withCredentials(sdp, name, `password${name}`.padEnd(24, 'x'));
  const microphone = { kind: 'audio' };
  // As Chrome 143: a question taken back takes what is sent with it, until something is agreed and the track is put in its place.
  const undo = () => { pc.signalingState = 'stable'; pc.sends = false; pc.since = false; name = nameIn(pc.localDescription.sdp); };
  const pc: any = {
    sends: true, since: true, getSenders: () => [{ track: microphone, replaceTrack: async (t: unknown) => { expect(t).toBe(microphone); if (pc.since) pc.sends = true; } }, { track: null, replaceTrack: async () => { throw new Error('there was no track here'); } }],
    signalingState: 'stable', connectionState: 'connected', localDescription: { type: first, sdp: fresh(chrome[first]) }, remoteDescription: { type: other, sdp: chrome[other] }, got: [] as string[], errors: [] as string[], onicecandidate: () => {},
    addEventListener: (_: string, f: any) => listeners.add(f), removeEventListener: (_: string, f: any) => listeners.delete(f), getConfiguration: () => ({ iceServers: [] }), setConfiguration: (c: any) => { pc.config = c; },
    createOffer: async (o?: any) => { if (o?.iceRestart) name = `name${++serial}`; return { type: 'offer', sdp: fresh(chrome.offer) }; },
    createAnswer: async () => { name = `name${++serial}`; return { type: 'answer', sdp: fresh(chrome.answer) }; },
    setLocalDescription: async (d: any) => {
      if (d.type === 'rollback') { if (pc.signalingState === 'stable') throw new Error('InvalidStateError: rollback'); undo(); return; }
      if (pc.signalingState !== (d.type === 'offer' ? 'stable' : 'have-remote-offer')) throw new Error(`InvalidStateError: local ${d.type} in ${pc.signalingState}`);
      if (d.type === 'offer') { pc.signalingState = 'have-local-offer'; pc.pending = d; } else { pc.signalingState = 'stable'; pc.since = true; pc.localDescription = d; pc.remoteDescription = pc.theirs; }
      setTimeout(() => { for (const f of [...listeners]) f({ candidate: { candidate: `candidate:1 1 udp 1 10.0.0.${serial} 9 typ relay ufrag ${nameIn(d.sdp)}`, sdpMid: '0', sdpMLineIndex: 0 } }); }, 5);
    },
    setRemoteDescription: async (d: any) => {
      if (d.type === 'rollback') { undo(); return; }
      if (pc.signalingState !== (d.type === 'offer' ? 'stable' : 'have-local-offer')) throw new Error(`InvalidStateError: remote ${d.type} in ${pc.signalingState}`);
      if (d.type === 'offer') { pc.signalingState = 'have-remote-offer'; pc.theirs = d; } else { pc.signalingState = 'stable'; pc.since = true; pc.localDescription = pc.pending; pc.remoteDescription = d; }
    },
    // The browser drops a candidate of a name that it does not know.
    addIceCandidate: async (c: any) => { if (!c.candidate) return; const n = /ufrag (\S+)/.exec(c.candidate)![1]; const now = pc.signalingState === 'have-remote-offer' ? pc.theirs : pc.remoteDescription; if (nameIn(now.sdp) !== n) { pc.errors.push(`unknown ${n}`); return; } pc.got.push(n); },
  };
  return pc;
}
function two(o: { old?: boolean; lost?: boolean } = {}) {
  const [pa, pb] = [pcOf('offer'), pcOf('answer')]; const said: any[] = []; let answered = 0;
  const conn = (me: string, other: string, pc: any): PathConn => ({ peer: other, connectionId: 'mc_1', peerConnection: pc, provider: { open: true, disconnected: false, options: { config: { iceServers: [{ urls: 'turn:fresh' }] } }, socket: { send: (m: any) => { said.push({ ...m, src: me }); if (!o.lost) setTimeout(() => hear(other, { ...m, src: me }), TRIP); } } } });
  const a = conn('a', 'b', pa); const b = conn('b', 'a', pb); const opt = (w: string) => ({ call: 'the-call', tune: (s: string) => s, mineStays: w === 'b' });
  const hear = (to: string, m: any) => { if (to === 'b' && o.old) return; const w = readPathWord(m.payload.hl); if (w) hearPathWord(to === 'a' ? a : b, w, opt(to), () => { answered += 1; }); };
  return { a, b, pa, pb, said, opt, answered: () => answered, agree: () => nameIn(pa.localDescription.sdp) === nameIn(pb.remoteDescription.sdp) && nameIn(pb.localDescription.sdp) === nameIn(pa.remoteDescription.sdp) };
}

describe('a new path on the same connection', () => {
  beforeEach(() => { vi.useFakeTimers(); }); afterEach(() => { vi.useRealTimers(); });
  const run = async (ms = 1000) => { await vi.advanceTimersByTimeAsync(ms); };

  it.each(['a', 'b'])('is asked by %s and both sides end with each other\'s new names', async (who) => {
    const t = two(); const was = nameIn(t.pa.localDescription.sdp);
    const done = askForPath(who === 'a' ? t.a : t.b, t.opt(who)); await run(); expect(await done).toBe(true);
    expect(t.agree()).toBe(true); expect(nameIn(t.pa.localDescription.sdp)).not.toBe(was); expect(t.answered()).toBe(1);
    // Each candidate reached the other side once it could be used, whichever came first.
    expect(t.pa.got).toEqual([nameIn(t.pb.localDescription.sdp)]); expect(t.pb.got).toEqual([nameIn(t.pa.localDescription.sdp)]); expect([...t.pa.errors, ...t.pb.errors]).toEqual([]);
    expect(t.pa.config.iceServers).toEqual([{ urls: 'turn:fresh' }]);
  });
  it('keeps the certificate and everything else that was agreed', async () => {
    const t = two(); const done = askForPath(t.a, t.opt('a')); await run(); await done;
    for (const [pc, first] of [[t.pa, chrome.answer], [t.pb, chrome.offer]] as const) expect([...new Set(pc.remoteDescription.sdp.match(/a=fingerprint:.*/g))]).toEqual([...new Set(first.match(/a=fingerprint:.*/g))]);
    expect(t.pb.localDescription.sdp.match(/a=setup:\w+/g)).toEqual(Array(3).fill('a=setup:active')); // it answered the call: it keeps its part
  });
  it('asked by both at once, one question stays', async () => {
    const t = two(); const done = Promise.all([askForPath(t.a, t.opt('a')), askForPath(t.b, t.opt('b'))]); await run(); expect(await done).toEqual([true, true]);
    expect(t.agree()).toBe(true); expect([t.pa.signalingState, t.pb.signalingState]).toEqual(['stable', 'stable']); expect([t.pa.sends, t.pb.sends]).toEqual([true, true]);
  });
  it('of an app that does not answer, it is given up and the connection stays as it was', async () => {
    const t = two({ old: true }); const was = [t.pa.localDescription.sdp, t.pa.remoteDescription.sdp].map(nameIn); const done = askForPath(t.a, t.opt('a')); await run(REPLY_MS + 10); expect(await done).toBe(false);
    expect(t.pa.signalingState).toBe('stable'); expect([t.pa.localDescription.sdp, t.pa.remoteDescription.sdp].map(nameIn)).toEqual(was); expect(t.pa.sends).toBe(true);
    expect(await setPacketMs(t.pa, 60)).toBe(true); expect(packetMsOf(t.pa)).toBe(60);
  });
  it.each(['have-local-offer', 'have-remote-offer'])('a question taken back (%s) leaves the voice going out', async (state) => {
    const pc = pcOf('answer'); const was = nameIn(pc.localDescription.sdp);
    if (state === 'have-local-offer') await pc.setLocalDescription(await pc.createOffer({ iceRestart: true })); else await pc.setRemoteDescription({ type: 'offer', sdp: withCredentials(chrome.offer, 'theirs', 'passwordpasswordpassword') });
    expect(pc.signalingState).toBe(state);
    await takeBack(pc, (s) => s); await run();
    expect([pc.signalingState, pc.sends, nameIn(pc.localDescription.sdp)]).toEqual(['stable', true, was]);
  });
  it('a second question on the same connection waits for nothing and does nothing', async () => {
    const t = two({ lost: true }); const first = askForPath(t.a, t.opt('a')); await run(0); expect(await askForPath(t.a, t.opt('a'))).toBe(false); await run(REPLY_MS + 10); expect(await first).toBe(false);
  });
  it('is not asked while the signalling server cannot hear', async () => {
    const t = two(); (t.a.provider as any).open = false; expect(await askForPath(t.a, t.opt('a'))).toBe(false); expect(t.said).toEqual([]);
  });
  it('keeps the length of the packets, and both can change at once', async () => {
    const t = two(); const done = Promise.all([setPacketMs(t.pa, 60), askForPath(t.a, t.opt('a')), setPacketMs(t.pb, 40), setPacketMs(t.pa, 40)]); await run(2000);
    expect((await done).slice(1, 2)).toEqual([true]); expect(t.agree()).toBe(true); expect(t.pa.remoteDescription.sdp).toMatch(/a=ptime:40/); expect(t.pb.remoteDescription.sdp).toMatch(/a=ptime:40/);
  });
  it('asked by both while one is busy with something else, one question stays', async () => {
    for (const who of ['a', 'b'] as const) for (const ms of [60, 120, 300]) {
      const t = two(); void inTurn((who === 'a' ? t.pa : t.pb), () => new Promise((r) => setTimeout(r, ms)));
      const done = Promise.all([askForPath(t.a, t.opt('a')), askForPath(t.b, t.opt('b'))]); await run(8_000);
      expect({ who, ms, done: await done, agree: t.agree() }).toEqual({ who, ms, done: [true, true], agree: true });
    }
  });
  it('questions without end are not all answered: each costs an address at the relay', async () => {
    const t = two(); for (let i = 0; i < 60; i++) { hearPathWord(t.b, { hl: 1, t: 'path', step: 'ask', n: `${i}`.padStart(12, '0'), call: 'the-call', ufrag: 'l+j9', pwd: 'fMEiXlllXUjatCpNu7aeLsv8' }, t.opt('b'), () => {}); await run(20); }
    expect(t.said.filter((m) => m.payload.hl.step === 'reply').length).toBe(8);
  });
  it('five hundred times in any order, the two sides end agreed and with a path', async () => {
    let x = 7; const random = () => { x = (x * 1103515245 + 12345) % 2147483648; return x / 2147483648; };
    for (let i = 0; i < 500; i++) {
      const t = two(); const jobs: Promise<boolean>[] = []; const story: string[] = [];
      for (let k = 0; k < 6; k++) {
        const side = random() < 0.5 ? 'a' : 'b'; const c = side === 'a' ? t.a : t.b; const what = random();
        story.push(`${side}${what < 0.5 ? '?' : what < 0.75 ? '60' : '40'}`);
        // Something else is being changed on this connection, and takes its time.
        if (random() < 0.4) { const ms = Math.floor(random() * 250); story.push(`${side}~${ms}`); void inTurn(c.peerConnection!, () => new Promise((r) => setTimeout(r, ms))); }
        jobs.push(what < 0.5 ? askForPath(c, t.opt(side)) : setPacketMs(c.peerConnection, what < 0.75 ? 60 : 40));
        await run(Math.floor(random() * 160));
      }
      await run(20_000); await Promise.all(jobs);
      const asked = story.some((s) => s.endsWith('?'));
      // A candidate of a question that another one replaced may come late and is of no use; those of the last one are all needed.
      const has = (pc: any, other: any) => !asked || pc.got.includes(nameIn(other.localDescription.sdp));
      expect({ i, story, a: t.pa.signalingState, b: t.pb.signalingState, agree: !asked || t.agree(), sends: [t.pa.sends, t.pb.sends], paths: [has(t.pa, t.pb), has(t.pb, t.pa)] }).toEqual({ i, story, a: 'stable', b: 'stable', agree: true, sends: [true, true], paths: [true, true] });
    }
  }, 60_000);
});

describe('what is believed of what arrives', () => {
  const ask = { hl: 1, t: 'path', step: 'ask', n: 'abcdef012345', call: 'c', ufrag: 'l+j9', pwd: 'fMEiXlllXUjatCpNu7aeLsv8' };
  it('only a name, a password and candidates, in their own shape', () => {
    expect(readPathWord(ask)).toEqual(ask);
    for (const bad of [null, 'x', { ...ask, hl: 2 }, { ...ask, ufrag: 'a\r\na=fingerprint:sha-256 00' }, { ...ask, pwd: 'short' }, { ...ask, n: '../..' }, { ...ask, step: 'offer' }, { ...ask, call: 'x'.repeat(65) }]) expect(readPathWord(bad)).toBeNull();
    const more = { hl: 1, t: 'path', step: 'more', n: ask.n, call: 'c', c: { candidate: 'candidate:1 1 udp 1 1.2.3.4 9 typ relay', sdpMid: '0', sdpMLineIndex: 0 } };
    expect(readPathWord({ ...more, extra: 1 })).toEqual(more);
    for (const c of [{ candidate: 'candidate:1\r\na=x', sdpMid: '0' }, { candidate: 'x', sdpMid: '0' }, { candidate: more.c.candidate, sdpMid: null, sdpMLineIndex: null }, { candidate: `candidate:${'1'.repeat(600)}`, sdpMid: '0' }]) expect(readPathWord({ ...more, c })).toBeNull();
  });
  it('from the socket of PeerJS, and only our words', () => {
    let hear: any; const got: any[] = []; onPathWords({ socket: { on: (_, f) => { hear = f; } } }, (...x) => got.push(x));
    hear({ type: 'CANDIDATE', src: 'b', payload: { connectionId: 'mc_1', candidate: { candidate: 'candidate:real' } } }); hear({ type: 'ANSWER', src: 'b', payload: { connectionId: 'mc_1', hl: ask } }); hear({ type: 'OPEN' }); hear(null);
    expect(got).toEqual([]); hear({ type: 'CANDIDATE', src: 'b', payload: { connectionId: 'mc_1', hl: ask } }); expect(got).toEqual([['b', 'mc_1', ask]]);
  });
  it('the message is one that every version of PeerJS takes: the end of a list of candidates', () => {
    const t = two({ lost: true }); vi.useFakeTimers(); void askForPath(t.a, t.opt('a')); return vi.advanceTimersByTimeAsync(1).then(() => {
      expect(t.said[0]).toMatchObject({ type: 'CANDIDATE', dst: 'b', payload: { type: 'media', connectionId: 'mc_1', candidate: { candidate: '', sdpMid: '0', sdpMLineIndex: 0 } } }); vi.useRealTimers();
    });
  });
  it('an app says that it understands together with its microphone, and an older one reads the rest', () => {
    expect(parseControl(encodeControl({ t: 'state', mic: true, cam: false, path: true }))).toEqual({ t: 'state', mic: true, cam: false, path: true });
    expect(parseControl(encodeControl({ t: 'state', mic: true, cam: false }))).toEqual({ t: 'state', mic: true, cam: false });
  });
  it('the head start follows the distance, within limits', () => {
    expect(repathHeadStartMs(null)).toBe(1_100); expect(repathHeadStartMs(60)).toBe(1_000); expect(repathHeadStartMs(600)).toBe(2_700); expect(repathHeadStartMs(5_000)).toBe(4_500);
    expect(callRepathOn('0xabc', '0')).toBe(false);
  });
});
