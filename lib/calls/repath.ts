/**
 * lib/calls/repath.ts: another path for the connection of a call that lost its own (26 Dec 2026).
 *
 * Until now a call that changed network dialled a whole new connection (lib/calls/resume.ts): new certificates
 * exchange, new keys. On a bad 3G that is two or three trips more than needed. An ICE restart keeps the connection
 * and looks only for a path. PeerJS does not do it: an offer for a connection it already has closes it, and it
 * stops sending candidates once a path was found. So the few words it takes are said here:
 *
 *   ask    the short name and password of my new candidates    A -> B
 *   reply  yours                                                B -> A
 *   more   one candidate                                        both ways, as they are found
 *
 * They travel through the signalling server inside a message PeerJS already knows, the end of a list of
 * candidates, which an app without this module takes and does nothing with. Nobody is asked who has not said that it
 * understands (`path` in lib/calls/control.ts).
 *
 * What is believed of them: a name, a password and candidates. The rest of the description is the one this side
 * already had, certificate included: whoever writes these words can at most take the path away, which the
 * signalling server always could, and never put itself in the middle.
 *
 * The new connection of before is still dialled if this gives no sound soon (`repathHeadStartMs`).
 */
import { agreedOnly, answerable, dtlsRole, sections } from '@/lib/calls/sdp';
import { inTurn } from '@/lib/calls/in-turn';
import { sendAgain, takeBack } from '@/lib/calls/take-back';
import { ROLLOUT_SALT, inRollout } from '@/lib/flags/rollout';

export interface PathCandidate { candidate: string; sdpMid: string | null; sdpMLineIndex: number | null }
export type PathWord =
  | { hl: 1; t: 'path'; step: 'ask' | 'reply'; n: string; call: string; ufrag: string; pwd: string }
  | { hl: 1; t: 'path'; step: 'more'; n: string; call: string; c: PathCandidate };

const TOKEN = /^[a-z0-9]{8,24}$/;
const NAME = /^[A-Za-z0-9+/]{4,256}$/;
const PASSWORD = /^[A-Za-z0-9+/]{22,256}$/;
const MAX_CANDIDATES = 24;

/** The word in what arrived from the server, or null for anything that is not exactly one. */
export function readPathWord(x: unknown): PathWord | null {
  const m = x as any;
  if (!m || typeof m !== 'object' || m.hl !== 1 || m.t !== 'path' || typeof m.n !== 'string' || !TOKEN.test(m.n) || typeof m.call !== 'string' || m.call.length > 64) return null;
  if (m.step === 'ask' || m.step === 'reply') return NAME.test(m.ufrag) && PASSWORD.test(m.pwd) ? { hl: 1, t: 'path', step: m.step, n: m.n, call: m.call, ufrag: m.ufrag, pwd: m.pwd } : null;
  const c = m.c;
  if (m.step !== 'more' || !c || typeof c.candidate !== 'string' || c.candidate.length > 512 || !/^candidate:[\x20-\x7e]+$/.test(c.candidate)) return null;
  const mid = typeof c.sdpMid === 'string' && /^[\w-]{1,16}$/.test(c.sdpMid) ? c.sdpMid : null;
  const line = Number.isInteger(c.sdpMLineIndex) && c.sdpMLineIndex >= 0 && c.sdpMLineIndex < 16 ? c.sdpMLineIndex : null;
  return mid === null && line === null ? null : { hl: 1, t: 'path', step: 'more', n: m.n, call: m.call, c: { candidate: c.candidate, sdpMid: mid, sdpMLineIndex: line } };
}

/** The part of a PeerJS MediaConnection used here. */
export interface PathConn {
  peer: string;
  connectionId: string;
  peerConnection: RTCPeerConnection | null;
  provider?: { open?: boolean; disconnected?: boolean; socket?: { send: (m: unknown) => void }; options?: { config?: RTCConfiguration } } | null;
}

