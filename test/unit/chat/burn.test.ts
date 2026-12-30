/**
 * The time of a message that disappears counts from when it is read (30 Dec 2026, the operator's decision). Until that day whoever
 * opened the chat later than fifteen seconds after a secret message never saw it.
 */
import { describe, expect, it } from 'vitest';
import { BurnClock, READINGS, REMEMBERED, TOLD, burnOf, isOver, onceRead, secondsOnceRead, settleStored, waitsToBeRead } from '@/lib/chat/burn';
import { disappears } from '@/lib/chat/unwrap-message';
import { applyOps } from '@/lib/sync/lww';
import { normalizeSentAt } from '@/lib/chat/indexeddb';

const kv = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, m }; };
const T = 1_790_000_000_000, ID = 'ab12cd34ef56ab78'.repeat(4), A = '0xA1', PEER = `0x${'b2'.repeat(20)}`;
const secret = (s = 15) => `__BURN_${s}__::4417`;

describe('a message that disappears', () => {
  it('waits for whoever receives it, however long, and goes its seconds after it is read', () => {
    const c = new BurnClock(kv(), A, T);
    const m = { id: ID, ...c.open(ID, secret(), T + 1_000, false) };
    expect(m.content).toBe('4417');
    expect(waitsToBeRead(m.burnAtNs)).toBe(true);
    expect(secondsOnceRead(m.burnAtNs!)).toBe(15);
    expect(isOver(m.burnAtNs, T + 86_400_000 * 365)).toBe(false);
    c.seen(ID, T + 7_200_000);
    expect(c.settle(m).burnAtNs).toBe(T + 7_200_000 + 15_000);
    expect(c.open(ID, secret(), T + 1_000, false).burnAtNs).toBe(T + 7_200_000 + 15_000); // the network gives it again
    c.seen(ID, T + 9_999_999);
    expect(c.settle(m).burnAtNs).toBe(T + 7_200_000 + 15_000); // looked at again: the first time counts
  });
  it('goes from whoever wrote it that long after it was sent', () => {
    expect(new BurnClock(kv(), A, T).open(ID, secret(60), T + 5, true).burnAtNs).toBe(T + 5 + 60_000);
  });
  it('does not come back when the app is opened again', () => {
    const disk = kv();
    new BurnClock(disk, A, T).seen(ID, T + 50);
    const again = new BurnClock(disk, '0xa1', T + 1_000_000);
    expect(isOver(again.open(ID, secret(), T + 10, false).burnAtNs, T + 1_000_000)).toBe(true);
  });
  it('sent before this device counted, or on one that lost what it knew, counts as before', () => {
    const c = new BurnClock(kv(), A, T);
    expect(c.open(ID, secret(), T - 60_000, false).burnAtNs).toBe(T - 45_000);
    const broken = kv(); broken.setItem('hl_burn_read_0xa1', '{');
    expect(new BurnClock(broken, A, T).open(ID, secret(), T - 60_000, false).burnAtNs).toBe(T - 45_000);
  });
  it('is one that disappears for the rest of the app while it waits, and never a date from the past', () => {
    const at = onceRead(15);
    expect(disappears('4417', at)).toBe(true);
    expect(normalizeSentAt(at)).toBe(at); // not taken for nanoseconds
    expect(secondsOnceRead(onceRead(1e12))).toBe(31_536_000);
  });
  it('with two wrappers, as older versions sent it, loses both and the shortest time counts', () => {
    expect(burnOf('__BURN_3600__::__BURN_10__::hola')).toEqual({ seconds: 10, body: 'hola' });
    expect(burnOf('hola __BURN_10__::')).toBeNull();
    expect(burnOf('__BURN_10__')).toBeNull();
    expect(burnOf('__BURN_x__::hola')).toEqual({ seconds: 0, body: 'hola' });
    const from = performance.now(); burnOf('__BURN_1__::'.repeat(80_000)); expect(performance.now() - from).toBeLessThan(500);
  });
  it('is forgotten only when there are thousands, and then it does not come back either', () => {
    const c = new BurnClock(kv(), A, T);
    for (let i = 0; i <= REMEMBERED; i++) c.seen(`${String(i).padStart(16, '0')}x`, T + i);
    expect(isOver(c.open('0000000000000000x', secret(), T - 5, false).burnAtNs, T + 60_000)).toBe(true);
    expect(waitsToBeRead(c.open('new-one-of-now-00', secret(), T + REMEMBERED + 1, false).burnAtNs)).toBe(true);
  });
  it('keeps its reading when its id changes', () => {
    const c = new BurnClock(kv(), A, T);
    c.seen('near-1', T + 5); c.moved('near-1', ID);
    expect(c.open(ID, secret(), T + 1, false).burnAtNs).toBe(T + 5 + 15_000);
  });
});

describe('the devices of one person', () => {
  it('read on the phone, it goes from the computer too', async () => {
    const phone = new BurnClock(kv(), A, T), pc = new BurnClock(kv(), A, T);
    const stored = [{ id: ID, ...pc.open(ID, secret(), T + 1, false) }, { id: 'c'.repeat(64), ...pc.open('c'.repeat(64), secret(3600), T + 1, false) }];
    phone.seen(ID, T + 1_000);
    const told = BurnClock.tell(BurnClock.tell(null, 'c'.repeat(64), T + 900), ID, T + 1_000);
    expect(pc.hear(told, T + 30_000)).toBe(true);
    expect(pc.hear(told, T + 30_000)).toBe(false);
    const gone: string[] = [], saved: any[] = [];
    await settleStored({ getMessagesForConversation: async () => stored, saveMessages: async (m) => { saved.push(...m); }, deleteMessages: async (i) => { gone.push(...i); } }, 'dm-x', pc, T + 30_000);
    expect(gone).toEqual([ID]);
    expect(saved.map((m) => [m.id[0], m.burnAtNs])).toEqual([['c', T + 900 + 3_600_000]]);
  });
  it('tells the last ones only, and takes nothing that is not a reading', () => {
    let v: string | null = null;
    for (let i = 0; i < TOLD + 5; i++) v = BurnClock.tell(v, `m${String(i).padStart(4, '0')}`, T + i);
    expect(v!.split(',')).toHaveLength(TOLD);
    expect(v!).toMatch(READINGS);
    expect(v!).not.toContain('m0004:');
    const c = new BurnClock(kv(), A, T);
    for (const bad of [null, 7, '', 'x', `${ID}:zz`, '__proto__:kabcdef0;', 'a'.repeat(5_000)]) expect(c.hear(bad), String(bad)).toBe(false);
    const key = `burnread:${PEER}`;
    expect(applyOps({}, [[key, v!, T, 'device-1']]).state[key]?.v).toBe(v);
    expect(applyOps({}, [[key, 'anything else', T, 'device-1']]).state[key]).toBeUndefined();
  });
  it('a device with its clock ahead does not give a message more time', () => {
    const c = new BurnClock(kv(), A, T);
    c.hear(BurnClock.tell(null, ID, T + 86_400_000), T + 10);
    expect(c.open(ID, secret(), T + 1, false).burnAtNs).toBe(T + 10 + 15_000);
  });
});
