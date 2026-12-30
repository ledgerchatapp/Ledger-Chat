/**
 * A copy of the app at another address, to try things on (lib/site/test-copy.ts). What matters: ledgerchat.org is never taken for one, a
 * copy is never taken for ledgerchat.org, and without the variable nothing changes.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it, vi } from 'vitest';
import { appHost, testCopy } from '@/lib/site/test-copy';

const at = createRequire(import.meta.url)('../../../scripts/test-copy.js') as (v?: string) => string;
const COPY = 'https://copia.up.railway.app';

describe('a test copy of the app', () => {
  it('is one only at a whole https address that is not ours', () => {
    expect(at(undefined)).toBe('');
    expect(at('')).toBe('');
    expect(at(COPY)).toBe(COPY);
    expect(at(`${COPY}/`)).toBe(COPY);
    for (const bad of ['copia', 'http://copia.app', `${COPY}/chat`, `${COPY}?a=1`, 'https://a:b@copia.app', 'https://ledgerchat.org', 'https://www.ledgerchat.org', 'https://prueba.ledgerchat.org']) {
      expect(() => at(bad), bad).toThrow(/LEDGER_TEST_COPY/);
    }
  });

  it('asks a wallet to open itself, and without the variable ledgerchat.org', async () => {
    expect([testCopy(''), testCopy(undefined), testCopy(COPY)]).toEqual([null, null, COPY]);
    expect([appHost(null), appHost(COPY)]).toEqual(['ledgerchat.org', 'copia.up.railway.app']);
    vi.stubEnv('NEXT_PUBLIC_TEST_COPY', COPY);
    vi.resetModules();
    const m = await import('@/lib/wallet/mobileWallet');
    expect(m.METAMASK_IOS_APP_URL).toBe('metamask://dapp/copia.up.railway.app');
    expect(m.METAMASK_ANDROID_APP_URL).not.toContain('ledgerchat');
    const robots = (await import('@/app/robots')).default();
    expect(robots.rules).toEqual({ userAgent: '*', disallow: '/' });
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('takes requests from its own pages, and not from those of ledgerchat.org', async () => {
    const { checkCsrf } = await import('@/middleware');
    const { NextRequest } = await import('next/server');
    const from = (origin: string) => checkCsrf(new NextRequest(`${COPY}/api/x`, { method: 'POST', headers: { origin } }))?.status ?? 'in';
    // next.config.js writes the address of the copy here when it builds.
    vi.stubEnv('NEXT_PUBLIC_APP_URL', COPY);
    expect([from(COPY), from('https://ledgerchat.org')]).toEqual(['in', 403]);
    vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://ledgerchat.org');
    expect([from(COPY), from('https://ledgerchat.org')]).toEqual([403, 'in']);
    vi.unstubAllEnvs();
    expect(readFileSync('next.config.js', 'utf8')).toContain('NEXT_PUBLIC_APP_URL: testCopy || process.env.NEXT_PUBLIC_APP_URL');
  });

  it('can be entered on the days it is for, and does not say that it is under maintenance', async () => {
    // The guide is what the operator copies into Railway, so the guide is what is tried.
    const guide = Object.fromEntries([...readFileSync('docs/wire/COPIA_DE_PRUEBA.md', 'utf8').matchAll(/^\| `([A-Z_]+)` \| `?([^`|. ]+)/gm)].map((m) => [m[1], m[2]]));
    expect(guide.NEXT_PUBLIC_WIRE).toBe('on');
    const { personhoodEnforced } = await import('@/lib/personhood/config');
    const { chatWithoutDocument, documentNeededFor } = await import('@/lib/access/chat-without-document');
    const asked = (g: Record<string, string>) => documentNeededFor('/chat', chatWithoutDocument(g.NEXT_PUBLIC_CHAT_WITHOUT_DOCUMENT ?? '', g.NEXT_PUBLIC_HUMAN_GATE ?? ''));
    expect(personhoodEnforced(Date.parse('2027-01-08T09:00:00Z'), undefined)).toBe(true); // from 1 January the chat asks for a document,
    expect(asked({})).toBe(true);
    expect(asked(guide)).toBe(false); // and with what the guide says it does not, as at ledgerchat.org
    expect(guide.PERSONHOOD_REQUIRED).toBeUndefined();
    // Signing in counts as broken without these two (lib/status/summary.ts), and then the notice of maintenance covers the chat.
    const start = readFileSync('start.sh', 'utf8');
    const part = start.slice(start.indexOf('SECRETS="'), start.indexOf('# STRICT_START=1'));
    const run = (env: Record<string, string>) => execFileSync('sh', ['-c', `${part}\nprintf '%s,%s' "$JWT_SECRET" "$PERSONHOOD_ID_SECRET"`], { env: { PATH: process.env.PATH!, ...env }, encoding: 'utf8' }).split(',');
    for (const s of run({ LEDGER_TEST_COPY: COPY, DATABASE_URL: 'postgres://a:b@c/d' })) expect(s).toMatch(/^[0-9a-f]{64}$/);
    expect(run({ DATABASE_URL: 'postgres://a:b@c/d' })[1]).toBe(''); // ledgerchat.org is never given one: an invented one would let a person in twice
  });

  it('starts with secrets that are always the same for its database, and gives none to ledgerchat.org', () => {
    const start = readFileSync('start.sh', 'utf8');
    const part = start.slice(start.indexOf('SECRETS="'), start.indexOf('# STRICT_START=1'));
    const run = (env: Record<string, string>) => execFileSync('sh', ['-c', `${part}\nprintf '%s ' "$JWT_SECRET" "$NEXTAUTH_SECRET" "$AGENT_KEY_PEPPER"`], { env: { PATH: process.env.PATH!, ...env }, encoding: 'utf8' }).trim().split(' ');
    const one = run({ LEDGER_TEST_COPY: COPY, DATABASE_URL: 'postgres://a:b@c/d', JWT_SECRET: 'mine' });
    expect(one[0]).toBe('mine');
    expect(one[1]).toMatch(/^[0-9a-f]{64}$/);
    expect(one[2]).not.toBe(one[1]);
    expect(run({ LEDGER_TEST_COPY: COPY, DATABASE_URL: 'postgres://a:b@c/d', JWT_SECRET: 'mine' })).toEqual(one);
    expect(run({ LEDGER_TEST_COPY: COPY, DATABASE_URL: 'postgres://a:x@c/d', JWT_SECRET: 'mine' })[1]).not.toBe(one[1]);
    expect(run({ DATABASE_URL: 'postgres://a:b@c/d' }).join('')).toBe('');
  });
});
