/**
 * Two or three of the questions of a deposit fail, with nothing to do with each other: in the same try, or one in each of two tries in
 * a row. The laws are the same as with one (every-call.test.ts). There are thousands of pairs: a fixed sample here, the same every time,
 * and PAIRS=1000 SEED=7 for a long run with others.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('@/lib/aztec/add-money/claim', async (real) => ({ ...(await real<typeof import('@/lib/aztec/add-money/claim')>()), checkBridge: vi.fn(async (h: any) => { await h.node.ask(); }), claimOutcome: vi.fn(async () => 'claimable'), messageArrived: vi.fn(async () => true), claimInteraction: vi.fn(async (_w, _p, c) => ({ claim: c })) }));
import { found, onceOnly, openStage, quickMinutes, truthful, type Fault } from './stage';

const PAIRS = Number(process.env.PAIRS ?? 20);
const SEED = Number(process.env.SEED ?? 1);
const FAULTS: Fault[] = ['fails', 'lost', 'never', 'garbage'];
/** Mulberry32: the same sample on every machine. */
const dice = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

beforeEach(quickMinutes);
afterEach(() => { vi.restoreAllMocks(); });

/** Only who is asked with a limit of time may never answer: Ethereum's client has its own, and gives up as a failure. */
const possible = (name: string | undefined, f: Fault): Fault => (f === 'never' && !/^(wallet|held|allowed|aztec|juice)/.test(name ?? '') ? 'fails' : f);

describe('three questions of a deposit fail', () => {
  it('in the same try, and the server of the app refuses every search in half of them', async () => {
    const next = dice(SEED + 2_000_000);
    for (let k = 0; k < PAIRS; k++) {
      const three = Array.from({ length: 3 }, () => ({ at: 1 + Math.floor(next() * 40), f: FAULTS[Math.floor(next() * FAULTS.length)] }));
      const s = await openStage({ refused: k % 2 === 1 });
      const wallet = s.open();
      s.fail((n) => { const hit = three.find((x) => x.at === n); return hit ? possible(s.names[n - 1], hit.f) : null; });
      const error = await s.deposit(wallet);
      const where = `three ${k}: ${three.map((x) => `${x.at} ${x.f} (${s.names[x.at - 1]})`).join(', ')}`;
      truthful(error, await s.left(), where);
      await found(s, [wallet], where);
      await onceOnly(s, where);
    }
  }, 3_000_000);
});

describe('two questions of a deposit fail', () => {
  it('in the same try', async () => {
    const next = dice(SEED);
    for (let k = 0; k < PAIRS; k++) {
      const [a, b] = [1 + Math.floor(next() * 36), 1 + Math.floor(next() * 36)];
      const [fa, fb] = [FAULTS[Math.floor(next() * FAULTS.length)], FAULTS[Math.floor(next() * FAULTS.length)]];
      const s = await openStage();
      const wallet = s.open();
      s.fail((n) => (n === a ? possible(s.names[n - 1], fa) : n === b ? possible(s.names[n - 1], fb) : null));
      const error = await s.deposit(wallet);
      const where = `pair ${k}: ${a} ${fa} (${s.names[a - 1]}), ${b} ${fb} (${s.names[b - 1]})`;
      truthful(error, await s.left(), where);
      await found(s, [wallet], where);
      await onceOnly(s, where);
    }
    expect(PAIRS).toBeGreaterThan(0);
  }, 3_000_000);

  it('one in each of two tries in a row, on the same page', async () => {
    const next = dice(SEED + 1_000_000);
    for (let k = 0; k < PAIRS; k++) {
      const [a, b] = [1 + Math.floor(next() * 36), 1 + Math.floor(next() * 36)];
      const [fa, fb] = [FAULTS[Math.floor(next() * FAULTS.length)], FAULTS[Math.floor(next() * FAULTS.length)]];
      const s = await openStage();
      const wallet = s.open();
      s.fail((n) => (n === a ? possible(s.names[n - 1], fa) : null));
      truthful(await s.deposit(wallet), await s.left(), `try 1 of ${k}`);
      const from = s.count();
      s.fail((n) => (n === from + b ? possible(s.names[n - 1], fb) : null));
      const second = await s.deposit(wallet);
      const where = `two tries ${k}: ${a} ${fa} (${s.names[a - 1]}), then ${b} ${fb} (${s.names[from + b - 1]})`;
      const left = await s.left();
      expect(left <= 10_000_000n, where).toBe(true);
      if (second || left === 0n) truthful(second, left, where);
      await found(s, [wallet], where);
      await onceOnly(s, where);
    }
  }, 3_000_000);
});
