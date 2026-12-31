/**
 * The private wallet's cryptography (bb.js 6.0.0) loads its WebAssembly with fetch() of a data: URL.
 * A CSP without `data:` in connect-src blocked it: "AggregateError: 2 of 2 concurrent operations
 * failed: 3 of 3 … Failed to fetch" at PXE.create (production, 12 November 2026).
 */
import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(__dirname, '../../..');

describe('CSP lets the wallet load its WebAssembly', () => {
  it('connect-src allows data: (and keeps wasm-unsafe-eval, blob: workers)', async () => {
    const { buildCsp } = await import('@/middleware');
    for (const dev of [false, true]) {
      const csp = buildCsp('n0nce', dev);
      const connect = /connect-src ([^;]+);/.exec(csp)![1].split(/\s+/);
      expect(connect).toEqual(expect.arrayContaining(["'self'", 'https:', 'wss:', 'blob:', 'data:']));
      expect(csp).toMatch(/script-src [^;]*'wasm-unsafe-eval'/);
      expect(csp).toMatch(/worker-src 'self' blob:/);
      // Nothing else was widened.
      expect(csp).toMatch(/object-src 'none'/);
      expect(csp).toMatch(/default-src 'self'/);
    }
  });

  it('next.config.js emits no second CSP that could conflict with middleware.ts (SEG-H4)', () => {
    // The settings themselves, as Next.js reads them: which addresses get a policy from here.
    const read = "const c = require('./next.config.js'); Promise.resolve(typeof c === 'function' ? c('', {}) : c).then((x) => x.headers()).then((h) => console.log('\\n' + JSON.stringify(h.filter((x) => x.headers.some((y) => /^content-security-policy/i.test(y.key))).map((x) => x.source))))";
    const given = (at: string): string[] => JSON.parse(spawnSync(process.execPath, ['-e', read], { cwd: root, encoding: 'utf8', env: { ...process.env, LEDGER_SELF_HOST: at, LEDGER_TEST_COPY: '' } }).stdout.trim().split('\n').pop()!);
    expect(given('')).toEqual([]);
    // On a server of one's own, only the files that middleware.ts leaves alone (its matcher), for the workers that come in them.
    expect(given('https://chat.example.test')).toEqual(['/_next/static/:path*', '/:file(sw|wake-sw|ledger-sw).js']);
  });
});
