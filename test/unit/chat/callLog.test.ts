import { vi } from 'vitest';
import { deriveCallLog, callEntryLabel, decodeCallEntry, encodeCallEntry, formatDuration, isCallSignal, mergeCallSignals, type CallSignal } from '@/lib/chat/callLog';

const T = 1_800_000_000_000;
const sig = (id: string, content: string, sec: number, fromMe: boolean): CallSignal =>
  ({ id, content, sentAtMs: T + sec * 1000, fromMe, senderInboxId: fromMe ? 'me' : 'peer' });

describe('deriveCallLog', () => {
  it('an answered call has its duration from answer to hang-up, on both sides', () => {
    const mine = [
      sig('o1', '__CALL_OFFER__:ledgerabc:video', 0, true),
      sig('a1', '__CALL_ANSWER__:ledgerdef', 5, false),
      sig('h1', '__CALL_HANGUP__', 156, false),
    ];
    const theirs = mine.map(s => ({ ...s, fromMe: !s.fromMe }));
    const [me] = deriveCallLog(mine, T + 999_000);
    const [them] = deriveCallLog(theirs, T + 999_000);
    expect(me).toMatchObject({ status: 'answered', durationSec: 151, kind: 'video', callerIsMe: true });
    expect(them).toMatchObject({ status: 'answered', durationSec: 151, callerIsMe: false });
    expect(callEntryLabel(me)).toBe('Outgoing video call');
    expect(callEntryLabel(them)).toBe('Incoming video call');
    expect(formatDuration(151)).toBe('2:31');
  });

  it('caller hangs up before an answer: missed for the callee, no answer for the caller', () => {
    const s = [sig('o', '__CALL_OFFER__:x:audio', 0, false), sig('h', '__CALL_HANGUP__', 20, false)];
    const [e] = deriveCallLog(s, T + 100_000);
    expect(e.status).toBe('missed');
    expect(callEntryLabel(e)).toBe('Missed voice call');
    // The caller who hangs up within 40 s cancelled the call (18 Dec 2026, B15); at 45 s its timer says no answer.
    const [c] = deriveCallLog(s.map(x => ({ ...x, fromMe: true })), T + 100_000);
    expect(callEntryLabel(c)).toBe('Cancelled voice call');
    const [t] = deriveCallLog([sig('o', '__CALL_OFFER__:x:audio', 0, true), sig('h', '__CALL_HANGUP__', 45, true)], T + 100_000);
    expect(callEntryLabel(t)).toBe('Voice call, no answer');
  });

  it('declined before answering', () => {
    const [e] = deriveCallLog([sig('o', '__CALL_OFFER__:x:audio', 0, true), sig('d', '__CALL_DECLINE__', 3, false)]);
    expect(e.status).toBe('declined');
    expect(callEntryLabel(e)).toBe('Voice call declined');
  });

  it('an offer with no follow-up rings for a minute, then counts as missed', () => {
    const s = [sig('o', '__CALL_OFFER__:x:audio', 0, false)];
    expect(deriveCallLog(s, T + 10_000)[0].status).toBe('ringing');
    expect(deriveCallLog(s, T + 61_000)[0].status).toBe('missed');
  });

  it('an answered call without a hang-up is in progress, not missed', () => {
    const s = [sig('o', '__CALL_OFFER__:x:audio', 0, true), sig('a', '__CALL_ANSWER__:y', 4, false)];
    expect(deriveCallLog(s, T + 120_000)[0].status).toBe('ongoing');
  });

  it('a second offer closes the first; repeated and unordered signals give the same log', () => {
    const s = [
      sig('o1', '__CALL_OFFER__:x:audio', 0, true),
      sig('o2', '__CALL_OFFER__:x:audio', 200, true),
      sig('a2', '__CALL_ANSWER__:y', 205, false),
      sig('h2', '__CALL_HANGUP__', 265, true),
    ];
    const a = deriveCallLog(s, T + 900_000);
    const b = deriveCallLog([...s].reverse().concat(s), T + 900_000);
    expect(a).toEqual(b);
    expect(a.map(e => e.status)).toEqual(['missed', 'answered']);
    expect(a[1].durationSec).toBe(60);
  });

  it("the caller's own ANSWER (another of its devices) does not answer the call", () => {
    const s = [sig('o', '__CALL_OFFER__:x:audio', 0, true), sig('a', '__CALL_ANSWER__:y', 2, true), sig('h', '__CALL_HANGUP__', 9, true)];
    expect(deriveCallLog(s, T + 99_000)[0].status).toBe('cancelled'); // not answered: hung up by the caller at 9 s
  });

  it('ignores signals before any offer, and call-log bubbles themselves', () => {
    expect(deriveCallLog([sig('h', '__CALL_HANGUP__', 0, true)])).toEqual([]);
    expect(isCallSignal('__CALL_LOG__{}')).toBe(false);
  });

  it('round-trips through the bubble encoding', () => {
    const [e] = deriveCallLog([sig('o', '__CALL_OFFER__:x:audio', 0, true), sig('d', '__CALL_DECLINE__', 3, false)]);
    expect(decodeCallEntry(encodeCallEntry(e))).toEqual(e);
    expect(decodeCallEntry('hello')).toBeNull();
  });
});

