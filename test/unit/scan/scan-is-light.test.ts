/**
 * 31 Dec 2026: /scan waited for the code reader and the wallet libraries before it could be used, and a phone with a wallet and no
 * session was asked for a signature that the server always refused (/api/auth/system-verify answers 410).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { completeSessionHandshake } from '@/lib/scan/sessionHandshake';

const read = (f: string) => readFileSync(f, 'utf8');
const CODE = `https://ledgerchat.org/connect?s=3f2b8c1e-5a4d-4c6b-9e7f-0a1b2c3d4e5f&p=${'A'.repeat(43)}`;

afterEach(() => vi.unstubAllGlobals());

describe('/scan', () => {
  it('the page only names the scanner, which comes in a piece of its own', () => {
    const page = read('app/scan/page.tsx');
    expect([...page.matchAll(/from ['"]([^'"]+)['"]/g)].map((m) => m[1])).toEqual(['next/dynamic']);
    expect(page).toContain("import('@/components/scan/ScanScreen')");
  });

  it('the corners are drawn in the box of the clear square, so that they always surround it', () => {
    const screen = read('components/scan/ScanScreen.tsx');
    expect(screen.match(/<ViewfinderOverlay /g)).toHaveLength(1);
    expect(screen).toMatch(/mask="url\(#viewfinder-mask\)" \/>\s*<\/svg>\s*(?:\{\/\*[^*]*\*\/\}\s*)?<ViewfinderOverlay /);
  });

  it('nothing that links a computer asks a wallet to sign', () => {
    for (const f of ['components/scan/ScanScreen.tsx', 'components/scan/UniversalScanModal.tsx', 'lib/scan/sessionHandshake.ts']) expect(read(f), f).not.toMatch(/signMessage|personal_sign|fetch\('\/api\/auth\/(nonce|system-verify)/);
  });

  it('a wallet with no session is told to sign in, and nothing else is asked of the server', async () => {
    const asked: string[] = [];
    vi.stubGlobal('fetch', async (u: string) => { asked.push(String(u).split('?')[0]); return new Response('{}', { status: 401 }); });
    const r = await completeSessionHandshake(CODE, () => '0x' + 'a'.repeat(40));
    expect(r).toEqual({ ok: false, message: 'Sign in on this phone first, then scan the code again.', needsWallet: true });
    expect(asked).toEqual(['/api/auth/export-jwt', '/api/auth/verify-session']);
  });
});
