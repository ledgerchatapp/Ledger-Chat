'use client';

/**
 * lib/aztec/deposits/useReading.ts: one value of a screen about money on its way, read from a network that may be slow or away.
 *
 *   - What was read for another account, address or amount is never shown, however late it comes.
 *   - One reading at a time: a slow connection does not pile them up. One that never ends is left behind after a minute.
 *   - A reading that failed keeps the last value and says that it failed, and is tried again: by the clock, when the
 *     connection comes back, and when the person comes back to the page.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

const STUCK_MS = 60_000;
/** After a reading that failed. */
const RETRY_MS = 15_000;

export interface Reading<T> {
  value: T | null;
  /** Why the last reading failed, or null. */
  failed: unknown;
  /** Reads again now. After an action, `fresh` drops a reading that started before it. */
  again: (o?: { fresh?: boolean }) => Promise<void>;
}

/**
 * `read` must be the same function for as long as the question is the same; null when there is nothing to ask.
 * `pace`: how long after this value it is read again, or null for never. `paused`: nothing by itself, only when asked.
 */
export function useReading<T>(read: (() => Promise<T>) | null, pace: (value: T | null) => number | null, paused = false): Reading<T> {
  const [seen, setSeen] = useState<{ of: unknown; value: T | null; failed: unknown }>({ of: null, value: null, failed: null });
  const now = useRef(read);
  now.current = read;
  const live = useRef(true);
  const turn = useRef<{ of: unknown; since: number } | null>(null);
  const again = useCallback(async ({ fresh = false } = {}) => {
    const of = now.current;
    if (!of) return;
    const at = turn.current;
    if (!fresh && at?.of === of && performance.now() - at.since < STUCK_MS) return;
    const mine = { of, since: performance.now() }; // not the clock on the wall, which somebody may set back
    turn.current = mine;
    const still = () => live.current && turn.current === mine && now.current === of;
    try {
      const value = await of();
      if (still()) setSeen({ of, value, failed: null });
    } catch (e) {
      if (still()) setSeen((s) => ({ of, value: s.of === of ? s.value : null, failed: e ?? new Error('not read') }));
    } finally {
      if (turn.current === mine) turn.current = null;
    }
  }, []);
  useEffect(() => { live.current = true; return () => { live.current = false; turn.current = null; }; }, []); // once the screen is gone nothing is written into it
  useEffect(() => { void again(); }, [read, again]);

  const mine = seen.of === read;
  const failed = mine ? seen.failed : null;
  const every = failed ? RETRY_MS : pace(mine ? seen.value : null);
  useEffect(() => {
    if (!read || paused || every === null) return;
    const go = () => { if (document.visibilityState === 'visible') void again(); };
    const id = window.setInterval(go, every);
    window.addEventListener('online', go);
    document.addEventListener('visibilitychange', go);
    return () => { window.clearInterval(id); window.removeEventListener('online', go); document.removeEventListener('visibilitychange', go); };
  }, [read, paused, every, again]);
  return { value: mine ? seen.value : null, failed, again };
}