/** Whether the signalling server can be spoken to now. PeerJS drops in silence what is said before that. */
export const canSay = (conn: PathConn | null | undefined): boolean => !!conn?.provider?.socket && conn.provider.open === true && !conn.provider.disconnected;

function say(conn: PathConn, word: PathWord): void {
  if (!canSay(conn)) return;
  conn.provider!.socket!.send({ type: 'CANDIDATE', dst: conn.peer, payload: { type: 'media', connectionId: conn.connectionId, candidate: { candidate: '', sdpMid: '0', sdpMLineIndex: 0 }, hl: word } });
}

/** The description with another name and password for its candidates. */
export function withCredentials(sdp: string, ufrag: string, pwd: string): string {
  return sections(sdp, (lines) => lines.map((l) => (l.startsWith('a=ice-ufrag:') ? `a=ice-ufrag:${ufrag}` : l.startsWith('a=ice-pwd:') ? `a=ice-pwd:${pwd}` : l)));
}
const credentialsOf = (sdp: string | undefined): { ufrag: string; pwd: string } | null => {
  const ufrag = /^a=ice-ufrag:(\S+)/m.exec(sdp ?? '')?.[1]; const pwd = /^a=ice-pwd:(\S+)/m.exec(sdp ?? '')?.[1];
  return ufrag && pwd ? { ufrag, pwd } : null;
};

/** How long the answer of the other side is waited for. After it the connection is left as it was. */
export const REPLY_MS = 6_000;
/** The path is looked for this long before a whole connection is dialled next to it: about four trips. */
export function repathHeadStartMs(rttMs: number | null | undefined): number {
  return Math.min(4_500, Math.max(1_000, Math.round((rttMs ?? 200) * 4 + 300)));
}

type Heard = Extract<PathWord, { step: 'ask' | 'reply' }>;
interface Under {
  asked: string | null; hear: ((w: Heard | null) => void) | null; early: Map<string, PathCandidate[]>; taken: string | null;
  /** Our question waits for its turn. If theirs comes meanwhile and is the one that stays, it is answered instead. */
  waiting: boolean; instead: Heard | null;
  /** How many questions of theirs may still be answered, and since when that is counted. */
  left: number; leftAt: number;
}
/** Each answer costs an address at the relay: this many in a row, and then one every three seconds. */
const ANSWERS = 8; const ANSWER_EVERY_MS = 3_000;
function mayAnswer(u: Under, now = Date.now()): boolean {
  u.left = Math.min(ANSWERS, u.left + (now - u.leftAt) / ANSWER_EVERY_MS); u.leftAt = now;
  if (u.left < 1) return false;
  u.left -= 1; return true;
}
const under = new WeakMap<RTCPeerConnection, Under>();
const stateOf = (pc: RTCPeerConnection): Under => { let u = under.get(pc); if (!u) { u = { asked: null, hear: null, early: new Map(), taken: null, waiting: false, instead: null, left: ANSWERS, leftAt: Date.now() }; under.set(pc, u); } return u; };

/** `conn` came from the other side: its metadata is what their app said of itself. On one we dialled it is what we said. */
export const cameFromThem = (conn: unknown): boolean => !!(conn as { options?: { _payload?: unknown } } | null)?.options?._payload;

export interface RepathOptions {
  /** The name of the call, as the other side knows it. */
  call: string;
  /** What every description of the call goes through (useCallSeal.sdp). */
  tune: (sdp: string) => string;
  /** Of the two that ask at once, the one whose question stays. The same on both sides (glareKeepsMine). */
  mineStays: boolean;
}

/** The candidates of `n` from the other side can be used from now on. */
async function take(pc: RTCPeerConnection, n: string): Promise<void> {
  const u = stateOf(pc); u.taken = n;
  const waiting = u.early.get(n) ?? []; u.early.clear();
  for (const c of waiting) await pc.addIceCandidate(c).catch(() => {});
}

