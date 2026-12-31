/** 31 Dec 2026: the ZKPassport verifier was broken for half a day, /api/health said `ok: true` and the operator was told nothing. */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const load = vi.hoisted(() => vi.fn());
vi.mock('@/lib/personhood/verify', () => ({ loadZkPassportSdk: load }));
vi.mock('@/lib/prisma', () => ({ prisma: { $queryRaw: async () => [] } }));
vi.mock('@/lib/redis/client', () => ({ checkRedisHealth: async () => ({ ok: true, mode: 'real', latencyMs: 1 }), isRedisRequiredInCluster: () => false }));

const works = { ZKPassport: class { createQuery() { const q: any = new Proxy({}, { get: (_t, k) => (k === 'done' ? () => ({}) : () => q) }); return q; } } };
const settle = () => vi.advanceTimersByTimeAsync(10);

describe('the verifier of this server', () => {
  beforeEach(() => { vi.resetModules(); vi.useFakeTimers(); load.mockReset(); vi.spyOn(console, 'error').mockImplementation(() => {}); vi.stubEnv('PERSONHOOD_REQUIRED', ''); vi.stubEnv('DATABASE_URL', 'postgresql://x'); vi.stubEnv('REDIS_URL', 'redis://x'); });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });
  const health = async (query = '') => { const { GET } = await import('@/app/api/health/route'); const r = await GET(new Request(`https://ledgerchat.org/api/health${query}`)); return { http: r.status, body: await r.json() }; };

  it('broken: the health says so and still answers 200, so nobody restarts a server that works', async () => {
    load.mockRejectedValue(new Error('Unexpected module status 0'));
    const { verifierState } = await import('@/lib/personhood/verifier-check');
    expect(verifierState()).toBe('loading');
    await settle();
    expect(verifierState()).toBe('broken');
    const { http, body } = await health();
    expect([http, body.ok, body.degraded.includes('zkpassport'), body.services.zkpassport.status]).toEqual([200, false, true, 'BROKEN']);
    expect((await health('?strict=1')).http).toBe(503);
  });

  it('is tried again after a minute, and not at each question', async () => {
    load.mockRejectedValueOnce(new Error('no')).mockResolvedValue(works);
    const { verifierState } = await import('@/lib/personhood/verifier-check');
    verifierState(); await settle();
    for (let n = 0; n < 5; n++) verifierState();
    await settle(); expect(load).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(61_000);
    verifierState(); await settle();
    expect(verifierState()).toBe('ready');
    await vi.advanceTimersByTimeAsync(3_600_000); verifierState(); await settle();
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('loading is not broken, and switched off is neither', async () => {
    load.mockReturnValue(new Promise(() => {}));
    await import('@/lib/personhood/verifier-check').then((m) => m.verifierState()); await settle();
    expect((await health()).body.degraded).not.toContain('zkpassport');
    vi.stubEnv('PERSONHOOD_REQUIRED', 'off');
    const { verifierState } = await import('@/lib/personhood/verifier-check');
    expect(verifierState()).toBe('off');
  });

  it('its outage wakes the operator up, in words', async () => {
    const { WATCHED, message } = await import('@/lib/ops/watch');
    expect(WATCHED).toContain('zkpassport');
    const told = [{ key: 'zkpassport', detail: 'Verifier could not be loaded' }];
    expect(message(told, [], { zkpassport: { since: 0, seen: 2, toldAt: 0 } }, 600_000)?.title).toBe('Nadie puede verificarse con ZKPassport');
  });
});

it('a built server that leaves to Node a package that Node cannot load does not pass', { timeout: 60_000 }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'starts-'));
  const run = (name: string) => {
    mkdirSync(join(dir, 'server', 'app'), { recursive: true });
    writeFileSync(join(dir, 'server', 'app', 'page.js'), `/***/ ((module) => {\nmodule.exports = import("${name}");;\n`);
    const r = spawnSync(process.execPath, ['scripts/ops/starts.mjs', '--only-packages', dir], { encoding: 'utf8' });
    return { code: r.status, out: r.stdout };
  };
  try {
    // The one of that day, by its own name; and one that loads.
    expect(run('@zkpassport/sdk')).toMatchObject({ code: 1, out: expect.stringContaining('FAIL Node loads @zkpassport/sdk: ERR_UNSUPPORTED_DIR_IMPORT') });
    expect(run('zod')).toMatchObject({ code: 0, out: expect.stringContaining('ok   Node loads zod') });
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
