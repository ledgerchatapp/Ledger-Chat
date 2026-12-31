/** What the alarm takes from the state of the site (lib/ops/watch.ts, problemsNow). The list alone was tested, and its filter could be broken without a sound. */
import { describe, expect, it, vi } from 'vitest';

const part = (id: string, state: string, group = 'app') => ({ id, state, group, name: id, detail: `${id} is ${state}`, description: '', impact: '' });
let components: ReturnType<typeof part>[] = [];
vi.mock('server-only', () => ({}));
vi.mock('@/lib/status/summary', () => ({ statusSummary: async () => ({ components }) }));
vi.mock('@/app/api/status/alpha/route', () => ({ GET: async () => new Response(JSON.stringify({ alerts: [] })) }));
vi.mock('@/lib/ops/room', () => ({ readRoom: async () => ({}), roomProblems: () => [] }));
vi.mock('@/lib/ops/github', () => ({ githubProblems: async () => [] }));

const problems = async (now: ReturnType<typeof part>[]) => { components = now; return (await (await import('@/lib/ops/watch')).problemsNow([], {} as never, 0)).map((p) => p.key); };

describe('what wakes the operator', () => {
  it('ZKPassport down, and what cannot be missing', async () => {
    for (const id of ['zkpassport', 'database', 'cache', 'migrations', 'signin']) expect(await problems([part(id, 'outage')])).toEqual([id]);
  });
  it('and not what is loading, slow, of somebody else, or not on the list', async () => {
    expect(await problems([part('zkpassport', 'info'), part('database', 'degraded'), part('zkpassport', 'outage', 'network'), part('something', 'outage')])).toEqual([]);
  });
});
