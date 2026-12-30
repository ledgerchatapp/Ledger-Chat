/** The site that stops following main (scripts/ops/behind.mjs, 25 Dec 2026). */
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { json, LATE_MS, oldestMissing, relayVerdict, verdict } from '../../../scripts/ops/behind.mjs';

const T = Date.parse('2026-12-25T09:15:00Z');
const c = (sha: string, date: string, ...parents: string[]) => ({ sha, parents: parents.map((p) => ({ sha: p })), commit: { committer: { date } } });
/** What that morning looked like: served A; two merges after it, of branches whose own commits are older. */
const commits = [
  c('b1', '2026-12-20T10:00:00Z', 'x'), c('M1', '2026-12-25T07:28:00Z', 'A', 'b1'),
  c('b2', '2026-12-25T09:00:00Z', 'M1'), c('M2', '2026-12-25T09:10:00Z', 'M1', 'b2'),
];
afterEach(() => vi.unstubAllGlobals());
describe('the site and main', () => {
  it('counts from the merge, not from the commits of its branch, and a merge of a minute ago does not hide the oldest', () => {
    expect(oldestMissing(commits, 'M2')?.sha).toBe('M1');
    const now = verdict({ served: 'A', compare: { ahead_by: 4, commits }, now: T });
    expect(now).toEqual({ ok: true, line: 'the site runs A, 4 commits behind main; the oldest one waits since 2026-12-25T07:28Z' });
    expect(verdict({ served: 'A', compare: { ahead_by: 4, commits }, now: Date.parse('2026-12-25T07:28:00Z') + LATE_MS }).ok).toBe(false);
  });
  it('is well when it runs main, and is not when it cannot be told', () => {
    expect(verdict({ served: 'A', compare: { ahead_by: 0, commits: [] }, now: T }).ok).toBe(true);
    for (const x of [{ served: null, compare: null }, { served: 'A', compare: null }, { served: 'A', compare: { message: 'Not Found' } }, { served: 'A', compare: { ahead_by: 900, commits: [] } }]) expect(verdict({ ...x, now: T } as never).ok).toBe(false);
  });
  it('a limit or a bad minute of GitHub is asked again, and is never read as «GitHub does not know it»', async () => {
    const answers = [new Response('{"message":"API rate limit exceeded"}', { status: 403 }), new Response('{"ahead_by":0}', { status: 200 })];
    vi.stubGlobal('fetch', async () => answers.shift());
    expect(await json('https://api.github.com/x', {}, [0, 0])).toEqual({ ahead_by: 0 });
    vi.stubGlobal('fetch', async () => new Response('{"message":"API rate limit exceeded"}', { status: 403 }));
    const compare = await json('https://api.github.com/x', {}, [0, 0]);
    expect(verdict({ served: 'A', compare, now: T })).toEqual({ ok: false, line: 'the site runs A, and GitHub did not say whether that is main (answer 403)' });
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 404 }));
    expect(await json('https://api.github.com/x', {}, [0, 0])).toBeNull();
  });
  it('the relay is asked too: an old version, alerts turned off and silence are said, each with what to look at', () => {
    const info = (version: string, push: boolean, more = {}) => ({ version, capabilities: { push, signalling: true }, ...more });
    expect(relayVerdict({ info: info('0.4.0', true), wanted: '0.4.0' })).toEqual({ ok: true, line: 'the relay runs 0.4.0, and wakes devices' });
    // What it was on 30 December 2026, five days after its last deployment.
    expect(relayVerdict({ info: info('0.2.0', false), wanted: '0.3.0' })).toMatchObject({ ok: false, line: expect.stringContaining('avisos-app-cerrada.md') });
    expect(relayVerdict({ info: info('0.4.0', false, { pushNeeds: 'volume' }), wanted: '0.4.0' }).line).toContain('volume');
    expect(relayVerdict({ info: info('0.3.0', true), wanted: '0.4.0' }).line).toContain('runs 0.3.0 and main has 0.4.0');
    expect(relayVerdict({ info: { version: '0.4.0', capabilities: { push: true } }, wanted: '0.4.0' }).ok).toBe(false);
    for (const none of [null, { unanswered: 'TimeoutError' }]) expect(relayVerdict({ info: none, wanted: '0.4.0' }).ok).toBe(false);
  });
  it('runs by itself, so that the server hears of it', () => {
    const y = readFileSync('.github/workflows/site-follows-main.yml', 'utf8');
    expect(y).toMatch(/schedule:\s*\n\s*- cron: '53 \*\/2 \* \* \*'/); expect(y).toContain('scripts/ops/behind.mjs');
    // Without a notice of Railway nobody looks at the pages after a deploy (post-deploy.yml), so this does.
    expect(y).toMatch(/if: always\(\)[\s\S]*scripts\/ops\/smoke\.mjs/);
    expect(readFileSync('docs/runbooks/rollback.md', 'utf8')).toContain('The site does not follow main');
  });
});
