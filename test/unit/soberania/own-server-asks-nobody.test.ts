/**
 * @vitest-environment node
 * A server of one's own asks nobody by itself. The day with nobody outside (31 Dec 2026) saw two that nobody had written down: the watch, which
 * asked a public node of Aztec every five minutes although there is no wallet there, and Prisma, told of each start.
 */
import { readFileSync } from 'node:fs';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

const asked = vi.hoisted(() => [] as string[]);
vi.mock('@/lib/prisma', () => ({ prisma: { $queryRaw: async () => [{ n: 1 }], $queryRawUnsafe: async () => [] } }));
vi.mock('@/lib/redis/client', () => ({ checkRedisHealth: async () => ({ ok: true }), safeRedisGet: async () => null, safeRedisSet: async () => 'OK', redisClient: new Proxy({}, { get: () => async () => null }) }));
vi.mock('@/lib/ops/counters', async (real) => ({ ...(await real<object>()), readCounters: async () => ({}) }));
vi.mock('@/lib/personhood/new-count', async (real) => ({ ...(await real<object>()), newVerificationCounts: async () => [] }));
vi.mock('@/lib/stats/campaign-count', () => ({ campaignTotals: async () => ({}) }));
vi.mock('@/lib/ops/schedule', () => ({ jobsNow: async () => [] }));
vi.mock('@/lib/personhood/verify', () => ({ loadZkPassportSdk: async () => ({}) }));

const real = globalThis.fetch;
beforeEach(() => { asked.length = 0; vi.resetModules(); vi.unstubAllEnvs(); globalThis.fetch = (async (u: unknown) => { asked.push(new URL(String((u as Request).url ?? u)).hostname); throw new Error('nobody'); }) as typeof fetch; });
afterAll(() => { globalThis.fetch = real; vi.unstubAllEnvs(); });
const look = async () => {
  const { computeStatus } = await import('@/lib/status/summary'), { GET } = await import('@/app/api/status/alpha/route');
  return { status: await computeStatus(), alpha: await (await GET()).json() };
};

describe('the watch of a server', () => {
  it('of one’s own asks nobody, says nothing of Aztec and raises no alarm for it', async () => {
    vi.stubEnv('NEXT_PUBLIC_SELF_HOST', 'https://chat.example.test');
    const { status, alpha } = await look();
    expect(asked).toEqual([]);
    expect(status.components.map((c) => c.id)).toEqual(expect.arrayContaining(['database', 'cache'])); expect(status.components.filter((c) => c.group === 'aztec')).toEqual([]);
    expect(alpha.alerts).toEqual([]);
  });
  it('ledgerchat.org asks its node, and says when it does not answer', async () => {
    vi.stubEnv('NEXT_PUBLIC_SELF_HOST', '');
    const { status, alpha } = await look();
    expect(asked.length).toBeGreaterThan(0);
    expect(status.components.some((c) => c.id === 'aztec-node')).toBe(true); expect(alpha.alerts.map((a: { key: string }) => a.key)).toContain('node_unreachable');
  });
});

it('Prisma is not told when a server starts, nor when it is built', () => {
  expect(readFileSync('scripts/railway-pre-deploy.js', 'utf8')).toMatch(/const cliEnv = .*CHECKPOINT_DISABLE: '1'/);
  // Each image that has its own words for Next.js has them for Prisma too.
  const docker = readFileSync('Dockerfile', 'utf8');
  expect(docker.match(/CHECKPOINT_DISABLE=1/g)).toHaveLength(docker.match(/NEXT_TELEMETRY_DISABLED=1/g)!.length);
});