/** Says each candidate as it is found. PeerJS's own way is closed first: it says some, and not always. */
function tell(conn: PathConn, pc: RTCPeerConnection, n: string, call: string): void {
  pc.onicecandidate = null;
  let said = 0; let gone = false;
  const found = (e: RTCPeerConnectionIceEvent) => {
    if (stateOf(pc).asked !== n) { if (!gone) { gone = true; pc.removeEventListener('icecandidate', found); } return; }
    const c = e.candidate; if (!c?.candidate || said >= MAX_CANDIDATES) return;
    said += 1;
    say(conn, { hl: 1, t: 'path', step: 'more', n, call, c: { candidate: c.candidate, sdpMid: c.sdpMid, sdpMLineIndex: c.sdpMLineIndex } });
  };
  pc.addEventListener('icecandidate', found);
}

/** The relay's credentials may have ended since the connection was made: the ones at hand now. */
function refresh(conn: PathConn, pc: RTCPeerConnection): void {
  const iceServers = conn.provider?.options?.config?.iceServers;
  if (!iceServers?.length) return;
  try { pc.setConfiguration({ ...pc.getConfiguration(), iceServers }); } catch { /* it keeps the ones it has */ }
}

async function reply(conn: PathConn, pc: RTCPeerConnection, w: Heard, o: Omit<RepathOptions, 'mineStays'>): Promise<boolean> {
  const theirs = pc.remoteDescription?.sdp; const ours = pc.localDescription?.sdp;
  if (pc.signalingState !== 'stable' || !theirs || !ours) return false;
  const role = dtlsRole(ours, theirs);
  refresh(conn, pc);
  try {
    await pc.setRemoteDescription({ type: 'offer', sdp: withCredentials(agreedOnly(theirs, ours, { as: 'offer' }), w.ufrag, w.pwd) });
    stateOf(pc).asked = w.n; tell(conn, pc, w.n, o.call);
    await take(pc, w.n);
    const answer = await pc.createAnswer(); const mine = credentialsOf(answer.sdp);
    // The one who started the encryption is still the one: a change here would begin it again.
    const sdp = o.tune(answer.sdp ?? ''); await pc.setLocalDescription({ type: 'answer', sdp: role ? sdp.replace(/^a=setup:\w+/gm, `a=setup:${role}`) : sdp });
    if (!mine) return false;
    say(conn, { hl: 1, t: 'path', step: 'reply', n: w.n, call: o.call, ...mine });
    return true;
  } catch (e) {
    console.warn('[Call] no new path for this connection:', String((e as Error)?.message ?? e).slice(0, 160));
    if ((pc.signalingState as string) === 'have-remote-offer') await takeBack(pc, o.tune);
    return false;
  }
}

/**
 * Asks the other side for a new path on this connection. True once both sides have what they need to find it; the sound
 * comes, or not, after that. False: nothing changed, and a new connection has to be dialled.
 */
