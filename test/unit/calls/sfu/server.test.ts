// The app's own side of the server of group calls (lib/calls/sfu/server.ts, app/api/calls/sfu): the token stays here, a session
// can only be changed by who opened it, and Cloudflare is asked for what was meant.
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { forgetSfuNews, sfuNews } from '@/lib/calls/sfu/say';
import { handleSfu, sfuApp, sfuTicket, type SfuApp } from '@/lib/calls/sfu/server';

const S1 = 'session_of_ana_0001'; const S2 = 'session_of_bea_0002'; const ANA = '0xA11CE'; const BEA = '0xBEA';
const SDP = 'v=0\r\no=- 1 1 IN IP4 0.0.0.0\r\n';
function cloudflare(answers: Array<{ status?: number; body?: unknown } | Error>) {
  const asked: Array<{ url: string; method: string; body: any; auth: string }> = [];
  const f = vi.fn(async (url: any, init: any) => {
    asked.push({ url: String(url), method: init.method, body: init.body ? JSON.parse(init.body) : undefined, auth: init.headers.authorization });
    const a = answers.shift() ?? { body: {} }; if (a instanceof Error) throw a;
    return new Response(JSON.stringify(a.body ?? {}), { status: a.status ?? 200 });
  });
  const app: SfuApp = { appId: 'the-application', token: 'THE-SECRET-TOKEN', fetch: f as unknown as typeof fetch };
  return { app, asked };
}

describe('what the log says of the group calls', () => {
  it('whether they go through a server and whose, once, and what is wrong each hour while it is', () => {
    forgetSfuNews(); const H = 3_600_000;
    expect(sfuNews({ is: 'off' }, 0)).toMatch(/CLOUDFLARE_SFU_APP_ID/); expect(sfuNews({ is: 'off' }, H - 1)).toBeNull(); expect(sfuNews({ is: 'off' }, H)).toMatch(/one with one/);
    expect(sfuNews({ is: 'refused', code: 'http_401' }, H + 1)).toMatch(/http_401.*check-sfu/); expect(sfuNews({ is: 'works' }, H + 2)).toBe('group calls: through Cloudflare'); expect(sfuNews({ is: 'works' }, 9 * H)).toBeNull();
    // Whose server it is, and what to look at when it is ours.
    expect(sfuNews({ is: 'works', ours: true }, 9 * H)).toBe('group calls: through our own server'); expect(sfuNews({ is: 'refused', code: 'unreachable', ours: true }, 9 * H)).toMatch(/our own server.*unreachable.*CALL_SFU_TOKEN/);
  });
});

