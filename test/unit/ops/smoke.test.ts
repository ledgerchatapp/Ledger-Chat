/** scripts/ops/smoke.mjs run against a site of our own: what it lets pass and what it calls broken, from a country that is closed. */
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, expect, it } from 'vitest';

type Page = { status?: number; body: string };
const HEADERS = { 'strict-transport-security': 'max-age=31536000', 'content-security-policy': "default-src 'self'", 'x-content-type-options': 'nosniff' };
/** Production as the runners of GitHub see it: the app closed, the rest open. */
const SITE: Record<string, Page> = {
  '/': { body: 'home' },
  '/api/health': { body: JSON.stringify({ ok: true, version: { commit: 'abc' } }) },
  '/api/status/alpha': { body: JSON.stringify({ alerts: [] }) },
  '/api/status/summary': { body: JSON.stringify({ components: [{ id: 'zkpassport', state: 'operational', detail: 'Verifier ready' }] }) },
  '/connect': { status: 451, body: 'Unavailable in US. '.repeat(20) },
  '/child-safety': { body: '<h1>Child safety standards</h1>' },
  '/account/delete': { body: '<h1>Delete your Ledger Chat account</h1>' },
  '/docs/privacy': { body: '<h1>Privacy Policy</h1>' },
  '/.well-known/assetlinks.json': { body: '[]' },
};

async function smoke(changes: Record<string, Page> = {}, commits: string[] = []) {
  const site = { ...SITE, ...changes };
  const server = http.createServer((q, s) => {
    const page = site[new URL(q.url ?? '/', 'http://x').pathname] ?? { status: 404, body: '' };
    s.writeHead(page.status ?? 200, HEADERS); s.end(page.body);
  });
  await new Promise<void>((ok) => { server.listen(0, '127.0.0.1', ok); });
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const out = await new Promise<{ code: number; text: string }>((ok) => {
    execFile(process.execPath, ['scripts/ops/smoke.mjs', url, ...commits], { env: { ...process.env, SMOKE_WAIT_MS: '5' } }, (e, stdout) => ok({ code: e ? Number(e.code) : 0, text: stdout }));
  });
  server.close();
  return out;
}

describe('after each deploy', () => {
  it('the app closed in this country is well; the pages of Google Play are open', async () => {
    const { code, text } = await smoke();
    expect(code, text).toBe(0);
    expect(text).toContain('ok   Google Play /child-safety');
    expect(text).toContain('names no app yet');
  });
  it.each(['/child-safety', '/account/delete', '/docs/privacy', '/.well-known/assetlinks.json'])('%s closed like the app is a failure', async (path) => {
    const { code, text } = await smoke({ [path]: { status: 451, body: 'Unavailable in US. '.repeat(20) } });
    expect(code).toBe(1);
    expect(text).toMatch(new RegExp(`FAIL Google Play ${path.startsWith('/.') ? 'assetlinks' : path}`));
  });
  it('a site that is already newer than the version asked for is well, and one that is neither is not', async () => {
    const serves = { '/api/health': { body: JSON.stringify({ ok: true, version: { commit: '02852d1f10e7' } }) } };
    const old = '301cc3e9c7ea527f329cfd4f4b8950f000ea0cd5', last = '02852d1f10e79edefefc1820da8d77702d15cf29';
    expect((await smoke(serves, [old, last])).code).toBe(0);
    expect((await smoke(serves, [last])).code).toBe(0);
    for (const asked of [[old], [old, ''], [old, old]]) expect((await smoke(serves, asked)).text).toContain('FAIL version');
  });

  it('an address that Cloudflare hides from whoever has no JavaScript is a failure', async () => {
    const { code, text } = await smoke({ '/child-safety': { body: '<h1>Child safety standards</h1><a href="/cdn-cgi/l/email-protection#127a">[email&#160;protected]</a>' } });
    expect(code).toBe(1);
    expect(text).toContain('FAIL address to write to in /child-safety: hidden without JavaScript');
    expect(text).toContain('ok   Google Play /child-safety');
  });
  it('and the page asks for it before anything that carries one, without ever taking it back', () => {
    const src = readFileSync('app/layout.tsx', 'utf8'), body = src.slice(src.indexOf('<body'));
    const at = body.indexOf("dangerouslySetInnerHTML={{ __html: '<!--email_off-->' }}");
    expect(at).toBeGreaterThan(0);
    expect(at).toBeLessThan(body.indexOf('{children}'));
    expect(src).not.toContain('/email_off');
  });
  const verifier = (state: string) => ({ '/api/status/summary': { body: JSON.stringify({ components: [{ id: 'zkpassport', state, detail: 'as it is' }] }) } });
  it.each([['outage', 1], ['info', 1], ['limited', 0], ['operational', 0]])('a ZKPassport verifier that says «%s» ends with %i', async (state, ends) => {
    const { code, text } = await smoke(verifier(state));
    expect(code, text).toBe(ends);
    expect(text).toContain(`${ends ? 'FAIL' : 'ok  '} ZKPassport verifier: ${state}`);
  });
  it('says which app the domain names', async () => {
    const { code, text } = await smoke({ '/.well-known/assetlinks.json': { body: JSON.stringify([{ target: { package_name: 'org.ledgerchat.app' } }]) } });
    expect(code).toBe(0);
    expect(text).toContain('names org.ledgerchat.app');
  });
});
