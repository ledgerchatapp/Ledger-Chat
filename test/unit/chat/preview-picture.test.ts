/**
 * @vitest-environment node
 * The picture of a link is brought by our server. Whoever sends a link chooses its page, and so where the picture is: if the browser of the
 * other person asked for it, one message would tell the sender their IP address (app/api/link-preview/picture).
 */
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { NextRequest } from 'next/server';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const to = vi.hoisted(() => ({ port: 0, allowed: true, asked: [] as string[], agents: [] as string[] }));
vi.mock('node:http', async (real) => {
  const m = await real<typeof import('node:http')>();
  return { ...m, default: { ...m, request: (url: URL, o: object, cb: never) => m.request({ ...o, host: '127.0.0.1', port: to.port, path: url.pathname, lookup: undefined }, cb) } };
});
vi.mock('@/lib/security/rateLimiter', () => ({ checkRateLimit: vi.fn(async () => ({ allowed: to.allowed, remaining: 1, resetAt: Date.now() + 1000 })), getClientIP: () => '203.0.113.7' }));
vi.mock('@/lib/security/verifiedCaller', () => ({ getVerifiedCaller: vi.fn(async () => null) }));
vi.mock('@/lib/i18n/client', () => ({ useT: () => (s: string) => s }));

process.env.JWT_SECRET = 'a-secret-only-for-this-test-of-forty-bytes';
import { GET as preview } from '@/app/api/link-preview/route';
import { GET as picture } from '@/app/api/link-preview/picture/route';
import { LinkPreviewCard } from '@/components/chat/LedgerLinkPreview';
import { ownPicture } from '@/lib/chat/preview-picture';
import { pictureAddress, pictureAsked } from '@/lib/chat/preview-picture-key';

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(Array.from({ length: 5000 }, (_, i) => (i * 37) % 256))]);
const ICO = Buffer.from([0, 0, 1, 0, 1, 0, 16, 16, 0, 0]);
const FILES: Record<string, [number, string, Buffer]> = {
  '/page': [200, 'text/html', Buffer.from('<html><head><title>A page</title><meta property="og:image" content="http://pictures.example.com/photo.png"><link rel="icon" href="/favicon.ico"></head></html>')],
  '/photo.png': [200, 'image/png', PNG],
  '/lies.png': [200, 'image/png', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')],
  '/drawing.svg': [200, 'image/svg+xml', Buffer.from('<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg"/>')],
  '/page.png': [200, 'image/png', Buffer.from('<!doctype html><script>alert(1)</script>')],
  '/wrong-name.txt': [200, 'text/plain', PNG],
  '/favicon.ico': [200, 'image/x-icon', ICO],
  '/gone.png': [404, 'image/png', PNG],
  '/heavy.png': [200, 'image/png', Buffer.concat([PNG, Buffer.alloc(3 * 1024 * 1024)])],
};
let server: Server;
beforeAll(async () => {
  server = createServer((req, res) => {
    to.asked.push(req.url!); to.agents.push(JSON.stringify(req.headers));
    const [status, type, body] = FILES[req.url!] ?? [404, 'text/plain', Buffer.from('no')];
    res.writeHead(status, { 'content-type': type }); res.end(body);
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  to.port = (server.address() as AddressInfo).port;
});
afterAll(() => { server.closeAllConnections(); server.close(); });
beforeEach(() => { to.allowed = true; to.asked.length = 0; to.agents.length = 0; });

const ask = (path: string, headers: Record<string, string> = {}) => new NextRequest(`https://ledgerchat.org${path}`, { headers });
const bring = (file: string) => picture(ask(pictureAddress(`http://pictures.example.com${file}`)));

describe('a link in a chat', () => {
  it('gives only addresses of ours, and the site is asked by our server', async () => {
    const d = await (await preview(ask(`/api/link-preview?url=${encodeURIComponent('http://site.example.com/page')}`))).json();
    expect(d.title).toBe('A page');
    for (const src of [d.image, d.favicon]) expect(src).toMatch(/^\/api\/link-preview\/picture\?u=/);
    const got = await picture(ask(d.image));
    expect(got.status).toBe(200);
    expect(Buffer.from(await got.arrayBuffer()).equals(PNG)).toBe(true);
    expect(got.headers.get('content-type')).toBe('image/png');
    expect((await picture(ask(d.favicon))).headers.get('content-type')).toBe('image/x-icon');
  });

  it('draws nothing of the linked site, also when an answer kept from before brings it', () => {
    const html = (image: string, compact: boolean) => renderToStaticMarkup(createElement(LinkPreviewCard, { preview: { url: 'https://site.example.com/page', title: 'A page', image, favicon: image }, compact }));
    for (const compact of [true, false]) {
      expect(html(pictureAddress('https://pictures.example.com/photo.png'), compact).match(/<img /g)).toHaveLength(2);
      for (const src of ['https://pictures.example.com/photo.png', '//pictures.example.com/p.png', '/api/link-preview/picture', 'data:image/png;base64,AAAA']) expect(html(src, compact), src).not.toContain('<img');
    }
    expect(ownPicture(undefined)).toBeUndefined();
  });

  it('the site hears nothing of the person', async () => {
    await picture(ask(pictureAddress('http://pictures.example.com/photo.png'), { cookie: 'hl_session=abc', 'user-agent': 'A phone', referer: 'https://ledgerchat.org/chat', 'accept-language': 'es', 'x-forwarded-for': '198.51.100.9' }));
    expect(to.agents).toHaveLength(1);
    expect(to.agents[0]).not.toMatch(/hl_session|A phone|\/chat|198\.51|203\.0\.113|"es"|referer/i);
  });
});

describe('the route is not a door for anything else', () => {
  it('an address that we did not sign is refused before anybody is asked', async () => {
    const good = pictureAddress('http://pictures.example.com/photo.png'), q = new URLSearchParams(good.split('?')[1]);
    const with_ = (u: string, k: string) => `/api/link-preview/picture?${new URLSearchParams({ u, k })}`;
    for (const path of ['/api/link-preview/picture', with_('http://pictures.example.com/photo.png', ''), with_('http://pictures.example.com/photo.png', 'AAAA'), with_('http://pictures.example.com/other.png', q.get('k')!), with_(q.get('u')!, q.get('k')!.slice(0, -2) + 'AA')]) expect((await picture(ask(path))).status, path).toBe(403);
    expect(to.asked).toEqual([]);
    expect(pictureAsked(q)).toBe('http://pictures.example.com/photo.png');
  });

  it.each(['/lies.png', '/drawing.svg', '/page.png', '/gone.png', '/heavy.png', '/nothing'])('%s brings nothing', async (file) => {
    const r = await bring(file);
    expect(r.status).toBe(404);
    expect((await r.arrayBuffer()).byteLength).toBe(0);
  });

  it('says what the bytes are and not what the site says, and lets them do nothing', async () => {
    const r = await bring('/wrong-name.txt');
    expect(r.headers.get('content-type')).toBe('image/png');
    expect(r.headers.get('x-content-type-options')).toBe('nosniff');
    expect(r.headers.get('content-security-policy')).toBe("default-src 'none'; sandbox");
    expect(r.headers.get('cross-origin-resource-policy')).toBe('same-origin');
  });

  it('a page that points inside is refused, though we sign it', async () => {
    for (const u of ['http://127.0.0.1/photo.png', 'http://169.254.169.254/latest/meta-data', 'http://[::1]/photo.png', 'http://site.example.com:8080/photo.png', 'file:///etc/passwd']) expect([403, 404], u).toContain((await picture(ask(pictureAddress(u)))).status);
    expect(to.asked).toEqual([]);
  });

  it('has a limit', async () => {
    to.allowed = false;
    expect((await bring('/photo.png')).status).toBe(429);
    expect(to.asked).toEqual([]);
  });
});
