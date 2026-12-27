/**
 * What the pages may run, and the collector of what a browser blocked (app/api/security/csp-report/route.ts).
 *
 * The collector answered 400 to every good report: a 204 cannot carry a body, so building the answer threw and the catch said "invalid".
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { POST } from '@/app/api/security/csp-report/route';
import { buildCsp } from '@/middleware';

const send = (body: string) =>
  POST(new NextRequest('https://ledgerchat.org/api/security/csp-report', { method: 'POST', headers: { 'content-type': 'application/csp-report' }, body }));

afterEach(() => vi.restoreAllMocks());

describe('the collector of blocked content', () => {
  it('takes a good report and answers 204 with nothing inside', async () => {
    const log = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const res = await send(JSON.stringify({ 'csp-report': { 'blocked-uri': 'https://evil.example/x.js', 'violated-directive': 'script-src', 'script-sample': 'my secret words' } }));
    expect(res.status).toBe(204);
    expect(await res.text()).toBe('');
    expect(log).toHaveBeenCalledTimes(1);
    expect(String(log.mock.calls[0][1])).toContain('https://evil.example/x.js');
    expect(String(log.mock.calls[0][1])).not.toContain('my secret words');
  });

  it('still says no to what is not a report', async () => {
    const log = vi.spyOn(console, 'warn').mockImplementation(() => {});
    for (const bad of ['not json', 'null']) expect((await send(bad)).status).toBeGreaterThanOrEqual(400);
    expect(log).not.toHaveBeenCalled();
  });
});

describe('the scripts a page may run', () => {
  it('come from this site and from nobody else', () => {
    const sources = /script-src ([^;]*);/.exec(buildCsp('abc', false))?.[1].split(' ');
    expect(sources).toEqual(["'self'", "'nonce-abc'", "'wasm-unsafe-eval'"]);
  });
});
