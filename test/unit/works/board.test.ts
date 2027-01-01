/** How the works stand, from the messages alone (lib/works/board.ts), and what stays on this device (lib/works/local.ts). */
import { describe, expect, it } from 'vitest';
import { boardOf, byNeed, lineFor, mostTonight, nextAt, type AgentMsg } from '@/lib/works/board';
import { changeKept, readKept } from '@/lib/works/local';
import { NIGHT_OFF, answerText, capText, doneText, nightText, writeOrder } from '@/lib/works/protocol';

const A = '0x' + 'ab'.repeat(20);
let n = 0;
const me = (text: string, at: number): AgentMsg => ({ id: `m${++n}`, text, mine: true, at });
const it_ = (text: string, at: number): AgentMsg => ({ id: `a${++n}`, text: `[Casa] ${text}`, mine: false, at });
const order = (code: string, goal: string, at: number, cap: 50 | 100 | 200 | 500 = 100) => writeOrder(code, { goal, done: [], cap, web: true, quotes: [], lang: 'es' }).map((t, i) => me(t, at + i));

describe('the board', () => {
  it('asked for and the agent is off: it says so, and does not pretend to work', () => {
    const b = boardOf(A, order('K7Q2', 'Venues', 1), 10);
    expect(b.works).toMatchObject([{ code: 'K7Q2', state: 'sent', goal: 'Venues', cap: 100, waiting: true }]);
  });
  it('the same messages in any order give the same board', () => {
    const all = [...order('K7Q2', 'Venues', 1), it_('Work K7Q2 working 1/3 $0.10\nLooking\n\n→ /stop K7Q2', 5), it_('Work K7Q2 ready 3/3 $0.31\nThree.\n\n→ /more K7Q2', 9), ...order('M3PA', 'Flights', 6)];
    const b = boardOf(A, all, 20);
    expect(b.works.map((w) => [w.code, w.state, w.goal, w.cents])).toEqual([['M3PA', 'sent', 'Flights', null], ['K7Q2', 'ready', 'Venues', 31]]);
    expect(boardOf(A, [...all].reverse(), 20)).toEqual(b);
  });
  it('a report counts as news of each work, with what can be done about it', () => {
    const b = boardOf(A, [...order('K7Q2', 'Venues', 1), me(nightText(new Date(2027, 0, 2, 8)), 2), it_('Report 2027-01-02\n\nWork K7Q2 asks $0.31\nWhich day?\n1) Tuesday   2) Thursday', 9)], 10);
    expect(b.report).toMatchObject({ label: '2027-01-02', agent: A });
    expect(b.works[0]).toMatchObject({ state: 'asks', options: ['Tuesday', 'Thursday'], more: true, goal: 'Venues' });
    expect(b.nights).toEqual([]);
  });
  it('what was pressed waits for the agent, and an erased work leaves', () => {
    const base = [...order('K7Q2', 'Venues', 1), it_('Work K7Q2 parked $1.02\nLimit', 5)];
    expect(boardOf(A, [...base, me(capText('K7Q2', 200), 6)], 9).works[0]).toMatchObject({ waiting: true, cap: 200 });
    expect(boardOf(A, [...base, me(answerText('K7Q2', 'x'), 6), it_('Work K7Q2 working\nReceived', 7)], 9).works[0].waiting).toBe(false);
    expect(byNeed(boardOf(A, [...base, me(doneText('K7Q2'), 6)], 9).works)).toEqual([]);
    expect(boardOf(A, [...base, me(doneText('K7Q2'), 6), it_('Work K7Q2 erased\nErased from Anthropic.', 7)], 9).works).toEqual([]);
    expect(byNeed(boardOf(A, [...base, me(doneText('K7Q2'), 6), it_('Work K7Q2 parked\nThe key is not accepted', 7)], 9).works)).toHaveLength(1);
  });
  it('the night is in force until its hour, or until one is up', () => {
    const until = new Date(2027, 0, 2, 8); const t = until.getTime();
    const m = [me(nightText(until), 1)];
    expect(boardOf(A, m, t - 1).nights).toEqual([{ agent: A, until: t, clock: '08:00' }]);
    expect(boardOf(A, m, t).nights).toEqual([]);
    expect(boardOf(A, [...m, me(NIGHT_OFF, 2)], t - 1).nights).toEqual([]);
  });
  it('the line of a chat shows what needs the person first, and old failures leave it', () => {
    const DAY = 86_400_000;
    const w = boardOf(A, [...order('AAAA', 'a', 1), it_('Work AAAA working\nx', 2), ...order('BBBB', 'b', 3), it_('Work BBBB asks\nWhich?', 4), ...order('CCCC', 'c', 5), it_('Work CCCC failed\nx', 6)], 10).works;
    expect(lineFor(w, 10)?.code).toBe('BBBB');
    expect(lineFor(w.filter((x) => x.code === 'CCCC'), 10)?.code).toBe('CCCC');
    expect(lineFor(w.filter((x) => x.code === 'CCCC'), 4 * DAY)).toBeNull();
    expect(lineFor([], 1)).toBeNull();
  });
  it('the most a night can cost is the limits less what is gone, and unknown stays unknown', () => {
    const w = boardOf(A, [...order('AAAA', 'a', 1, 200), it_('Work AAAA working $0.50\nx', 2), ...order('BBBB', 'b', 3, 50), ...order('CCCC', 'c', 5), it_('Work CCCC ready $0.90\nx', 6)], 10).works;
    expect(mostTonight(w)).toBe(150 + 50);
    expect(mostTonight(boardOf(A, [it_('Work AAAA working\nx', 2)], 10).works)).toBeNull();
  });
  it('messages that only look like a work do nothing', () => {
    expect(boardOf(A, [{ id: '1', text: 'Work K7Q2 ready\nx', mine: false, at: 1 }, me('/work K7Q2 9/2\nx', 2), me('/done K7Q2', 3), me('/work', 4)], 9).works).toEqual([]);
  });
});

