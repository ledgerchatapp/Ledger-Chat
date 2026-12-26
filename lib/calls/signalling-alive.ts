/**
 * lib/calls/signalling-alive.ts: is the signalling server still at the other end? (26 Dec 2026)
 *
 * A phone that slept, or a network that forgot a connection it thought idle, leaves a socket that says "open" and carries
 * nothing in either direction. The browser can take many minutes to notice. Until then a call placed from that phone
 * rang (that goes by the chat) and never connected, and one answered on it stayed on "Connecting" until it gave up.
 *
 * The server gives back what one sends to oneself: that is the question. It is asked when a connection is about to be
 * needed, and when somebody comes back to the app.
 */
export const ECHO_MS = 2_500;
/** Heard this recently, it is not asked again. */
export const HEARD_LATELY_MS = 3_000;
/**
 * A socket that has not been let in by now never will be. On a bad 3G it takes three seconds. Each one given up doubles the
 * wait for the next: on a network slower than any we know, a socket cut before it opens would never open.
 */
export const OPENING_MS = 7_000;
const OPENING_MOST_MS = 28_000;
/** The answer is waited for this many round trips to the server, and no longer than this. */
const TRIPS = 3; const ECHO_MOST_MS = 8_000;
const NAME = 'echo';

interface EchoPeer {
  id?: string | null; open?: boolean; disconnected?: boolean; destroyed?: boolean;
  on?: (e: 'disconnected', cb: () => void) => unknown;
  socket?: { send: (m: unknown) => void; on: (e: 'message', cb: (m: any) => void) => unknown; off?: (e: 'message', cb: (m: any) => void) => unknown };
}
const lastHeard = new WeakMap<object, number>();
const asking = new WeakMap<object, Promise<boolean>>();
const openingSince = new WeakMap<object, number>();
/** The last round trip to the server that was seen. */
const tripOf = new WeakMap<object, number>();
const askedAt = new WeakMap<object, number>();
/** Openings given up in a row, on any Peer of this page. */
let givenUp = 0;

/** Everything the server sends says that it is there. Once for each Peer. */
export function noteServer(peer: EchoPeer | null | undefined, now: () => number = Date.now): void {
  if (!peer) return;
  noteOpening(peer, now); peer.on?.('disconnected', () => noteOpening(peer, now));
  peer.socket?.on('message', (m: any) => {
    lastHeard.set(peer, now());
    // To be let in takes three trips at least: the network, the encryption, the question.
    if (m?.type === 'OPEN') { givenUp = 0; tripOf.set(peer, (now() - (openingSince.get(peer) ?? now())) / 3); }
    if (m?.payload?.connectionId !== NAME) return;
    if (askedAt.has(peer)) tripOf.set(peer, now() - askedAt.get(peer)!);
    // PeerJS keeps what belongs to no connection, for ever.
    setTimeout(() => { try { (peer as any)._lostMessages?.delete?.(NAME); } catch { /* not this version */ } }, 0);
  });
}

/** A new socket begins to open now. */
export function noteOpening(peer: EchoPeer, now: () => number = Date.now): void { openingSince.set(peer, now()); }

/** The server took the socket, or something on the way did, and never said that we are in. Says so once for each opening. */
export function stuckOpening(peer: EchoPeer | null | undefined, now: () => number = Date.now): boolean {
  if (!peer || peer.open || peer.disconnected || peer.destroyed) return false;
  if (now() - (openingSince.get(peer) ?? now()) < Math.min(OPENING_MOST_MS, OPENING_MS * 2 ** givenUp)) return false;
  givenUp += 1; noteOpening(peer, now);
  return true;
}

/**
 * True if the server answers within `ms`, or was heard in the last `lately`. What cannot be asked is not judged. On a slow
 * network it has longer: three round trips, to the server or on the call (`rttMs`), whichever is slower.
 */
export function serverHears(peer: EchoPeer | null | undefined, ms = ECHO_MS, lately = HEARD_LATELY_MS, rttMs: number | null = null, now: () => number = Date.now): Promise<boolean> {
  if (stuckOpening(peer, now)) return Promise.resolve(false);
  if (!peer?.socket || !peer.id || !peer.open || peer.disconnected || peer.destroyed) return Promise.resolve(true);
  if (now() - (lastHeard.get(peer) ?? -Infinity) < lately) return Promise.resolve(true);
  const already = asking.get(peer); if (already) return already;
  const socket = peer.socket; const asked = now(); askedAt.set(peer, asked);
  const within = Math.max(ms, Math.min(ECHO_MOST_MS, TRIPS * Math.max(tripOf.get(peer) ?? 0, rttMs ?? 0)));
  const answer = new Promise<boolean>((done) => {
    // Anything at all that arrives after the question is an answer.
    const hear = () => end(true); const end = (ok: boolean) => { clearTimeout(timer); socket.off?.('message', hear); asking.delete(peer); done(ok || (lastHeard.get(peer) ?? -1) > asked); };
    const timer = setTimeout(() => end(false), within);
    socket.on('message', hear);
    try { socket.send({ type: 'CANDIDATE', dst: peer.id, payload: { type: 'media', connectionId: NAME } }); } catch { end(false); }
  });
  asking.set(peer, answer);
  return answer;
}

/**
 * Says again the answer of a call that has no path yet: it was given while the server did not hear, and never left. Someone
 * who did get it the first time does nothing with the second. True when it was said.
 */
export function answerAgain(conn: { peer: string; type?: string; connectionId: string; peerConnection?: Pick<RTCPeerConnection, 'localDescription' | 'connectionState' | 'iceConnectionState'> | null; provider?: { open?: boolean; socket?: { send: (m: unknown) => void } } | null } | null | undefined): boolean {
  const pc = conn?.peerConnection; const ours = pc?.localDescription;
  if (!conn || !pc || ours?.type !== 'answer' || pc.connectionState === 'connected' || /^(connected|completed)$/.test(pc.iceConnectionState) || !conn.provider?.open) return false;
  // With the candidates found until now inside: they were lost with it.
  conn.provider.socket?.send({ type: 'ANSWER', dst: conn.peer, payload: { sdp: { type: 'answer', sdp: ours.sdp }, type: conn.type ?? 'media', connectionId: conn.connectionId } });
  return true;
}
