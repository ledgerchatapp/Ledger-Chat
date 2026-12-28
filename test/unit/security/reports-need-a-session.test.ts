/**
 * The three reports that pages send (messages, devices, payments) answer 204 to anybody, so the answer says nothing about who may
 * count. Without a session nothing is counted: the figures of /status and the alerts to the operator come from there, and somebody
 * outside could make up failures or hide them. surface.test.ts sees in the source that the control is there; this sees that it works.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const bump = vi.hoisted(() => vi.fn(async () => {}));
vi.mock('@/lib/session', () => ({ getSession: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: {} }));
vi.mock('@/lib/ops/counters', () => ({ bumpCounter: bump }));
vi.mock('@/lib/security/rateLimiter', () => ({ checkRateLimit: async () => ({ allowed: true }) }));

import { NextRequest } from 'next/server';
import { getSession } from '@/lib/session';
import { SYNC_CODES } from '@/lib/sync/telemetry-codes';

const REPORTS = [
  ['/api/chat/delivery-report', () => import('@/app/api/chat/delivery-report/route'), { kind: 'send_failed', error: 'x', env: 'production' }],
  ['/api/chat/sync-report', () => import('@/app/api/chat/sync-report/route'), { code: SYNC_CODES[0] }],
  ['/api/wallet/payment-report', () => import('@/app/api/wallet/payment-report/route'), { stage: 'failed', network: 'mainnet', kind: 'send', reason: 'other' }],
] as const;

describe.each(REPORTS)('%s', (url, load, body) => {
  const send = async () => {
    const { POST } = await load();
    return POST(new NextRequest(`http://localhost${url}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-wallet-address': `0x${'1'.repeat(40)}` }, body: JSON.stringify(body) }));
  };
  beforeEach(() => { bump.mockClear(); vi.spyOn(console, 'warn').mockImplementation(() => {}); });

  it('counts nothing without a session', async () => {
    vi.mocked(getSession).mockResolvedValue(null);
    expect((await send()).status).toBe(204);
    expect(bump).not.toHaveBeenCalled();
  });
  it('counts with one', async () => {
    vi.mocked(getSession).mockResolvedValue({ userId: `0x${'2'.repeat(40)}`, email: '', type: 'access' } as never);
    expect((await send()).status).toBe(204);
    expect(bump).toHaveBeenCalled();
  });
});