describe('the next morning', () => {
  it('today if it is still to come, tomorrow if not', () => {
    expect(nextAt('08:00', new Date(2027, 0, 1, 23, 30))).toEqual(new Date(2027, 0, 2, 8, 0));
    expect(nextAt('08:00', new Date(2027, 0, 2, 1, 0))).toEqual(new Date(2027, 0, 2, 8, 0));
    expect(nextAt('08:00', new Date(2027, 0, 2, 8, 0))).toEqual(new Date(2027, 0, 3, 8, 0));
    for (const bad of ['', '25:00', '8:00', 'x']) expect(nextAt(bad)).toBeNull();
  });
  it('the hour is the one on the clock, also the night the clocks change', () => {
    const tz = process.env.TZ;
    try {
      process.env.TZ = 'Europe/Bucharest';
      for (const [from, hours] of [[new Date(2027, 2, 27, 23, 0), 8], [new Date(2027, 9, 30, 23, 0), 10], [new Date(2027, 0, 1, 23, 0), 9]] as const) {
        const d = nextAt('08:00', from)!;
        expect([d.getHours(), (d.getTime() - from.getTime()) / 3600_000]).toEqual([8, hours]);
      }
    } finally { if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz; }
  });
});

describe('what stays on this device', () => {
  const box = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, m }; };
  it('which chat each work came from, by account, and never anything odd', () => {
    const s = box(); const P = '0x' + 'cd'.repeat(20);
    changeKept('0xAA', (k) => { k.chats.K7Q2 = { peer: P, at: 1000 }; k.morning = '07:30'; }, 2000, s);
    expect(readKept('0xaa', s)).toEqual({ chats: { K7Q2: { peer: P, at: 1000 } }, seen: '', morning: '07:30' });
    expect(readKept('0xbb', s).chats).toEqual({});
    expect([...s.m.keys()]).toEqual(['ledger_works_0xaa']);
    s.setItem('ledger_works_0xaa', JSON.stringify({ chats: { K7Q2: { peer: '<script>', at: 1 }, nope: { peer: P, at: 1 } }, morning: 'late' }));
    expect(readKept('0xaa', s)).toEqual({ chats: {}, seen: '', morning: '' });
    s.setItem('ledger_works_0xaa', '{');
    expect(readKept('0xaa', s).chats).toEqual({});
  });
  it('a browser that keeps nothing says so, and old ones are forgotten', () => {
    expect(changeKept('0xaa', () => {}, 1, { getItem: () => null, setItem: () => { throw new Error('full'); } })).toBe(false);
    const s = box();
    changeKept('0xaa', (k) => { k.chats.K7Q2 = { peer: '0x' + 'cd'.repeat(20), at: 0 }; }, 100 * 86_400_000, s);
    expect(readKept('0xaa', s).chats).toEqual({});
  });
});