describe('both called at the same moment (26 Dec 2026)', () => {
  const at = (id: string, content: string, sentAtMs: number, fromMe: boolean) => ({ id, content, sentAtMs, fromMe });
  const crossed = [at('a', '__CALL_OFFER__:ledger1:audio:call-of-ana', 1_000, true), at('b', '__CALL_OFFER__:ledger2:audio:call-of-bruno', 1_400, false)];
  it('is one call, whoever answered', () => {
    for (const mine of [true, false]) {
      const log = deriveCallLog([...crossed, at('c', '__CALL_ANSWER__:ledger1:call-of-ana', 2_000, mine), at('d', '__CALL_HANGUP__:call-of-ana', 12_000, true)], 60_000);
      expect(log.map((x) => [x.status, x.durationSec])).toEqual([['answered', 10]]);
    }
  });
  it('a call back a while later is another call', () => {
    const log = deriveCallLog([crossed[0], at('b', '__CALL_OFFER__:ledger2:audio', 9_000, false), at('c', '__CALL_ANSWER__:ledger1', 10_000, true)], 11_000);
    expect(log.map((x) => x.status)).toEqual(['missed', 'ongoing']);
  });
});

describe('what this device saw of its own call (30 Dec 2026)', () => {
  const one = 'call-number-1'; const two = 'call-number-2';
  const offer = (id: string, sec: number, call: string, here = false): CallSignal => ({ ...sig(id, `__CALL_OFFER__:x:video:${call}`, sec, true), here });
  const seen = (type: string, sec: number, fromMe: boolean, call = one): CallSignal => ({ ...sig(`here-${fromMe}-${type}-${call}`, `__CALL_${type}__:${type === 'ANSWER' ? 'x:' : ''}${call}`, sec, fromMe), here: true });
  const read = (list: CallSignal[], sec = 3_600) => deriveCallLog(list, T + sec * 1000).map((e) => [e.status, e.durationSec ?? null, (e.startedAtMs - T) / 1000]);

  it('a call that rang out says so when it ends, not when the message has gone out', () => {
    const list = mergeCallSignals([offer('o', 0, one, true)], [seen('HANGUP', 45, true)]);
    expect(read(list, 46)).toEqual([['missed', null, 0]]);
  });
  it('an answered call is answered, though their message comes after the end or never', () => {
    const list = mergeCallSignals([offer('o', 0, one)], [seen('ANSWER', 17, false), seen('HANGUP', 60, true)]);
    expect(read(list)).toEqual([['answered', 43, 0]]);
    expect(read(mergeCallSignals(list, [sig('late', `__CALL_ANSWER__:x:${one}`, 100, false)]))).toEqual([['answered', 43, 0]]);
  });
  it('an answer that reads as earlier than its offer is still its answer', () => {
    expect(read([offer('o', 12, one, true), sig('a', `__CALL_ANSWER__:x:${one}`, 5, false), sig('h', `__CALL_HANGUP__:${one}`, 60, true)])).toEqual([['answered', 48, 12]]);
  });
  it('a clock ten minutes slow: each call has its own time, in order, as soon as the network has said the hour', () => {
    let list = mergeCallSignals([], [offer('o1', -600, one, true)]);
    list = mergeCallSignals(list, [offer('o1', 0, one)]);
    list = mergeCallSignals(list, [seen('HANGUP', -555, true)]);
    expect(read(list)).toEqual([['missed', null, 0]]);
    list = mergeCallSignals(list, [offer('o2', -480, two, true)]);
    expect(read(list, 125).map((x) => x[2])).toEqual([0, 120]);
    // The network's copies take the place of ours: nothing is counted twice.
    list = mergeCallSignals(list, [sig('h1', `__CALL_HANGUP__:${one}`, 45, true), offer('o2', 121, two)]);
    expect(list).toHaveLength(3);
    expect(read(list).map((x) => x[2])).toEqual([0, 121]);
  });
  it('the end of an earlier call, arriving late, does not end the next one', () => {
    expect(read([offer('o1', 0, one), offer('o2', 50, two), sig('h1', `__CALL_HANGUP__:${one}`, 52, true), sig('a2', `__CALL_ANSWER__:x:${two}`, 55, false)], 60).map((x) => x[0])).toEqual(['missed', 'ongoing']);
  });
});
