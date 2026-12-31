/**
 * @vitest-environment node
 * The picture of a link is brought by our server. Whoever sends a link chooses its page, and so where the picture is: if the browser of the
 * other person asked for it, one message would tell the sender their IP address (app/api/link-preview/picture).
 */
import { createServer, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { gzipSync } from 'node:zlib';
import { NextRequest } from 'next/server';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const to = vi.hoisted(() => ({ port: 0, allowed: true, asked: [] as string[], agents: [] as string[] }));
vi.mock('node:http', async (real) => {
  const m = await real<typeof import('node:http')>();
  return { ...m, default: { ...m, request: (url: URL, o: object, cb: never) => m.request({ ...o, host: '127.0.0.1', port: to.port, path: url.pathname + url.search, lookup: undefined }, cb) } };
});
vi.mock('@/lib/security/rateLimiter', () => ({ checkRateLimit: vi.fn(async () => ({ allowed: to.allowed, remaining: 1, resetAt: Date.now() + 1000 })), getClientIP: () => '203.0.113.7' }));
vi.mock('@/lib/security/verifiedCaller', () => ({ getVerifiedCaller: vi.fn(async () => null) }));
vi.mock('@/lib/i18n/client', () => ({ useT: () => (s: string) => s }));

process.env.JWT_SECRET = 'a-secret-only-for-this-test-of-forty-bytes';
import { GET as preview } from '@/app/api/link-preview/route';
import { GET as picture, HEAD } from '@/app/api/link-preview/picture/route';
import { LinkPreviewCard } from '@/components/chat/LedgerLinkPreview';
import { ownPicture } from '@/lib/chat/preview-picture';
import { pictureAddress as signed, pictureAsked } from '@/lib/chat/preview-picture-key';
import { checkRateLimit } from '@/lib/security/rateLimiter';

const pictureAddress = (u: string, now?: number) => signed(u, now)!;

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(Array.from({ length: 5000 }, (_, i) => (i * 37) % 256))]);
const ICO = Buffer.from([0, 0, 1, 0, 1, 0, 16, 16, 0, 0]);
const FILES: Record<string, [number, string, Buffer]> = {
  '/page': [200, 'text/html', Buffer.from('<html><head><title>A page</title><meta property="og:image" content="http://pictures.example.com/photo.png?a=1&amp;b=2"><link rel="icon" href="/mark.svg"><link rel="icon" href="/favicon.ico"><link rel="icon" href="/late.png"></head></html>')],
  '/photo.png': [200, 'image/png', PNG],
  '/lies.png': [200, 'image/png', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')],
  '/drawing.svg': [200, 'image/svg+xml', Buffer.from('<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg"/>')],
  '/page.png': [200, 'image/png', Buffer.from('<!doctype html><script>alert(1)</script>')],
  '/wrong-name.txt': [200, 'text/plain', PNG],
  '/favicon.ico': [200, 'image/x-icon', ICO],
  '/gone.png': [404, 'image/png', PNG],
  '/heavy.png': [200, 'image/png', Buffer.concat([PNG, Buffer.alloc(2 * 1024 * 1024)])],
};
const to302 = (where: string) => (res: ServerResponse) => { res.writeHead(302, { location: where }); res.end(); };
let poured = 0;
const ODD: Record<string, (res: ServerResponse) => void> = {
  '/moved': to302('http://other.example.com/photo.png'), '/inside': to302('http://127.0.0.1/photo.png'), '/inside6': to302('http://[::1]/photo.png'), '/metadata': to302('http://169.254.169.254/photo.png'), '/file': to302('file:///etc/passwd'),
  '/round': to302('/round'),
  // It says where to go, and then sends all that it is let.
  '/pours': (res) => { res.writeHead(302, { location: 'http://other.example.com/photo.png' }); const go = () => { while (!res.destroyed && poured < 2e8) { poured += 65_536; if (!res.write(Buffer.alloc(65_536))) { res.once('drain', go); return; } } }; go(); },
  '/cut': (res) => { res.writeHead(200, { 'content-type': 'image/png', 'content-encoding': 'gzip' }); res.write(gzipSync(PNG).subarray(0, 40)); setTimeout(() => res.destroy(), 50); },
  '/squeezed': (res) => { res.writeHead(200, { 'content-type': 'image/png', 'content-encoding': 'gzip' }); res.end(gzipSync(PNG)); },
};
let server: Server;
beforeAll(async () => {
  server = createServer((req, res) => {
    to.asked.push(req.url!); to.agents.push(JSON.stringify(req.headers));
    if (ODD[req.url!]) { ODD[req.url!](res); return; }
    const [status, type, body] = FILES[req.url!.split('?')[0]] ?? [404, 'text/plain', Buffer.from('no')];
    res.writeHead(status, { 'content-type': type }); res.end(body);
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  to.port = (server.address() as AddressInfo).port;
});
afterAll(() => { server.closeAllConnections(); server.close(); });
beforeEach(() => { to.allowed = true; to.asked.length = 0; to.agents.length = 0; });

const ask = (path: string, headers: Record<string, string> = {}) => new NextRequest(`https://ledgerchat.org${path}`, { headers });
/** Taken whole, as a browser does: until then it holds a place. */
const taken = async (r: Response) => new Response(await r.arrayBuffer(), r);
const untaken = (file: string, headers?: Record<string, string>) => picture(ask(pictureAddress(`http://pictures.example.com${file}`), headers));
const bring = async (file: string, headers?: Record<string, string>) => taken(await untaken(file, headers));

describe('a link in a chat', () => {
  it('gives only addresses of ours, and the site is asked by our server', async () => {
    const d = await (await preview(ask(`/api/link-preview?url=${encodeURIComponent('http://site.example.com/page')}`))).json();
    expect(d.title).toBe('A page');
    for (const src of [d.image, d.favicon]) expect(src).toMatch(/^\/api\/link-preview\/picture\?u=/);
    const got = await picture(ask(d.image));
    expect(got.status).toBe(200);
    expect(Buffer.from(await got.arrayBuffer()).equals(PNG)).toBe(true);
    expect(got.headers.get('content-type')).toBe('image/png');
    expect(to.asked).toEqual(['/page', '/photo.png?a=1&b=2']);
    // Not the drawing in SVG that comes before it.
    expect((await taken(await picture(ask(d.favicon)))).headers.get('content-type')).toBe('image/x-icon');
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
    await taken(await picture(ask(pictureAddress('http://pictures.example.com/photo.png'), { cookie: 'hl_session=abc', 'user-agent': 'A phone', referer: 'https://ledgerchat.org/chat', 'accept-language': 'es', 'x-forwarded-for': '198.51.100.9' })));
    expect(to.agents).toHaveLength(1);
    expect(JSON.parse(to.agents[0]).accept).toBe('image/webp,image/png,image/jpeg,image/gif');
    expect(to.agents[0]).not.toMatch(/hl_session|A phone|\/chat|198\.51|203\.0\.113|"es"|referer/i);
  });
});

describe('the route is not a door for anything else', () => {
  it('an address that we did not sign is refused before anybody is asked', async () => {
    const good = pictureAddress('http://pictures.example.com/photo.png'), q = new URLSearchParams(good.split('?')[1]);
    const with_ = (u: string, k: string, e = q.get('e')!) => `/api/link-preview/picture?${new URLSearchParams({ u, e, k })}`;
    const other = Buffer.from('http://pictures.example.com/other.png').toString('base64url'), k = q.get('k')!;
    for (const path of ['/api/link-preview/picture', with_(q.get('u')!, ''), with_(q.get('u')!, 'AAAA'), with_(other, k), with_(q.get('u')!, k.slice(0, -2) + 'AA'), with_(q.get('u')!, k, String(Number(q.get('e')) + 1)), with_(q.get('u')!, k, 'x')]) expect((await picture(ask(path))).status, path).toBe(403);
    expect(to.asked).toEqual([]);
    expect(pictureAsked(q)).toBe('http://pictures.example.com/photo.png');
    // The same all day, so the browser keeps it; the day after it still serves, and then it does not.
    const noon = Date.UTC(2027, 0, 4, 12), of = (now: number) => new URLSearchParams(pictureAddress('http://a.example.com/x.png', now).split('?')[1]), day = 86_400_000;
    expect(of(noon).toString()).toBe(of(noon + 6 * 3_600_000).toString());
    expect(pictureAsked(of(noon), noon + day)).toBe('http://a.example.com/x.png'); expect(pictureAsked(of(noon), noon + 2 * day)).toBeNull();
    expect(signed(`http://a.example.com/${'x'.repeat(2100)}`)).toBeUndefined(); expect(signed(undefined)).toBeUndefined();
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
    // One person's: no cache in between may keep it.
    expect(r.headers.get('cache-control')).toBe('private, max-age=86400');
  });

  it('a page that points inside is refused, though we sign it', async () => {
    for (const u of ['http://127.0.0.1/photo.png', 'http://169.254.169.254/latest/meta-data', 'http://[::1]/photo.png', 'http://site.example.com:8080/photo.png', 'file:///etc/passwd']) expect((await picture(ask(pictureAddress(u)))).status, u).toBe(404);
    expect(to.asked).toEqual([]);
  });

  it('nor for a page of somebody else, a tab or whoever only asks whether it is there', async () => {
    const ours = { 'sec-fetch-site': 'same-origin', 'sec-fetch-dest': 'image' };
    for (const h of [{ ...ours, 'sec-fetch-site': 'cross-site' }, { ...ours, 'sec-fetch-site': 'none', 'sec-fetch-dest': 'document' }, { ...ours, 'sec-fetch-dest': 'document' }, { ...ours, 'sec-fetch-dest': 'worker' }]) expect((await bring('/photo.png', h)).status).toBe(403);
    expect(HEAD().status).toBe(405); expect(to.asked).toEqual([]);
    expect((await bring('/photo.png', ours)).status).toBe(200);
  });

  it.each(['/inside', '/inside6', '/metadata', '/file', '/round'])('a site that sends us to %s gets nobody there', async (file) => {
    expect((await bring(file)).status).toBe(404);
    expect(to.asked.filter((x) => x !== file)).toEqual([]); expect(to.asked.length).toBeLessThanOrEqual(4);
  });

  it('follows an honest one, and does not read what comes with it', async () => {
    expect((await bring('/moved')).status).toBe(200);
    expect((await bring('/pours')).status).toBe(200);
    await new Promise((r) => setTimeout(r, 200)); const then = poured; await new Promise((r) => setTimeout(r, 200));
    expect(poured).toBe(then); expect(poured).toBeLessThan(5e7);
  });

  it('a body that is cut halfway is answered at once', async () => {
    const t = Date.now(); expect((await bring('/cut')).status).toBe(404); expect(Date.now() - t).toBeLessThan(3_000);
    expect(Buffer.from(await (await bring('/squeezed')).arrayBuffer()).equals(PNG)).toBe(true);
  });

  it('holds six for one person until they are taken; the next waits for its turn, and what nobody takes is let go', async () => {
    const real = globalThis.setTimeout, late: (() => void)[] = [];
    globalThis.setTimeout = ((f: () => void, ms?: number, ...a: unknown[]) => { if (ms === 15_000) late.push(f); return real(f, ms, ...a); }) as never;
    try {
      const six = await Promise.all(Array.from({ length: 6 }, () => untaken('/photo.png'))); expect(six.map((r) => r.status)).toEqual(Array(6).fill(200)); expect(to.asked).toHaveLength(6);
      let answered = 0; const more = [untaken('/photo.png'), untaken('/photo.png')].map((p) => p.then((r) => { answered++; return r; }));
      await new Promise((r) => real(r, 400)); expect([answered, to.asked.length]).toEqual([0, 6]);
      await six[0].arrayBuffer(); await Promise.race(more); await new Promise((r) => real(r, 200)); expect([answered, to.asked.length]).toEqual([1, 7]);
      // Nobody takes the others.
      for (const f of late) f(); await Promise.all(more); expect(answered).toBe(2);
      expect(await six[1].arrayBuffer().then(() => 'whole', () => 'cut')).toBe('cut');
      for (const f of late) f();
    } finally { globalThis.setTimeout = real; }
  });

  it('whoever leaves frees the place, and the site is not read for nobody', async () => {
    for (let i = 0; i < 8; i++) { const c = new AbortController(); c.abort(); expect((await picture(new NextRequest(`https://ledgerchat.org${pictureAddress('http://pictures.example.com/photo.png')}`, { signal: c.signal }))).status).toBe(404); }
    expect(to.asked).toEqual([]); expect((await bring('/photo.png')).status).toBe(200);
  });

  it('without a good secret there is a preview, and no picture', async () => {
    const was = process.env.JWT_SECRET; process.env.JWT_SECRET = 'short';
    try {
      expect(signed('http://pictures.example.com/photo.png')).toBeUndefined();
      const d = await (await preview(ask(`/api/link-preview?url=${encodeURIComponent('http://site.example.com/page')}`))).json(); expect([d.title, d.image, d.favicon]).toEqual(['A page', undefined, undefined]);
    } finally { process.env.JWT_SECRET = was; }
  });

  it('has a limit', async () => {
    await bring('/photo.png'); expect(checkRateLimit).toHaveBeenLastCalledWith('203.0.113.7', { max: 90, windowSec: 60, prefix: 'rl:link-picture' }); to.asked.length = 0;
    to.allowed = false;
    expect((await bring('/photo.png')).status).toBe(429);
    expect(to.asked).toEqual([]);
  });
});