describe('the server of group calls', () => {
  it('is there only with its two keys', () => {
    expect(sfuApp({})).toBeNull(); expect(sfuApp({ CLOUDFLARE_SFU_APP_ID: 'abcdefgh12345678' })).toBeNull();
    expect(sfuApp({ CLOUDFLARE_SFU_APP_ID: '../other/app', CLOUDFLARE_SFU_APP_TOKEN: 'x' })).toBeNull();
    expect(sfuApp({ CLOUDFLARE_SFU_APP_ID: ' abcdefgh12345678 ', CLOUDFLARE_SFU_APP_TOKEN: ' t ' })).toEqual({ appId: 'abcdefgh12345678', token: 't' });
  });

  it('is ours before Cloudflare\'s, and with ours badly written there is none: a call never goes to another company in silence', async () => {
    const theirs = { CLOUDFLARE_SFU_APP_ID: 'abcdefgh12345678', CLOUDFLARE_SFU_APP_TOKEN: 't' }, key = 'k'.repeat(32);
    expect(sfuApp({ ...theirs, CALL_SFU_URL: ' http://sfu:8090 ', CALL_SFU_TOKEN: key })).toEqual({ appId: 'ledger-chat', token: key, base: 'http://sfu:8090/v1', ours: true });
    for (const [CALL_SFU_URL, CALL_SFU_TOKEN] of [['http://sfu:8090', undefined], ['http://sfu:8090', 'short'], ['sfu:8090', key], ['http://sfu:8090/path', key], ['http://a:b@sfu:8090', key], ['ftp://sfu', key], ['http://calls.example.org', key], ['http://203.0.113.7:8090', key], ['http://3405803783:8090', key], ['http://0xcb007107', key], ['http://172.32.0.1', key]])
      expect(sfuApp({ ...theirs, CALL_SFU_URL, CALL_SFU_TOKEN }), String(CALL_SFU_URL)).toBeNull();
    // The key goes with every order: outside the network of the house, only sealed.
    for (const u of ['https://calls.example.org', 'http://sfu.railway.internal:8090', 'http://127.0.0.1:8084', 'http://10.0.0.2:8090', 'http://172.20.0.4:8090', 'http://192.168.1.9']) expect(sfuApp({ CALL_SFU_URL: u, CALL_SFU_TOKEN: key })?.base, u).toBe(`${u}/v1`);
    expect(sfuApp({ ...theirs, CALL_SFU_URL: ' ', CALL_SFU_TOKEN: key })?.appId).toBe('abcdefgh12345678');
    // And the screen can say whose it is, in both ways of opening one.
    for (const [ours, say] of [[true, true], [undefined, undefined]] as const) {
      const { app } = cloudflare([{ status: 201, body: { sessionId: S1 } }, { status: 201, body: { sessionId: S1 } }, { body: { sessionDescription: { type: 'answer', sdp: SDP }, tracks: [{ mid: '0' }] } }]); const a = { ...app, ours };
      expect((await handleSfu(a, ANA, { op: 'open' })).body.ours).toBe(say); expect((await handleSfu(a, ANA, { op: 'open', sdp: SDP, tracks: [{ mid: '0', name: 'a' }] })).body.ours).toBe(say);
    }
  });

  it('opens a session with the voice, the camera and the screen, and never hands on its token', async () => {
    const { app, asked } = cloudflare([{ status: 201, body: { sessionId: S1 } }, { body: { sessionDescription: { type: 'answer', sdp: SDP }, tracks: [{ mid: '0' }, { mid: '1' }] } }]);
    const r = await handleSfu(app, ANA, { op: 'open', sdp: SDP, tracks: [{ mid: '0', name: 'a' }, { mid: '1', name: 'v' }] });
    expect(r).toEqual({ status: 200, body: { session: S1, ticket: sfuTicket(app, S1, ANA), sdp: SDP } });
    expect(asked.map((x) => `${x.method} ${x.url}`)).toEqual(['POST https://rtc.live.cloudflare.com/v1/apps/the-application/sessions/new', `POST https://rtc.live.cloudflare.com/v1/apps/the-application/sessions/${S1}/tracks/new`]);
    expect(asked[1].body).toEqual({ sessionDescription: { type: 'offer', sdp: SDP }, tracks: [{ location: 'local', mid: '0', trackName: 'a' }, { location: 'local', mid: '1', trackName: 'v' }] });
    expect(asked.every((x) => x.auth === 'Bearer THE-SECRET-TOKEN')).toBe(true); expect(JSON.stringify(r)).not.toContain('THE-SECRET-TOKEN');
  });

  it('lets nobody touch the session of another account, and asks Cloudflare nothing for them', async () => {
    const { app, asked } = cloudflare([]); const ticket = sfuTicket(app, S1, ANA);
    for (const op of [{ op: 'pull', tracks: [{ session: S2, name: 'a' }] }, { op: 'answer', sdp: SDP }, { op: 'layer', tracks: [{ mid: '0', rid: 'a' }] }, { op: 'close', mids: ['0'] }]) {
      expect((await handleSfu(app, BEA, { ...op, session: S1, ticket })).status).toBe(403);
      expect((await handleSfu(app, ANA, { ...op, session: S2, ticket })).status).toBe(403);
      expect((await handleSfu(app, ANA, { ...op, session: S1 })).status).toBe(403);
      expect((await handleSfu(app, ANA, { ...op, session: `${S1}/../${S2}`, ticket })).status).toBe(403);
    }
    expect(asked).toHaveLength(0);
    expect(sfuTicket(app, S1, ANA.toLowerCase())).toBe(ticket); expect(sfuTicket({ ...app, token: 'another' }, S1, ANA)).not.toBe(ticket);
  });

  it('asks for the size of each picture, going down by itself, and says which tracks were not there yet', async () => {
    const { app, asked } = cloudflare([{ body: { requiresImmediateRenegotiation: true, sessionDescription: { type: 'offer', sdp: SDP }, tracks: [{ sessionId: S2, trackName: 'v', errorCode: 'empty_track_error' }, { sessionId: S2, trackName: 'a', mid: '4' }] } }]);
    const r = await handleSfu(app, ANA, { op: 'pull', session: S1, ticket: sfuTicket(app, S1, ANA), tracks: [{ session: S2, name: 'a' }, { session: S2, name: 'v', rid: 'b' }] });
    expect(asked[0].body.tracks).toEqual([{ location: 'remote', sessionId: S2, trackName: 'a' }, { location: 'remote', sessionId: S2, trackName: 'v', simulcast: { preferredRid: 'b', priorityOrdering: 'asciibetical', ridNotAvailable: 'asciibetical' } }]);
    expect(r.body).toEqual({ sdp: SDP, tracks: [{ mid: '4' }, { error: 'empty_track_error' }] }); // each to its own, in whatever order they came
  });

  it('refuses what is not of a call, before asking anybody', async () => {
    const { app, asked } = cloudflare([]); const mine = { session: S1, ticket: sfuTicket(app, S1, ANA) };
    for (const b of [null, {}, { op: 'open', sdp: 'hello', tracks: [{ mid: '0', name: 'a' }] }, { op: 'open', sdp: SDP, tracks: [{ mid: '0', name: 'other' }] }, { op: 'open', sdp: `v=0${'x'.repeat(600_000)}`, tracks: [{ mid: '0', name: 'a' }] }]) expect((await handleSfu(app, ANA, b)).status).toBeGreaterThanOrEqual(400);
    for (const b of [{ op: 'pull', tracks: [] }, { op: 'pull', tracks: [{ session: '../x', name: 'a' }] }, { op: 'pull', tracks: Array.from({ length: 65 }, () => ({ session: S2, name: 'a' })) }, { op: 'layer', tracks: [{ mid: '0', rid: 'z' }] }, { op: 'close', mids: ['a b'] }, { op: 'delete' }]) expect((await handleSfu(app, ANA, { ...mine, ...b })).status).toBe(400);
    expect(asked).toHaveLength(0);
  });

  it('says what went wrong with a code, and not with what Cloudflare says at length', async () => {
    const { app } = cloudflare([{ status: 410, body: { errorCode: 'session_error', errorDescription: 'sdp was v=0 …' } }, new Error('no network'), { status: 429, body: {} }, { status: 200, body: { errorCode: 'renegotiation_pending', errorDescription: 'secret' } }]);
    const ask = () => handleSfu(app, ANA, { op: 'answer', sdp: SDP, session: S1, ticket: sfuTicket(app, S1, ANA) });
    expect(await ask()).toEqual({ status: 410, body: { error: 'session_error' } }); expect(await ask()).toEqual({ status: 502, body: { error: 'unreachable' } });
    expect((await ask()).status).toBe(429); expect(await ask()).toEqual({ status: 502, body: { error: 'renegotiation_pending' } });
  });

  it('the route asks who it is before anything, and writes nothing down', () => {
    const route = readFileSync('app/api/calls/sfu/route.ts', 'utf8'); const post = route.slice(route.indexOf('export async function POST'));
    expect(post.indexOf('requireWallet(req)')).toBeGreaterThan(0); expect(post.indexOf('requireWallet(req)')).toBeLessThan(post.indexOf('sfuApp()')); expect(post).toContain("prefix: 'rl:call-sfu-open'"); expect(post.indexOf('rl:call-sfu-open')).toBeLessThan(post.indexOf('handleSfu(app')); expect(post).toContain('checkRateLimit(auth.walletAddress');
    for (const f of [route, readFileSync('lib/calls/sfu/server.ts', 'utf8')]) { expect(f).not.toMatch(/console\.|logger|prisma/); }
    // What it does say in the log is how the keys are, and it is given nothing else (lib/calls/sfu/say.ts).
    expect(route.match(/saySfu\([^;]*/g)!.join(' ')).not.toMatch(/auth|wallet|session|ticket|body/);
    // The token is read in one file, and no part of the browser names it.
    for (const f of ['api', 'cloud', 'frames', 'keys', 'layers', 'media', 'room', 'said']) expect(readFileSync(`lib/calls/sfu/${f}.ts`, 'utf8')).not.toMatch(/CLOUDFLARE_SFU|from '\.\/server'.*(?<!type)$/);
  });
});
