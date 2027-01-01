/**
 * Wake-ups that say nothing (docs/research/WAKEUP_PRIVACY.md).
 *
 * Hiding which box a phone reads is useless if the moment it reads says who wrote to it. Here there is one speed: every
 * device wakes at the same minutes and does the same each time, with the application open or closed, with a message or
 * without one. What the network sees is fixed by the clock, so it cannot tell a conversation from a silence.
 *
 * Nothing here decides anything about a conversation. That is the point: no input of any function in this file depends
 * on what anybody said, nor on whether anybody is looking at the screen.
 */
import { KEEP_ROUNDS } from './params';
import { ANSWER_SIZE, WRITE_SIZE, readSize } from './wire';
import { WORDS } from './talk';

/** Minutes between wake-ups. Twenty is three an hour, the most Apple's documentation allows; fewer arrive (appleShare). */
export const WAKE_PERIOD_MIN = 20;
export const WAKE_PERIODS_MIN = [5, 10, 15, 20, 30, 60] as const;

/**
 * The round and the wake-up are one clock. A round shorter than the period would force a phone to read every round it
 * slept through not to miss a message: at a round of 2 s and a wake-up every 20 minutes that is 600 rounds a wake-up.
 */
export const roundMsFor = (periodMin: number) => periodMin * 60_000;
export const roundsToCatchUp = (periodMin: number, roundMs: number) => Math.max(1, Math.round((periodMin * 60_000) / roundMs));
/** How long the hall still holds a message when the round is the wake-up. */
export const retentionMin = (periodMin: number) => periodMin * KEEP_ROUNDS;

/** The wake-up that covers an instant, and the next one. Both from the clock alone. */
export const wakeIndex = (periodMin: number, epochMs: number) => Math.floor(epochMs / (periodMin * 60_000));
export const wakeAt = (periodMin: number, index: number) => index * periodMin * 60_000;
export const nextWakeMs = (periodMin: number, epochMs: number) => wakeAt(periodMin, wakeIndex(periodMin, epochMs) + 1);
export const wakesPerDay = (periodMin: number) => Math.round(1440 / periodMin);

/**
 * A wake-up writes, waits for the round to close, and reads. Always the last six rounds, which is all the hall keeps, so a
 * wake-up that the platform dropped loses nothing and the next one looks like any other.
 */
export const ROUNDS_READ = KEEP_ROUNDS;
/** Seconds between writing and reading. Proposed, never tried on a mobile network. */
export const GAP_S = 4;

/** Bytes on the wire for one wake-up, both servers together, read off the sizes of the protocol. Bodies only. */
export const bytesPerWake = (bits: number, rounds = ROUNDS_READ) => WRITE_SIZE + 2 * rounds * (readSize(bits) + ANSWER_SIZE);
export const kbPerDay = (periodMin: number, bits: number) => (wakesPerDay(periodMin) * bytesPerWake(bits)) / 1024;

/**
 * Battery. MODELLED, never measured: the LTE state machine of Huang et al. (MobiSys 2012) — 0.31 J to promote the radio,
 * 1.06 W while it is up, which is until 11.6 s after the last byte, 0.0025 J/KB — on a battery of 11.5 Wh. What this really
 * counts is how often the radio is woken, and it is worth what that model is worth on a phone nobody has held.
 */
const J_PROMOTE = 0.31, TAIL_S = 11.6, RADIO_W = 1.06, J_PER_KB = 0.0025, BATTERY_WH = 11.5;
export const joulesPerWake = (bits: number) => J_PROMOTE + (GAP_S + TAIL_S) * RADIO_W + (bytesPerWake(bits) / 1024) * J_PER_KB;
export const batteryPctDay = (periodMin: number, bits: number) =>
  (100 * wakesPerDay(periodMin) * joulesPerWake(bits)) / (BATTERY_WH * 3600);
/** The same radio kept up for some hours a day, as a round every two seconds keeps it: what sank the first design. */
export const fullSpeedPctDay = (hours: number) => (100 * hours * 3600 * RADIO_W) / (BATTERY_WH * 3600);

/**
 * How long a message waits, written at any moment. It leaves at the writer's next wake-up and is read at the same one. The
 * platform delivers each wake-up with probability `delivered`, and a dropped one costs a period on each side: the writer's
 * and the reader's. In a conversation it is some minutes more, because answers are written just after a wake-up.
 */
export const waitMeanMin = (periodMin: number, delivered = 1) =>
  periodMin / 2 + (2 * periodMin * (1 - delivered)) / Math.max(delivered, 1e-9);
/** The wait that 95 in 100 messages do not exceed: a uniform part of a period, and the wake-ups dropped on the two sides. */
export const waitPct95Min = (periodMin: number, delivered = 1) => {
  let below = 0;
  for (let dropped = 0; dropped < 100_000; dropped++) {
    const p = (dropped + 1) * delivered ** 2 * (1 - delivered) ** dropped;
    if (below + p >= 0.95) return periodMin * (dropped + (0.95 - below) / p);
    below += p;
  }
  return Infinity;
};

/**
 * Wake-ups until a text of so many bytes has arrived: a part for each box, and the next part leaves when the other side has
 * answered for the one before. At a round every two seconds nobody notices. At one every twenty minutes it is hours.
 */
export const wakesForText = (bytes: number) => 2 * Math.max(1, Math.ceil(bytes / WORDS)) - 1;

/**
 * Apple delivers one or two background wake-ups an hour across every application, and guarantees none of them: this is the
 * share of the timetable that arrives at two an hour. Waking more often than that asks for more and does not get it.
 */
export const APPLE_WAKES_PER_HOUR = 2;
export const appleShare = (periodMin: number) => Math.min(1, (APPLE_WAKES_PER_HOUR * periodMin) / 60);

/**
 * People found, in percent, by the best of 28 attacks: `scripts/blind/presence.c`, 256 people, 20 runs of 14 days and 10 of
 * 90. `one` is pure chance, one in 255, because every phone leaves the same trace and there is nothing to compare.
 */
export interface Measured { readonly name: 'today' | 'open' | 'decoys' | 'one'; readonly day14: number; readonly day90: number }
export const MEASURED: readonly Measured[] = [
  { name: 'today', day14: 99.9, day90: 100.0 },
  { name: 'open', day14: 81.3, day90: 100.0 },
  { name: 'decoys', day14: 2.5, day90: 14.3 },
  { name: 'one', day14: 0.4, day90: 0.4 },
];
export const measured = (name: Measured['name']) => MEASURED.find((m) => m.name === name)!;
