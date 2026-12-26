// A socket to the signalling server that says it is open and carries nothing (lib/calls/signalling-alive.ts). In the real
// chat: «the server went silent before the call» and «before the answer» in scripts/ui/calls-two-person.mjs.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PeerHub } from '../../../relay/src/signalling.mjs';
import { answerAgain, ECHO_MS, HEARD_LATELY_MS, noteServer, OPENING_MS, serverHears, stuckOpening } from '@/lib/calls/signalling-alive';

/** PeerJS on our own server. `deaf`: the connection is still open for the page. */
function peerOn(hub: any, id = 'me', delay = 40) {
  const listeners = new Set<(m: any) => void>(); const o = { deaf: false, sent: 0 };
  const sock = { send: (d: string) => { if (!o.deaf) setTimeout(() => { for (const f of [...listeners]) f(JSON.parse(d)); }, delay); }, close: () => {} };
  const peer: any = { id, open: true, disconnected: false, destroyed: false, _lostMessages: new Map([['echo', [1]], ['mc_other', [1]]]), socket: { on: (_: string, f: any) => listeners.add(f), off: (_: string, f: any) => listeners.delete(f), send: (m: any) => { o.sent += 1; if (!o.deaf) setTimeout(() => hub.message(id, JSON.stringify(m)), delay); } } };
  noteServer(peer); hub.connect(sock, { key: 'k', id, token: 't' });
  return { peer, o, listeners };
}
describe('is the signalling server there', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(1_000_000); }); afterEach(() => { vi.useRealTimers(); });
  const hub = () => new PeerHub({ key: 'k', expireMs: 5000, aliveMs: 60_000, maxClients: 10 });

  it('it gives back what one sends to oneself, and nothing of that stays behind', async () => {
    const { peer, o, listeners } = peerOn(hub()); await vi.advanceTimersByTimeAsync(HEARD_LATELY_MS + 1_000); const before = listeners.size;
    const asked = serverHears(peer); await vi.advanceTimersByTimeAsync(200); expect(await asked).toBe(true); expect(o.sent).toBe(1);
    expect(listeners.size).toBe(before); expect([...peer._lostMessages.keys()]).toEqual(['mc_other']);
    expect(await serverHears(peer)).toBe(true); expect(o.sent).toBe(1); // heard a moment ago
  });
  it('one that is open and carries nothing is found out', async () => {
    const { peer, o } = peerOn(hub()); await vi.advanceTimersByTimeAsync(HEARD_LATELY_MS + 1_000); o.deaf = true;
    const [a, b] = [serverHears(peer), serverHears(peer)]; await vi.advanceTimersByTimeAsync(ECHO_MS + 1); expect(await Promise.all([a, b])).toEqual([false, false]); expect(o.sent).toBe(1); // one question for all
  });
  it('heard a moment ago does not count when the path was just lost', async () => {
    const { peer, o } = peerOn(hub()); await vi.advanceTimersByTimeAsync(100); o.deaf = true; expect(await serverHears(peer)).toBe(true);
    const asked = serverHears(peer, 1_500, 0); await vi.advanceTimersByTimeAsync(1_600); expect(await asked).toBe(false);
  });
  it('a socket that nobody lets in is not waited for for ever, and a new try has its own time', async () => {
    let gone = () => {}; let say = (_: any) => {}; const peer: any = { id: 'x', open: false, disconnected: false, destroyed: false, on: (_: string, f: any) => { gone = f; }, socket: { on: (_: string, f: any) => { say = f; }, send: () => {} } }; noteServer(peer);
    await vi.advanceTimersByTimeAsync(OPENING_MS - 1); expect(stuckOpening(peer)).toBe(false); expect(await serverHears(peer)).toBe(true);
    await vi.advanceTimersByTimeAsync(1); expect(await serverHears(peer)).toBe(false); expect(stuckOpening(peer)).toBe(false); // said once
    // On a network slower than any we know, cutting each one after the same time would let none in: twice as long.
    gone(); await vi.advanceTimersByTimeAsync(2 * OPENING_MS - 1); expect(stuckOpening(peer)).toBe(false); await vi.advanceTimersByTimeAsync(1); expect(stuckOpening(peer)).toBe(true);
    say({ type: 'OPEN' }); gone(); await vi.advanceTimersByTimeAsync(OPENING_MS); expect(stuckOpening(peer)).toBe(true); say({ type: 'OPEN' }); // one that got in: from the beginning
    peer.open = true; expect(stuckOpening(peer)).toBe(false); expect(stuckOpening(null)).toBe(false);
  });
  it('an answer that never left is said again, with its candidates, and only while there is no path', () => {
    const said: any[] = []; const conn = (o: any = {}, open = true): any => ({ peer: 'ana', type: 'media', connectionId: 'mc_1', peerConnection: { localDescription: { type: 'answer', sdp: 'v=0 candidate' }, connectionState: 'new', iceConnectionState: 'checking', ...o }, provider: { open, socket: { send: (m: any) => said.push(m) } } });
    expect(answerAgain(conn())).toBe(true); expect(said).toEqual([{ type: 'ANSWER', dst: 'ana', payload: { sdp: { type: 'answer', sdp: 'v=0 candidate' }, type: 'media', connectionId: 'mc_1' } }]);
    for (const c of [null, conn({ localDescription: { type: 'offer', sdp: '' } }), conn({ connectionState: 'connected' }), conn({ iceConnectionState: 'completed' }), conn({}, false), { ...conn(), peerConnection: null }]) expect(answerAgain(c)).toBe(false);
    expect(said.length).toBe(1);
  });
  it('on a slow network it has three round trips, as seen in this socket or in the call', async () => {
    const slow = peerOn(hub(), 'me', 1_600); await vi.advanceTimersByTimeAsync(HEARD_LATELY_MS + 4_000);
    for (const f of slow.listeners) f({ type: 'OPEN' }); await vi.advanceTimersByTimeAsync(HEARD_LATELY_MS + 4_000); // it took seven seconds to let us in
    const asked = serverHears(slow.peer); await vi.advanceTimersByTimeAsync(3_300); expect(await asked).toBe(true);
    const other = peerOn(hub(), 'you', 1_600); await vi.advanceTimersByTimeAsync(HEARD_LATELY_MS + 4_000);
    const called = serverHears(other.peer, 1_500, 0, 1_600); await vi.advanceTimersByTimeAsync(3_300); expect(await called).toBe(true);
    other.o.deaf = true; const never = serverHears(other.peer, 1_500, 0, 60_000); await vi.advanceTimersByTimeAsync(8_001); expect(await never).toBe(false); // and never without end
  });
  it('a slow answer is still an answer, and a connection on its way is not judged', async () => {
    const { peer } = peerOn(hub(), 'me', 900); await vi.advanceTimersByTimeAsync(HEARD_LATELY_MS + 1_000); const asked = serverHears(peer); await vi.advanceTimersByTimeAsync(ECHO_MS + 1); expect(await asked).toBe(true);
    for (const x of [null, { ...peer, open: false }, { ...peer, disconnected: true }, { ...peer, id: null }]) expect(await serverHears(x as any)).toBe(true);
  });
});
