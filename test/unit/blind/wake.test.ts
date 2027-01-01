/** The timetable of docs/research/WAKEUP_PRIVACY.md: fixed by the clock, costed by the protocol's own sizes. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Talk } from '@/lib/blind/talk';
import { BlindClient } from '@/lib/blind/client';
import { Hall } from '@/lib/blind/hall';
import {
  APPLE_WAKES_PER_HOUR, GAP_S, MEASURED, ROUNDS_READ, WAKE_PERIOD_MIN, WAKE_PERIODS_MIN, appleShare, batteryPctDay, bytesPerWake, fullSpeedPctDay,
  kbPerDay, measured, nextWakeMs, retentionMin, roundMsFor, roundsToCatchUp, waitMeanMin, waitPct95Min, wakeIndex, wakesForText, wakesPerDay,
} from '@/lib/blind/wake';
import { BOX, BOXES_PER_PERSON } from '@/lib/blind/params';

const random = (n: number) => crypto.getRandomValues(new Uint8Array(n));

describe('the timetable says nothing because it knows nothing', () => {
  it('is the same whatever happened, because the hour is its only input', () => {
    const at = Date.UTC(2026, 11, 24, 9, 7, 30);
    expect(wakeIndex(WAKE_PERIOD_MIN, at)).toBe(wakeIndex(WAKE_PERIOD_MIN, at + 60_000));
    expect(nextWakeMs(WAKE_PERIOD_MIN, at) - at).toBe(12.5 * 60_000);
    expect(wakesPerDay(WAKE_PERIOD_MIN)).toBe(72);
  });

  it('a day of wake-ups leaves the same trace with a conversation, with messages coming in, and with nothing', async () => {
    const day = async (life: 'talks' | 'receives' | 'silent') => {
      const trace: string[] = [];
      const secret = random(32), other = new Talk(secret, 'b', 1);
      let round = 0;
      const answers = () => Array.from({ length: BOXES_PER_PERSON }, () => random(BOX));
      const digest = new Uint8Array(32);
      const note = (where: string, r: number, bytes: number) => trace.push(`${round} ${where} ${r} ${bytes}`);
      const size = (keys: Uint8Array[]) => keys.reduce((n, k) => n + k.length, 0);
      const sealed = new Map<number, Uint8Array>();
      const phone = new BlindClient(8, {
        join: async () => [0, 1, 2, 3],
        read: async (r, keys) => { note('lead reads', r, size(keys)); const a = answers(); if (life === 'receives' && sealed.has(r)) a[0] = sealed.get(r)!; return { digest, answers: a }; },
        write: async (r, _first, word, envelopes) => note('lead writes', r, word.length + envelopes.length),
      }, {
        read: async (r, keys) => { note('second reads', r, size(keys)); const a = answers(); if (life === 'receives' && sealed.has(r)) a[0] = new Uint8Array(BOX); return { digest, answers: a }; },
      });
      await phone.join();
      if (life !== 'silent') phone.talk(0, secret, 'a', 5, 1);
      for (round = 1; round <= wakesPerDay(WAKE_PERIOD_MIN); round++) {
        if (life === 'talks' && round % 7 === 0) phone.say(0, 'a message long enough for more than one box '.repeat(8));
        if (life === 'receives') { if (round % 5 === 0) other.say('are you there?'); sealed.set(round, other.seal(round)); }
        await phone.wake(round, async () => { trace.push(`${round} clock: write`); }, async () => { trace.push(`${round} clock: closed`); });
      }
      return trace;
    };
    const silent = await day('silent');
    expect(silent).toHaveLength(72 * (2 + 1 + 2 * ROUNDS_READ));
    expect(silent.slice(0, 3).map((l) => l.split(' ').slice(1, 3).join(' '))).toEqual(['clock: write', 'lead writes', 'clock: closed']);
    expect(await day('talks')).toEqual(silent);
    expect(await day('receives')).toEqual(silent);
  });

  it('a message arrives in the same wake-up, and one whose wake-up was missed arrives in the next', async () => {
    const hall = new Hall(8), got: string[] = [];
    const door = { join: async (h: Uint8Array) => hall.join(h), read: async (r: number, k: Uint8Array[]) => hall.read(r, k), write: async (r: number, f: number, w: Uint8Array, e: Uint8Array) => hall.write(r, f, w, e) };
    const [a, b] = [new BlindClient(8, door, door), new BlindClient(8, door, door, (e) => { if (e.type === 'text') got.push(`${round} ${e.text}`); })];
    await a.join(); await b.join();
    const secret = random(32); let round = 1;
    a.talk(0, secret, 'a', b.boxes[0], 1); b.talk(0, secret, 'b', a.boxes[0], 1);
    for (; round <= 9; round++) {
      hall.begin(round);
      if (round === 2) a.say(0, 'on time');
      if (round === 5) a.say(0, 'while you were away');
      let close = () => {}; const closed = new Promise<void>((ok) => { close = ok; });
      const there = [a, ...(round >= 5 && round <= 7 ? [] : [b])].map((p) => p.wake(round, async () => {}, () => closed));
      await new Promise((ok) => setTimeout(ok)); hall.close(); close();
      await Promise.all(there);
    }
    expect(got).toEqual(['2 on time', '8 while you were away']);
  });

  it('keeps the round and the wake-up on one clock', () => {
    expect(roundMsFor(20)).toBe(1_200_000);
    expect(roundsToCatchUp(20, roundMsFor(20))).toBe(1);
    expect(roundsToCatchUp(20, 2_000)).toBe(600);
    expect(retentionMin(20)).toBe(120);
  });
});

describe('what it costs, from the sizes of the protocol', () => {
  it('writes and reads the same bytes at every wake-up, and the write counts', () => {
    expect(bytesPerWake(10, 1)).toBe(1068 + 2 * (340 + 1056));
    expect(bytesPerWake(10)).toBe(1068 + 2 * ROUNDS_READ * (340 + 1056));
    expect(bytesPerWake(16, 1)).toBe(1068 + 2 * (748 + 1056));
    expect(Math.round(kbPerDay(20, 10))).toBe(1253);
  });

  it('spends battery on waking the radio, and less the longer it sleeps', () => {
    expect(+batteryPctDay(20, 10).toFixed(2)).toBe(2.94);
    const all = WAKE_PERIODS_MIN.map((p) => batteryPctDay(p, 10));
    expect([...all].sort((a, b) => b - a)).toEqual(all);
  });

  it('a radio kept up for ten hours is the whole battery, which is what the first design did', () => {
    expect(fullSpeedPctDay(10.4)).toBeGreaterThan(90);
    expect(fullSpeedPctDay(1)).toBeGreaterThan(3 * batteryPctDay(20, 10));
  });

  it('a long text takes as many wake-ups as the real envelopes say', () => {
    for (const bytes of [1, 216, 217, 500, 1000, 2000]) {
      const secret = random(32), a = new Talk(secret, 'a', 1), b = new Talk(secret, 'b', 1);
      a.say('x'.repeat(bytes));
      let wakes = 0;
      for (let arrived = false; !arrived; ) { wakes++; const [ea, eb] = [a.seal(wakes), b.seal(wakes)]; arrived = !!b.open(wakes, ea)?.texts.length; a.open(wakes, eb); }
      expect(wakesForText(bytes), `${bytes} bytes`).toBe(wakes);
    }
  });
});

describe('how long a message waits', () => {
  it('a wake-up dropped is paid twice: the writer waits for theirs and the reader for theirs', () => {
    expect(waitMeanMin(20)).toBe(10);
    expect(waitPct95Min(20)).toBe(19);
    let seed = 7; const coin = () => { seed = (Math.imul(seed, 1_103_515_245) + 12_345) >>> 0; return (seed >>> 8) / 2 ** 24; };
    for (const delivered of [0.67, 0.33]) {
      const waits = Array.from({ length: 60_000 }, () => { let w = coin() * 20; for (let side = 0; side < 2; side++) while (coin() > delivered) w += 20; return w; }).sort((a, b) => a - b);
      expect(Math.abs(waits.reduce((a, b) => a + b) / waits.length / waitMeanMin(20, delivered) - 1)).toBeLessThan(0.03);
      expect(Math.abs(waits[57_000] / waitPct95Min(20, delivered) - 1)).toBeLessThan(0.03);
    }
  });

  it('Apple lets two an hour through at most, so asking for what arrives beats asking for more', () => {
    for (const p of WAKE_PERIODS_MIN) expect((appleShare(p) * 60) / p).toBeLessThanOrEqual(APPLE_WAKES_PER_HOUR + 1e-9);
    expect(appleShare(30)).toBe(1);
    const mean = (p: number) => waitMeanMin(p, appleShare(p));
    expect(mean(30)).toBe(15);
    for (const p of WAKE_PERIODS_MIN) expect(mean(p), `${p} min`).toBeGreaterThanOrEqual(mean(30));
  });
});

describe('the numbers we publish', () => {
  const paper = readFileSync('docs/research/WAKEUP_PRIVACY.md', 'utf8');
  const row = (start: string) => paper.split('\n').find((l) => l.startsWith(start))!.split('|').map((c) => parseFloat(c.replace(/[*,]/g, '')));

  it('are the ones in the tables of the document, one by one', () => {
    const names = { today: "| today's messengers |", open: '| timetable, full speed when open |', decoys: '| + decoy sessions, our first design |', one: '| **one speed** |' } as const;
    for (const m of MEASURED) { expect(row(names[m.name])[2], m.name).toBe(m.day14); expect(row(names[m.name])[4], m.name).toBe(m.day90); }
    for (const p of WAKE_PERIODS_MIN) {
      const [, , wakes, battery, kb, mean, mean2] = row(`| ${p} min |`);
      expect(wakes, `${p} min`).toBe(wakesPerDay(p));
      expect(Math.abs(battery - batteryPctDay(p, 10)), `${p} min`).toBeLessThan(0.011);
      expect(Math.abs(kb - kbPerDay(p, 10)), `${p} min`).toBeLessThan(1);
      expect(mean, `${p} min`).toBe(waitMeanMin(p));
      expect(mean2, `${p} min`).toBe(Math.round(waitMeanMin(p, appleShare(p))));
    }
    expect(paper).toContain(`${GAP_S} seconds`);
  });

  it('say that one speed is chance, and that the first design is not', () => {
    expect(measured('one').day90).toBe(+(100 / 255).toFixed(1));
    expect(measured('one').day14).toBe(measured('one').day90);
    expect(measured('decoys').day90).toBeGreaterThan(10 * measured('one').day90);
  });
});
