/** Which servers a page may talk to (lib/security/doors.ts): on a server of one's own, that one alone. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { doors } from '@/lib/security/doors';
import { buildCsp } from '@/middleware';

const read = (csp: string) => Object.fromEntries(csp.split(';').map((d) => d.trim().split(' ')).filter((d) => d[0]).map(([k, ...v]) => [k, v]));

describe('a server of one’s own', () => {
  const csp = read(buildCsp('n', false, 'https://chat.example.test'));
  it('is the only one that its pages may talk to, by any way', () => {
    // Everything that is not said falls on default-src.
    expect(csp['default-src']).toEqual(["'self'"]);
    for (const [name, from] of Object.entries(csp)) for (const v of from) {
      if (/^'/.test(v)) expect(v, name).toMatch(/^'(self|none|nonce-n|wasm-unsafe-eval|unsafe-inline)'$/);
      else expect(['blob:', 'data:', 'mediastream:', 'wss://chat.example.test'], `${name} ${v}`).toContain(v);
    }
    expect(csp['connect-src']).toEqual(["'self'", 'wss://chat.example.test', 'blob:', 'data:']);
    expect(csp['img-src']).toEqual(["'self'", 'data:', 'blob:']); expect(csp['frame-src']).toEqual(["'self'"]); expect(csp['form-action']).toEqual(["'self'"]);
  });
  it('is the one that this build is for, and every page takes the policy from there', () => {
    const src = readFileSync('middleware.ts', 'utf8');
    expect(src).toContain('at: string | null = selfHost()');
    expect(src.match(/'Content-Security-Policy', [^;]*buildCsp\((publicNonce|nonce)\)\);/g)).toHaveLength(2);
  });
});

it('ledgerchat.org stays as it was', () => {
  expect(doors(null)).toEqual([' https: wss:', ' https:', ' https:']);
  expect(buildCsp('n', false, null)).toBe("default-src 'self'; script-src 'self' 'nonce-n' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob: https:; connect-src 'self' https: wss: blob: data:; media-src 'self' blob: mediastream:; frame-src 'self' https:; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self';");
});
