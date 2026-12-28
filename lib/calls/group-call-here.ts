/**
 * lib/calls/group-call-here.ts: whether this device is in a group call, and in which group (28 Dec 2026).
 *
 * Apart from lib/calls/group-call-bus.ts because it is asked on every page of the app: whoever holds the chat open while
 * somebody goes to another page has to know, and must not load for it what reads the signals and closes the sound.
 */
let here: string | null = null;
const watchers = new Set<() => void>();

/** The group whose call this device is in (GroupCallHost), or null. */
export const localGroupCall = (): string | null => here;
export function setLocalGroupCall(groupId: string | null): void {
  const next = groupId ? groupId.toLowerCase() : null;
  if (next === here) return;
  here = next;
  for (const w of [...watchers]) w();
}
/** For useSyncExternalStore. */
export function watchLocalGroupCall(w: () => void): () => void {
  watchers.add(w);
  return () => { watchers.delete(w); };
}
