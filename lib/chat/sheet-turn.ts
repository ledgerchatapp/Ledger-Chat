/**
 * Sheets that open by themselves, one at a time. On 28 December 2026 a computer that had just been linked opened two at once on the
 * phone, one over the other: «New device on your account» and «Is this new device yours?».
 *
 * The first that asks stays until it is answered: another one never takes its place under the person's finger. And between one and
 * the next there is a moment, so that a double tap on the first does not answer the second, which may be about who gets in.
 */
import { useEffect, useSyncExternalStore } from 'react';

export const BETWEEN_MS = 600;
let waiting: string[] = [];
let holder: string | null = null;
let pause: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();
const give = () => { pause = null; holder = waiting[0] ?? null; for (const f of [...listeners]) f(); };

/** Asks for the screen. What it answers gives it back. */
export function askForTurn(id: string): () => void {
  waiting.push(id);
  if (holder === null && !pause) give();
  let done = false;
  return () => {
    if (done) return;
    done = true;
    const i = waiting.indexOf(id);
    if (i >= 0) waiting = [...waiting.slice(0, i), ...waiting.slice(i + 1)];
    if (holder !== id || waiting.includes(id)) return;
    holder = null;
    for (const f of [...listeners]) f();
    pause = setTimeout(give, BETWEEN_MS);
  };
}
export const whoseTurn = (): string | null => holder;
const listen = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

/** Whether this sheet may show itself now. `wants`: it has something to say. */
export function useSheetTurn(id: string, wants: boolean): boolean {
  useEffect(() => (wants ? askForTurn(id) : undefined), [id, wants]);
  return useSyncExternalStore(listen, whoseTurn, () => null) === id && wants;
}
