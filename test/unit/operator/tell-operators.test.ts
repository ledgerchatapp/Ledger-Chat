/** What changes for the operator reaches their open panels, and only theirs (lib/moderation/live.ts, GET /api/chat/events). */
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const OP = `0x${'a'.repeat(40)}`, OTHER = `0x${'b'.repeat(40)}`; const who = vi.hoisted(() => ({ caller: '' }));
vi.mock('@/lib/security/requireWallet', () => ({ requireWallet: async () => ({ walletAddress: who.caller }) }));
vi.mock('@/lib/redis/client', () => ({ createSubClient: () => ({ on() {} }), redisClient: {} }));
vi.mock('@/lib/prisma', () => { const yes = async () => ({ id: 't', ref: 'LC-AAAAAA', category: 'other', priority: 'normal' }); const m = new Proxy({}, { get: () => yes }); return { prisma: new Proxy({}, { get: (_t, k) => (k === '$transaction' ? async () => [] : m) }) }; });
vi.mock('@/lib/support/alert', () => ({ alertOperator: async () => ({}) }));
import { GET } from '@/app/api/chat/events/route';
import { COALESCE_MS } from '@/lib/events/config';
import { tellOperators } from '@/lib/moderation/live';
import { logAction } from '@/lib/moderation/store';
import { addMessage, createTicket, setStatus } from '@/lib/support/store';

async function listen(account: string) {
  who.caller = account; const stop = new AbortController(); const res = await GET(new Request('http://x/api/chat/events', { signal: stop.signal }) as never);
  const reader = res.body!.getReader(); let got = ''; void (async () => { for (;;) { const { value, done } = await reader.read().catch(() => ({ value: undefined, done: true })); if (done) return; got += new TextDecoder().decode(value); } })();
  return { times: () => got.split('event: operator\n').length - 1, text: () => got, stop: () => stop.abort() };
}
beforeEach(() => { vi.useFakeTimers(); vi.stubEnv('ADMIN_ADDRESSES', OP); }); afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);

describe('the event of the operator', () => {
  it('reaches the operator and nobody else, with no data', async () => {
    const op = await listen(OP), other = await listen(OTHER); await tellOperators(); await pass(10); expect([op.times(), other.times()]).toEqual([1, 0]); expect(op.text()).toContain('event: operator\ndata: {}'); op.stop(); other.stop();
  });
  it('a burst is two events, one at once and one at the end, so the last change is never lost', async () => {
    const op = await listen(OP); for (let i = 0; i < 50; i++) { await tellOperators(); await pass(10); } expect(op.times()).toBe(1); await pass(COALESCE_MS); expect(op.times()).toBe(2); await pass(5 * COALESCE_MS); expect(op.times()).toBe(2); op.stop();
  });
  it('a stream that closes leaves no clock behind', async () => { const op = await listen(OP); await tellOperators(); await tellOperators(); op.stop(); await pass(10); expect(vi.getTimerCount()).toBe(0); });
  it('a new ticket, a message, a change of state and any action of moderation tell it', async () => {
    const op = await listen(OP); let n = 0;
    for (const does of [() => createTicket(OTHER, { category: 'other', subject: 's', body: 'b', communityId: null, reportedAddress: null }), () => addMessage('t', 'OPEN', 'user', OTHER, 'hi'), () => setStatus('t', 'RESOLVED'), () => logAction(OP, 'a', 'b', 'c', 'd')]) { await does(); await pass(COALESCE_MS + 10); expect(op.times()).toBe(++n); }
    op.stop();
  });
  it('without an operator nothing is sent', async () => { vi.stubEnv('ADMIN_ADDRESSES', ''); vi.stubEnv('ADMIN_WALLET_ADDRESS', ''); const op = await listen(OP); await tellOperators(); await pass(10); expect(op.times()).toBe(0); op.stop(); });
  it('reports, communities to review and emails tell it after they are written', () => {
    for (const [file, after] of [['app/api/moderation/report/route.ts', 'moderationReport.updateMany'], ['app/api/chat/communities/[id]/route.ts', 'prisma.community.update({ where: { id: communityId }, data })'], ['lib/support/by-email.ts', 'await prisma.$transaction']] as const) {
      const s = readFileSync(file, 'utf8'); expect(s.indexOf(after), file).toBeGreaterThan(0); expect(s.lastIndexOf('void tellOperators()'), file).toBeGreaterThan(s.indexOf(after));
    }
    expect(readFileSync('app/api/chat/communities/route.ts', 'utf8').match(/void tellOperators\(\)/g)).toHaveLength(2);
  });
});
