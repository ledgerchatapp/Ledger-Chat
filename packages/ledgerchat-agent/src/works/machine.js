// What a session of Anthropic means for the person, as one table. Pure: no clock, no network (test/works-machine.test.js has a row for each).

/** How a grader's verdict is still on its way. */
const OPEN = new Set(['pending', 'running', 'evaluating']);
/** A session that is idle while its grader has not answered is given this long before its answer is taken as it is. */
export const GRADER_WAIT_MS = 10 * 60_000;

/**
 * @param s { status, idle: type of the newest pause not yet acted on | null, outcome: result | null, asks: decisions waiting,
 *            stopping: the owner pressed Stop, idleFor: ms since that pause }
 * @returns { state, why? } — `why` is a key of notices.js.
 */
export function read(s) {
  if (s.status === 'terminated') return { state: s.stopping ? 'stopped' : 'failed', why: s.stopping ? 'stopped' : 'ended' };
  if (s.status === 'running' || s.status === 'rescheduling' || !s.idle) return { state: 'working' };
  if (s.stopping) return { state: 'stopped', why: 'stopped' };
  switch (s.idle) {
    case 'budget_reached': return { state: 'parked', why: 'parked' };
    case 'refusal': return { state: 'failed', why: 'refused' };
    case 'retries_exhausted': return { state: 'failed', why: 'busy' };
    // Nothing in version 1 waits for a permission: if it does, it would wait all night. Say so instead.
    case 'requires_action': return { state: 'failed', why: 'blocked' };
    case 'end_turn':
      if (s.asks > 0) return { state: 'asks' };
      if (OPEN.has(s.outcome) && (s.idleFor ?? 0) < GRADER_WAIT_MS) return { state: 'working' };
      if (s.outcome === 'satisfied') return { state: 'ready' };
      return { state: 'ready', why: s.outcome === 'max_iterations_reached' || s.outcome === 'failed' ? 'unmet' : 'unchecked' };
    default: return { state: 'failed', why: 'ended' };
  }
}
