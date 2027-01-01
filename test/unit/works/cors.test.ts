/** The weekly question about Anthropic and browsers (scripts/ops/anthropic-cors.mjs): what a browser would take as a yes. */
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain script without types
import { check, opens } from '../../../scripts/ops/anthropic-cors.mjs';

const answers = (by: Record<string, [number, string?]>) => async (url: string) => { const [status, origin] = by[new URL(url).pathname] ?? [405]; return new Response(null, { status, headers: origin ? { 'access-control-allow-origin': origin } : {} }); };
const AS_TODAY: Record<string, [number, string?]> = { '/v1/messages': [200, '*'], '/v1/environments': [400, '*'], '/v1/files': [400, '*'] };

describe('can a browser start a work by itself?', () => {
  it('as on 1 January 2027 there is nothing to say', async () => { expect(await check(answers(AS_TODAY))).toEqual([]); });
  it('the day it opens, or closes, it says which', async () => {
    expect(await check(answers({ ...AS_TODAY, '/v1/sessions': [204, 'https://ledgerchat.org'] }))).toEqual(['/v1/sessions: a browser can now ask for it']);
    expect(await check(answers({ ...AS_TODAY, '/v1/messages': [405] }))).toEqual(['/v1/messages: a browser can no longer ask for it']);
  });
  it('a 400, or another origin, is a no', async () => {
    expect(await opens('/x', answers({ '/x': [400, '*'] }))).toBe(false);
    expect(await opens('/x', answers({ '/x': [200, 'https://other.example'] }))).toBe(false);
  });
});
