/**
 * lib/wire/log.ts: what the person has to know about the log of accounts (docs/protocol/WIRE_SPEC.md §12 in Ledger-Chat-Wire).
 *
 * The message server says which devices each person has, and it could keep to itself that a stolen one was taken out. With the key of the log
 * the engine believes nothing of that without its proof. When a proof does not hold, the engine lets nobody new in and says so with a note;
 * this turns it into one of three things, and the chat shows it (components/chat/DeviceLogBanner.tsx).
 */
import type { WireHead, WireLink } from './core';

export type LogNews =
  /** Two lists of devices, both signed by the server, that cannot both be true. It does not go away: it is the proof. */
  | { what: 'two'; evidence: [WireHead, WireHead] }
  /** The server has not proven which devices somebody has. Until it does, nobody new comes in. */
  | { what: 'unproven' }
  /** The server began its list again. It is what happens when it is put back from a copy. */
  | { what: 'again' };

/** What the engine writes when the server began again (wire-core, log.rs). Anything else of no group is a proof that did not hold. */
const AGAIN = 'the server began its log of accounts again';
const ofNoGroup = (group: string) => /^0+$/.test(group);

export async function whatLogSays(link: WireLink, noted: boolean): Promise<LogNews | null> {
  const { two } = await link.call('log', {});
  if (two) return { what: 'two', evidence: two };
  // The others are of the moment: what was written another day is not shown again.
  if (!noted) return null;
  const last = (await link.call('troubles', {})).filter((t) => ofNoGroup(t.group)).at(-1);
  return { what: last?.what === AGAIN ? 'again' : 'unproven' };
}

let now: LogNews | null = null;
const listeners = new Set<() => void>();
function set(n: LogNews | null) {
  if (now?.what === 'two' && n?.what !== 'two' && n !== null) return; // the worst stays
  now = n;
  listeners.forEach((l) => l());
}
export const logNews = {
  get: () => now,
  subscribe: (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; },
  /** The person has read it. Two lists come back the next time that the chat opens. */
  read: () => set(null),
};

/** From the moment that the engine opens. Without an answer it says the less certain of the three, and not nothing. */
export function tellLog(link: WireLink): void {
  const look = (noted: boolean) => whatLogSays(link, noted).then((n) => { if (n) set(n); }, () => { if (noted) set({ what: 'unproven' }); });
  link.onNote((n) => { if (n.kind === 'log') void look(true); if (n.kind === 'in') void look(false); });
  void look(false);
}
