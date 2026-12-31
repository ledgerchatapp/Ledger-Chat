/** A deploy does not take away the pieces of whoever has the page open (scripts/deploy/keep-before.mjs, 31 Dec 2026). */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
// @ts-expect-error plain JavaScript: it runs in the image, with nothing but Node.js
import { BEFORE_PATH, KEEP_DAYS, keepBefore } from '../../../scripts/deploy/keep-before.mjs';
// @ts-expect-error plain JavaScript
import { RELEASE_PATH, releaseFiles, releaseRoot, sha256 } from '../../../scripts/repro/release.mjs';

const DAY = 86_400_000, NOW = 1_798_700_000_000;
let dir: string, site: string, server: Server, asked: string[], serves: Record<string, string | number>;
const put = (root: string, at: string, text: string) => { const f = join(root, at); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, text); };
const has = (at: string) => existsSync(join(dir, '.next', at.slice('/_next/'.length)));
const list = () => JSON.parse(readFileSync(join(dir, 'public', BEFORE_PATH), 'utf8')).files as Record<string, [string, number]>;
/** What the site that is serving has: its release, what it carries of before, and the files. */
const live = (files: Record<string, string>, before: Record<string, [string, number]> = {}) => {
  const hashes = Object.fromEntries(Object.entries(files).map(([at, text]) => [at, sha256(text)]));
  serves = { ...files, [BEFORE_PATH]: JSON.stringify({ v: 1, files: before }),
    [RELEASE_PATH]: JSON.stringify({ v: 1, commit: null, node: 'v22.0.0', epoch: String(NOW), buildId: 'buildbuild', variables: {}, hidden: [], root: releaseRoot(hashes), files: hashes }) };
};
const keep = (more = {}) => keepBefore({ site, root: dir, now: NOW, budgetMs: 5_000, ...more });

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'before-')); asked = []; serves = {};
  put(dir, '.next/static/chunks/same-1.js', 'same'); put(dir, '.next/static/chunks/wallet-new.js', 'new');
  server = createServer((q, r) => { const at = decodeURI(q.url!); asked.push(at); const x = serves[at]; r.writeHead(typeof x === 'number' ? x : x === undefined ? 404 : 200); r.end(typeof x === 'string' ? x : ''); });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  site = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterEach(async () => { server.closeAllConnections(); await new Promise((ok) => server.close(ok)); rmSync(dir, { recursive: true, force: true }); });

describe('the pieces of the version before', () => {
  it('come into the new one: only what it lacks, also from folders with brackets', async () => {
    live({ '/_next/static/chunks/same-1.js': 'same', '/_next/static/chunks/wallet-old.js': 'old', '/_next/static/chunks/app/[slug]/page-old.js': 'page' });
    expect(await keep()).toMatchObject({ kept: 2, lost: 0 });
    expect(has('/_next/static/chunks/wallet-old.js') && has('/_next/static/chunks/app/[slug]/page-old.js')).toBe(true);
    expect(asked).not.toContain('/_next/static/chunks/same-1.js');
    expect(list()['/_next/static/chunks/wallet-old.js']).toEqual([sha256('old'), NOW + KEEP_DAYS * DAY]);
  });
  it('and those of the ones before that, until their day comes', async () => {
    const a = '/_next/static/chunks/two-ago.js', b = '/_next/static/chunks/long-ago.js';
    live({}, { [a]: [sha256('a'), NOW + DAY], [b]: [sha256('b'), NOW - 1] });
    Object.assign(serves, { [a]: 'a', [b]: 'b' });
    await keep();
    expect(has(a)).toBe(true); expect(has(b)).toBe(false);
    expect(list()[a][1]).toBe(NOW + DAY); // the day does not move at each deploy
  });
  it('a second time, at the start of the server, it brings only what came out in between and forgets nothing', async () => {
    live({ '/_next/static/chunks/one.js': '1' }); await keep(); asked = [];
    live({ '/_next/static/chunks/two.js': '2' }, { '/_next/static/chunks/one.js': [sha256('1'), NOW + DAY] }); await keep();
    expect(asked.filter((x) => x.startsWith('/_next/'))).toEqual(['/_next/static/chunks/two.js']);
    expect(Object.keys(list()).sort()).toEqual(['/_next/static/chunks/one.js', '/_next/static/chunks/two.js']);
  });
  it('are not the list of this build, that anybody can make again', async () => {
    live({ '/_next/static/chunks/old.js': 'old' });
    const mine = releaseFiles(dir); await keep();
    expect(Object.keys(mine)).not.toContain('/_next/static/chunks/old.js');
  });
  it('one that is not what the list says does not come in, nor half of it', async () => {
    const at = '/_next/static/chunks/old.js'; live({ [at]: 'old' }); serves[at] = 'something else';
    expect(await keep()).toMatchObject({ kept: 0, lost: 1 });
    expect(has(at)).toBe(false); expect(has(`${at}.part`)).toBe(false);
  });
  it('a list cannot write anywhere else', async () => {
    live({ '/sw-of-before.js': 'x' }, { '/_next/static/../../evil.js': [sha256('x'), NOW + DAY], '/etc/x.js': [sha256('x'), NOW + DAY] });
    await keep();
    expect(Object.keys(list())).toEqual([]); expect(existsSync(join(dir, 'evil.js'))).toBe(false);
  });
  it('a site that does not answer, or that hangs, only takes away what it could have given', async () => {
    await expect(keep()).rejects.toThrow('404');
    live({ '/_next/static/chunks/old.js': 'old' });
    const slow = (u: URL, o: RequestInit) => (String(u).endsWith('.js') ? new Promise<Response>((_, no) => o.signal!.addEventListener('abort', () => no(new Error('late')))) : fetch(u, o));
    expect(await keep({ ask: slow, budgetMs: 300 })).toMatchObject({ kept: 0, lost: 1 });
  });
});

it('the image and the start both do it, before Next.js looks at the folder', () => {
  const docker = readFileSync('Dockerfile', 'utf8'), start = readFileSync('start.sh', 'utf8');
  expect(docker.indexOf('keep-before.mjs')).toBeGreaterThan(docker.indexOf('write-release.mjs'));
  expect(start.indexOf('keep-before.mjs')).toBeLessThan(start.indexOf('exec node scripts/serve.js')); expect(start).toContain('keep-before.mjs 20 || true');
});
