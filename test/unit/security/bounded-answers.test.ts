/** Text that somebody else writes costs a time that has a limit (26 Dec 2026). The page of a link: html-head.test.ts. The answer of a push service: push/deliver.test.ts. */
import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { previewText } from '@/lib/push/previewText';

vi.mock('@/lib/security/requireWallet', () => ({ requireWallet: async () => ({ walletAddress: `0x${'a'.repeat(40)}` }) }));
vi.mock('@/lib/ops/counters', () => ({ bumpCounter: async () => {} }));
import { POST as report } from '@/app/api/chat/delivery-report/route';

const fastest = async (run: () => unknown) => { let best = Infinity; for (let i = 0; i < 3; i++) { const t = performance.now(); await run(); best = Math.min(best, performance.now() - t); } return best; };
/**
 * Ten times the text may cost ten times as long, never a hundred. Compared with itself and not with a clock: a busy computer of the CI
 * went over a fixed limit of 50 ms with nothing wrong. Under 50 ms there is nothing to compare.
 */
const expectStraight = async (run: (length: number) => unknown, length: number) => {
  const short = await fastest(() => run(length / 10)), long = await fastest(() => run(length));
  expect(long).toBeLessThan(Math.max(50, 30 * short));
};
afterEach(() => { vi.restoreAllMocks(); });

describe('text of others', () => {
  it('the notice of a message: its start, without the mark of a reply', () => {
    expect(previewText('__REPLY__abc::Hello')).toBe('Hello');
    expect(previewText('Hello')).toBe('Hello');
    expect(previewText('x'.repeat(5_000))).toHaveLength(100);
  });
  it.each<[string, (n: number) => string]>([
    ['only marks', (n) => '_'.repeat(n)],
    ['replies to replies', (n) => '__A__'.repeat(n / 5)],
    ['a mark that never closes', (n) => `__${'A'.repeat(n)}`],
    ['a reply and a long text', (n) => `__A__${'x'.repeat(n)}`],
  ])('and it does not depend on how long the message is: %s', async (_, text) => {
    await expectStraight((n) => previewText(text(n)), 30_000);
  });
  it('a report of a delivery problem, as long as it may be', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const send = async (n: number) => {
      const body = JSON.stringify({ kind: 'send_failed', error: 'Some(Cursor {'.repeat(n / 13) });
      expect((await report(new NextRequest('http://localhost/api/chat/delivery-report', { method: 'POST', body, headers: { 'content-type': 'application/json' } }))).status).toBe(204);
    };
    await expectStraight(send, 62_400);
  });
});