export function askForPath(conn: PathConn, o: RepathOptions): Promise<boolean> {
  const pc = conn.peerConnection;
  if (!pc || !canSay(conn) || stateOf(pc).hear || stateOf(pc).waiting) return Promise.resolve(false);
  stateOf(pc).waiting = true;
  return inTurn(pc, async () => {
    const theirsFirst = stateOf(pc).instead; stateOf(pc).waiting = false; stateOf(pc).instead = null;
    if (theirsFirst) return reply(conn, pc, theirsFirst, o);
    const theirs = pc.remoteDescription?.sdp; const ours = pc.localDescription?.sdp;
    if (pc.signalingState !== 'stable' || !theirs || !ours || !canSay(conn)) return false;
    const n = Array.from(crypto.getRandomValues(new Uint8Array(6)), (x) => x.toString(16).padStart(2, '0')).join('');
    const u = stateOf(pc);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const answer = new Promise<Heard | null>((done) => { u.hear = done; timer = setTimeout(() => done(null), REPLY_MS); });
    try {
      refresh(conn, pc);
      const offer = await pc.createOffer({ iceRestart: true }); const mine = credentialsOf(offer.sdp);
      if (!mine || !answerable(offer.sdp ?? '', theirs)) return false;
      u.asked = n; tell(conn, pc, n, o.call);
      await pc.setLocalDescription({ type: 'offer', sdp: o.tune(offer.sdp ?? '') });
      say(conn, { hl: 1, t: 'path', step: 'ask', n, call: o.call, ...mine });
      const w = await answer;
      if (w?.step === 'reply') {
        await pc.setRemoteDescription({ type: 'answer', sdp: withCredentials(agreedOnly(theirs, ours, { as: 'answer', to: offer.sdp ?? '' }), w.ufrag, w.pwd) });
        await take(pc, n);
        return true;
      }
      if (!w) { await takeBack(pc, o.tune); return false; }
      // Both asked, and theirs is the question that stays.
      await pc.setLocalDescription({ type: 'rollback' });
      const found = await reply(conn, pc, w, o);
      if (found) await sendAgain(pc); else await takeBack(pc, o.tune);
      return found;
    } catch (e) {
      console.warn('[Call] no new path for this connection:', String((e as Error)?.message ?? e).slice(0, 160));
      if ((pc.signalingState as string) === 'have-local-offer') await takeBack(pc, o.tune);
      return false;
    } finally { clearTimeout(timer); u.hear = null; }
  });
}

/** Stops waiting for the answer to a question: the server that carried it was not there. It can be asked again. */
export function dropAsk(conn: PathConn | null | undefined): void {
  const pc = conn?.peerConnection; if (pc) under.get(pc)?.hear?.(null);
}

/**
 * A word that arrived for this connection. `answered` runs when a question of theirs was answered: a path is on its way.
 */
export function hearPathWord(conn: PathConn, w: PathWord, o: RepathOptions, answered: () => void): void {
  const pc = conn.peerConnection; if (!pc) return;
  const u = stateOf(pc);
  if (w.step === 'more') {
    if (u.taken === w.n) { void pc.addIceCandidate(w.c).catch(() => {}); return; }
    // It came before what it belongs to.
    if (u.early.size >= 4 && !u.early.has(w.n)) u.early.delete(u.early.keys().next().value!);
    const list = u.early.get(w.n) ?? []; if (list.length < MAX_CANDIDATES) list.push(w.c); u.early.set(w.n, list);
    return;
  }
  if (w.step === 'reply') { if (u.hear && u.asked === w.n) u.hear(w); return; }
  if (u.taken === w.n || u.instead?.n === w.n) return; // said twice
  if ((u.hear || u.waiting) && o.mineStays) return;
  if (!mayAnswer(u)) return;
  if (u.hear) { answered(); u.hear(w); return; }
  if (u.waiting) { answered(); u.instead = w; return; }
  answered();
  void inTurn(pc, () => reply(conn, pc, w, o));
}

/**
 * The words said about any connection of this page, as PeerJS's socket hears them. One listener for each Peer: its
 * socket is the same after it reconnects.
 */
export function onPathWords(peer: { socket?: { on: (e: 'message', cb: (m: any) => void) => unknown } } | null | undefined, cb: (from: string, connectionId: string, w: PathWord) => void): void {
  peer?.socket?.on('message', (m: any) => {
    if (m?.type !== 'CANDIDATE' || typeof m.src !== 'string' || typeof m.payload?.connectionId !== 'string') return;
    const w = readPathWord(m.payload.hl); if (w) cb(m.src, m.payload.connectionId, w);
  });
}

/** NEXT_PUBLIC_CALL_REPATH: "0" for nobody, "20%" for one in five accounts (lib/flags/rollout.ts). */
export function callRepathOn(account: string | null | undefined, value: string | undefined = process.env.NEXT_PUBLIC_CALL_REPATH): boolean {
  return inRollout(value || '1', account, ROLLOUT_SALT.callRepath);
}
