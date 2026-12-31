/**
 * Ledger Chat on somebody else's server (lib/site/self-host.ts, selfhost/README.md). What matters: ledgerchat.org is never taken for one and
 * nothing changes there; and on one, no page speaks for ledgerchat.org, no money exists, and nothing goes out to a public server.
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PAGES } from '@/lib/seo/routes';
import { selfHost, withHost } from '@/lib/site/self-host';
import { selfHostRoute } from '@/lib/site/self-host-routes';

const at = createRequire(import.meta.url)('../../../scripts/self-host.js') as (v?: string, copy?: string) => string;
const HERE = 'https://chat.example.org';
beforeEach(() => { vi.stubEnv('JWT_SECRET', 'test_secret_key_minimum_32_characters_long_for_ci'); vi.stubEnv('GEOBLOCK_RESTRICTED_COUNTRIES', 'off'); });
afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

describe('its address', () => {
  it('is a whole https address with a name, and never ours', () => {
    expect([at(undefined), at(''), at(HERE), at(`${HERE}/`)]).toEqual(['', '', HERE, HERE]);
    for (const bad of ['chat.example.org', 'http://chat.example.org', `${HERE}/chat`, 'https://a:b@example.org', 'https://192.168.1.4', 'https://[::1]', 'https://ledgerchat.org', 'https://my.ledgerchat.org']) {
      expect(() => at(bad), bad).toThrow(/LEDGER_SELF_HOST/);
    }
    expect(() => at(HERE, 'https://copy.example.app')).toThrow(/two different things/);
  });
  it('wins over the one that the image is built with, in the page and in the server', () => {
    const config = readFileSync('next.config.js', 'utf8');
    expect(config).toContain('if (selfHost) process.env.NEXT_PUBLIC_APP_URL = selfHost;');
    expect(config.indexOf('process.env.NEXT_PUBLIC_APP_URL = selfHost')).toBeLessThan(config.indexOf('NEXT_PUBLIC_APP_URL: testCopy ||'));
    expect(readFileSync('Dockerfile', 'utf8')).toMatch(/^ARG LEDGER_SELF_HOST$/m);
    expect([selfHost(''), selfHost(undefined), selfHost(HERE)]).toEqual([null, null, HERE]);
  });
});

describe('its pages', () => {
  it('none speaks for ledgerchat.org: the ones of a search engine lead to the one of this server', () => {
    const stay = ['/account/delete', '/play', '/guess'];
    for (const [page, kind] of Object.entries(PAGES)) {
      const p = page.replace('[slug]', 'terms');
      if (kind !== 'index' || stay.includes(p) || p === '/') continue;
      expect(selfHostRoute(p), p).toBe('/server');
    }
    for (const p of ['/privacy', '/terms', '/legal/terms', '/docs', '/docs/privacy', '/es/trust', '/de/docs/overview']) expect(selfHostRoute(p), p).toBe('/server');
    expect(selfHostRoute('/')).toBe('/chat');
    for (const p of [...stay, '/chat', '/connect', '/server', '/communities', '/join/ABC', '/u', '/support', '/settings/notifications']) expect(selfHostRoute(p), p).toBeNull();
  });
  it('there is no money: not a page, nor an API', () => {
    for (const p of ['/wallet', '/beta', '/alpha', '/fees', '/dashboard']) expect(selfHostRoute(p), p).toBe('/chat');
    for (const p of ['/api/beta/cusdc/apply', '/api/alpha/redeem', '/api/oxide/pilot', '/api/aztec/node', '/api/payments/x', '/api/wallet/address-book']) expect(selfHostRoute(p), p).toBe('gone');
    for (const p of ['/api/siwe/verify', '/api/server/invite', '/api/wire/token', '/api/chat/attachments', '/api/gifts/free', '/api/aztec/passkeys', '/api/calls/ice']) expect(selfHostRoute(p), p).toBeNull();
  });
  it('the middleware does it there, and on ledgerchat.org nothing of it', async () => {
    const { middleware } = await import('@/middleware');
    const go = async (path: string) => { const r = await middleware(new NextRequest(`${HERE}${path}`, { headers: { accept: 'text/html' } })); return [r.status, r.headers.get('location')]; };
    vi.stubEnv('NEXT_PUBLIC_APP_URL', HERE); vi.stubEnv('NEXT_PUBLIC_SELF_HOST', HERE);
    expect(await go('/')).toEqual([307, `${HERE}/chat`]);
    expect(await go('/docs/terms')).toEqual([307, `${HERE}/server`]);
    expect(await go('/wallet')).toEqual([307, `${HERE}/chat`]);
    expect((await go('/api/beta/cusdc/apply'))[0]).toBe(404);
    expect(await go('/server')).toEqual([200, null]);
    vi.stubEnv('NEXT_PUBLIC_SELF_HOST', '');
    expect(await go('/')).toEqual([200, null]);
    expect(await go('/docs/terms')).toEqual([200, null]);
    expect((await go('/api/beta/cusdc/status'))[0]).toBe(401);
  });
  it('stays out of search engines, and the page of the server does not exist on ledgerchat.org', async () => {
    vi.stubEnv('NEXT_PUBLIC_SELF_HOST', HERE);
    expect((await import('@/app/robots')).default().rules).toEqual({ userAgent: '*', disallow: '/' });
    expect(PAGES['/server']).toBe('app');
    expect(readFileSync('app/server/page.tsx', 'utf8')).toContain('if (!at) notFound();');
  });
});

describe('its words', () => {
  it('send people to this server, and leave alone what only looks like it', async () => {
    expect(withHost('Open ledgerchat.org/connect on your phone.', HERE)).toBe('Open chat.example.org/connect on your phone.');
    expect(withHost('Check that it reads ledgerchat.org', HERE)).toBe('Check that it reads chat.example.org');
    expect(withHost('www.ledgerchat.org.', HERE)).toBe('chat.example.org.');
    for (const s of ['help@ledgerchat.org', 'relay.ledgerchat.org', 'ledgerchat.organisation', 'my-ledgerchat.org']) expect(withHost(s, HERE), s).toBe(s);
    expect(withHost('Open ledgerchat.org', null)).toBe('Open ledgerchat.org');
    vi.stubEnv('NEXT_PUBLIC_SELF_HOST', HERE);
    const { translateWith } = await import('@/lib/i18n/runtime');
    expect(translateWith({ 'Go to ledgerchat.org, {name}': 'Ve a ledgerchat.org, {name}' }, 'Go to ledgerchat.org, {name}', { name: 'Ana' })).toBe('Ve a chat.example.org, Ana');
    expect((await import('@/lib/site/test-copy')).appHost()).toBe('chat.example.org');
  });
});

describe('who it trusts', () => {
  it('takes the signature of its own name, and not the one made for ledgerchat.org', async () => {
    const { resolveSiweDomainForVerification: ask } = await import('@/lib/security/siweNonce');
    vi.stubEnv('NODE_ENV', 'production'); vi.stubEnv('NEXT_PUBLIC_DOMAIN', ''); vi.stubEnv('NEXT_PUBLIC_APP_URL', HERE); vi.stubEnv('NEXT_PUBLIC_SELF_HOST', HERE);
    expect([ask('chat.example.org', null), ask('ledgerchat.org', null), ask('www.ledgerchat.org', null)]).toEqual(['chat.example.org', null, null]);
    vi.stubEnv('NEXT_PUBLIC_SELF_HOST', ''); vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://ledgerchat.org');
    expect([ask('ledgerchat.org', null), ask('chat.example.org', null)]).toEqual(['ledgerchat.org', null]);
  });
  it('asks nobody for a document, whatever the variables say; ledgerchat.org still does', async () => {
    const { personhoodRequired } = await import('@/lib/personhood/config');
    const { chatWithoutDocument } = await import('@/lib/access/chat-without-document');
    vi.stubEnv('NEXT_PUBLIC_SELF_HOST', HERE);
    expect([personhoodRequired(undefined), personhoodRequired('on'), chatWithoutDocument('', '')]).toEqual([false, false, true]);
    vi.stubEnv('NEXT_PUBLIC_SELF_HOST', '');
    expect([personhoodRequired(undefined), personhoodRequired('off')]).toEqual([true, false]);
    expect([chatWithoutDocument('', ''), chatWithoutDocument('on', ''), chatWithoutDocument('on', '1')]).toEqual([false, false, true]);
  });
  it('a call never goes out to Google, Cloudflare or the public PeerJS, also when its relay is down', async () => {
    vi.stubEnv('NEXT_PUBLIC_SELF_HOST', HERE);
    const own = await import('@/lib/calls/media');
    expect(own.FALLBACK_ICE).toEqual([{ urls: ['stun:chat.example.org:3478'] }]);
    const relay = { host: 'chat.example.org', port: 443, path: '/peerjs/', key: 'peerjs', secure: true };
    const down = (async () => { throw new TypeError('Failed to fetch'); }) as unknown as typeof fetch;
    expect(await own.pickPeerServer(relay, down, 5, 5)).toEqual(relay);
    vi.resetModules(); vi.stubEnv('NEXT_PUBLIC_SELF_HOST', '');
    expect(JSON.stringify((await import('@/lib/calls/media')).FALLBACK_ICE)).toContain('stun.l.google.com');
  });
});
