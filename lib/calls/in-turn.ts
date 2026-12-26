/**
 * lib/calls/in-turn.ts: one thing at a time on a connection (26 Dec 2026).
 *
 * What a call sends (setParameters), the size of its voice packets (lib/calls/packets.ts) and its path
 * (lib/calls/repath.ts) all change on a connection that is running. A browser refuses the second of two
 * changes made at once: setParameters fails if anything touched the connection since getParameters, and a
 * description set in the middle of another leaves it half negotiated. So each waits for the one before.
 */
const last = new WeakMap<object, Promise<unknown>>();

/** Runs `job` when everything asked before for `pc` is over, whether or not it went well. */
export function inTurn<T>(pc: object, job: () => Promise<T>): Promise<T> {
  const before = last.get(pc) ?? Promise.resolve();
  const mine = before.then(job, job);
  last.set(pc, mine.catch(() => {}));
  return mine;
}
