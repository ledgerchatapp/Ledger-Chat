import { afterEach, describe, expect, it, vi } from 'vitest';
import { askWeb, holdToken, Refused } from '@/lib/wire/held-token';
import { issueWireToken, WIRE_TOKEN_TTL_S } from '@/lib/wire/token';
import { exportJWK, generateKeyPair } from 'jose';

afterEach(() => vi.unstubAllGlobals());

describe('the permission to reach the message server, with the web app down', () => {
  it('with the token that the web app really signs: used while it lasts, and not a second more', async () => {
    const { privateKey } = await generateKeyPair('ES256', { extractable: true });
    const real = (await issueWireToken(`0x${'1'.repeat(40)}`, { ...(await exportJWK(privateKey)), kid: 'a' }))!.token;
    let clock = 5_000, up = true;
    const get = holdToken(async () => { if (!up) throw new TypeError('fetch failed'); return real; }, () => clock);
    expect(await get()).toBe(real);
    up = false;
    clock += (WIRE_TOKEN_TTL_S - 16) * 1000;
    expect(await get()).toBe(real);
    clock += 2_000;
    await expect(get()).rejects.toThrow('fetch failed');
    clock -= 60_000; // a clock that is put back does not bring it back
    await expect(get()).rejects.toThrow('fetch failed');
  });

  it('a text that is not a token is not kept', async () => {
    let up = true;
    const get = holdToken(async () => { if (!up) throw new Error('down'); return 'x'; });
    expect(await get()).toBe('x');
    up = false;
    await expect(get()).rejects.toThrow('down');
  });

  it('says what is a no and what is no answer', async () => {
    const answer = async (status: number) => { vi.stubGlobal('fetch', async () => new Response(status === 200 ? '{"token":"t"}' : '{}', { status })); return askWeb().then((t) => t, (e) => (e instanceof Refused ? 'no' : 'no answer')); };
    expect(await [200, 401, 403, 422, 408, 429, 500, 502, 503].reduce<Promise<string[]>>(async (all, s) => [...(await all), await answer(s)], Promise.resolve([]))).toEqual(['t', 'no', 'no', 'no', 'no answer', 'no answer', 'no answer', 'no answer', 'no answer']);
  });

  it('a web app that hangs is not waited for', async () => {
    let signal: AbortSignal | undefined;
    vi.stubGlobal('fetch', async (_: string, o: RequestInit) => { signal = o.signal!; return new Response('{"token":"t"}'); });
    await askWeb();
    expect(signal).toBeInstanceOf(AbortSignal);
  });
});
