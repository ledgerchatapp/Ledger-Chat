/**
 * «Not now» to «Is this new device yours?»: quiet for a day, about that device only (30 Dec 2026). It was kept in memory, so
 * the question came back over the list each time the chat was opened. A day: long enough not to be closed without reading it,
 * short enough that a device that reads your messages is not forgotten. Any other new device asks at once. On this device only.
 */
export const LATER_MS = 24 * 3_600_000;
const KEY = 'hl.same-person.later.v1';

const read = (): Record<string, number> => {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { return {}; }
};
// A time ahead of the clock counts for nothing: it could keep the question quiet for good.
const quiet = (at: unknown, now: number) => typeof at === 'number' && at <= now && now - at < LATER_MS;

/** «Answer now», in Linked devices: the question comes back at once. */
export const ANSWER_NOW_EVENT = 'hl:same-person:answer-now';
export function answerNow(owner: string, device: string): void {
  const { [`${owner}:${device}`]: _was, ...rest } = read();
  try { localStorage.setItem(KEY, JSON.stringify(rest)); } catch { /* blocked: nothing was kept */ }
  window.dispatchEvent(new CustomEvent(ANSWER_NOW_EVENT, { detail: device }));
}

export const isPutOff = (owner: string, device: string, now = Date.now()): boolean => quiet(read()[`${owner}:${device}`], now);
export function putOff(owner: string, device: string, now = Date.now()): void {
  const kept = Object.fromEntries(Object.entries(read()).filter(([, at]) => quiet(at, now)));
  try { localStorage.setItem(KEY, JSON.stringify({ ...kept, [`${owner}:${device}`]: now })); } catch { /* full or blocked: quiet while the chat is open */ }
}
