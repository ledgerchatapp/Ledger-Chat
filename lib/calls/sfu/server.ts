/**
 * lib/calls/sfu/server.ts: our server's side of group calls through a media server: ours (relay/sfu, 31 Dec 2026) or Cloudflare Realtime SFU,
 * which speaks the same five orders (28 Dec 2026). With both told, ours.
 *
 * The SFU receives each person's sound and picture once and hands it to the others. What it hands on is closed by
 * the app before it leaves (lib/calls/sfu/frames.worker.ts), so neither that server nor this one can open it.
 *
 * The browser never gets the app's token. It asks for five things (open, pull, answer, layer, close) and each is
 * checked here and made into a call to it. A session can only be changed by the account that opened it: `open`
 * gives a ticket, an HMAC of the session and the account, and the rest ask for it. To receive somebody's tracks one
 * has to know their session, a random name that they say only in the group's encrypted conversation.
 *
 * What this server sees: which account opens a session, and which sessions it asks to receive. It writes neither down.
 *
 * Pure but for `fetch`, so the bench plays it against a server that speaks as Cloudflare does (scripts/calls/sfu-lab.mjs).
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

export const SFU_API = 'https://rtc.live.cloudflare.com/v1';
/** The tracks of one person: voice, camera and screen. */
export type SfuTrack = 'a' | 'v' | 's';
const NAMES: readonly string[] = ['a', 'v', 's'];
const RIDS: readonly string[] = ['a', 'b', 'c'];
const SESSION = /^[A-Za-z0-9_-]{8,128}$/;
const MID = /^[A-Za-z0-9_-]{1,32}$/;
/** An offer of one person is some 6 KB; an answer for a hundred of them, some 200. */
const MAX_SDP = 512 * 1024;
/** Cloudflare takes 64 tracks at a time, and so does ours. */
export const MAX_TRACKS = 64;

export interface SfuApp { appId: string; token: string; base?: string; /** relay/sfu, on a machine of ours. */ ours?: boolean; fetch?: typeof fetch }
export interface SfuReply { status: number; body: Record<string, unknown> }

export function sfuApp(env: Record<string, string | undefined> = { CALL_SFU_URL: process.env.CALL_SFU_URL, CALL_SFU_TOKEN: process.env.CALL_SFU_TOKEN, CLOUDFLARE_SFU_APP_ID: process.env.CLOUDFLARE_SFU_APP_ID, CLOUDFLARE_SFU_APP_TOKEN: process.env.CLOUDFLARE_SFU_APP_TOKEN }): SfuApp | null {
  const url = env.CALL_SFU_URL?.trim(), key = env.CALL_SFU_TOKEN?.trim();
  // Ours, or none: with its address badly written, a call does not go to another company in silence.
  if (url) return key && key.length >= 32 && isOurServer(url) ? { appId: 'ledger-chat', token: key, base: `${url}/v1`, ours: true } : null;
  const appId = env.CLOUDFLARE_SFU_APP_ID?.trim(); const token = env.CLOUDFLARE_SFU_APP_TOKEN?.trim();
  return appId && token && /^[A-Za-z0-9_-]{8,128}$/.test(appId) ? { appId, token } : null;
}

/** Its address alone, and by https unless it is in the same network: the key goes with every order. */
function isOurServer(url: string): boolean {
  if (!/^https?:\/\/[A-Za-z0-9.-]+(?::\d{1,5})?$/.test(url) || !URL.canParse(url)) return false;
  // As whoever connects reads it: an address may also be written as one number.
  const { protocol, hostname: at } = new URL(url);
  return protocol === 'https:' || !at.includes('.') || /\.internal$/.test(at) || /^(127|10|192\.168|172\.(1[6-9]|2\d|3[01]))(\.\d{1,3}){2,3}$/.test(at);
}

export function sfuTicket(app: SfuApp, session: string, account: string): string {
  return createHmac('sha256', app.token).update(`ledger-chat sfu ticket v1\0${session}\0${account.toLowerCase()}`).digest('base64url');
}
function owns(app: SfuApp, session: unknown, account: string, ticket: unknown): session is string {
  if (typeof session !== 'string' || !SESSION.test(session) || typeof ticket !== 'string') return false;
  const want = Buffer.from(sfuTicket(app, session, account)); const got = Buffer.from(ticket);
  return want.length === got.length && timingSafeEqual(want, got);
}

const bad = (error: string, status = 400): SfuReply => ({ status, body: { error } });
const isSdp = (v: unknown): v is string => typeof v === 'string' && v.startsWith('v=0') && v.length <= MAX_SDP;
const list = <T>(v: unknown, ok: (x: any) => T | null): T[] | null => {
  if (!Array.isArray(v) || !v.length || v.length > MAX_TRACKS) return null;
  const out = v.map(ok); return out.every((x) => x !== null) ? (out as T[]) : null;
};

class Refused extends Error { constructor(readonly status: number, readonly code: string) { super(code); } }

async function ask(app: SfuApp, method: 'POST' | 'PUT', path: string, body?: unknown): Promise<any> {
  let res: Response;
  try {
    res = await (app.fetch ?? fetch)(`${app.base ?? SFU_API}/apps/${app.appId}${path}`, {
      method, cache: 'no-store', signal: AbortSignal.timeout(8_000),
      headers: { authorization: `Bearer ${app.token}`, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch { throw new Refused(502, 'unreachable'); }
  const data = await res.json().catch(() => null);
  // Only the code goes on: what it says at length may quote what it was sent.
  if (!res.ok || !data || data.errorCode) throw new Refused(res.status === 410 ? 410 : res.status === 429 ? 429 : 502, String(data?.errorCode ?? `http_${res.status}`).slice(0, 60));
  return data;
}

/** One request of the browser. `account` comes from the session of the app, never from the request. */
export async function handleSfu(app: SfuApp, account: string, body: any): Promise<SfuReply> {
  // The screen says whose server the call goes through.
  const whose = app.ours ? { ours: true } : {};
  try {
    if (body?.op === 'open') {
      if (body.sdp === undefined) {
        const { sessionId } = await ask(app, 'POST', '/sessions/new');
        return SESSION.test(String(sessionId)) ? { status: 200, body: { session: sessionId, ticket: sfuTicket(app, sessionId, account), ...whose } } : bad('no_session', 502);
      }
      const tracks = list(body.tracks, (t) => (NAMES.includes(t?.name) && MID.test(String(t?.mid)) ? { location: 'local', mid: String(t.mid), trackName: t.name } : null));
      if (!isSdp(body.sdp) || !tracks) return bad('invalid');
      const { sessionId } = await ask(app, 'POST', '/sessions/new');
      if (!SESSION.test(String(sessionId))) return bad('no_session', 502);
      const made = await ask(app, 'POST', `/sessions/${sessionId}/tracks/new`, { sessionDescription: { type: 'offer', sdp: body.sdp }, tracks });
      if (!isSdp(made.sessionDescription?.sdp) || made.tracks?.some((t: any) => t?.errorCode)) return bad('not_published', 502);
      return { status: 200, body: { session: sessionId, ticket: sfuTicket(app, sessionId, account), sdp: made.sessionDescription.sdp, ...whose } };
    }
    if (!owns(app, body?.session, account, body?.ticket)) return bad('not_yours', 403);
    const at = `/sessions/${body.session}`;
    switch (body.op) {
      case 'pull': {
        const tracks = list(body.tracks, (t) => {
          if (typeof t?.session !== 'string' || !SESSION.test(t.session) || !NAMES.includes(t.name) || (t.rid !== undefined && !RIDS.includes(t.rid))) return null;
          return { location: 'remote', sessionId: t.session, trackName: t.name, ...(t.rid ? { simulcast: { preferredRid: t.rid, priorityOrdering: 'asciibetical', ridNotAvailable: 'asciibetical' } } : {}) };
        });
        if (!tracks) return bad('invalid');
        const made = await ask(app, 'POST', `${at}/tracks/new`, { tracks });
        const got = Array.isArray(made.tracks) ? made.tracks : [];
        return { status: 200, body: {
          sdp: isSdp(made.sessionDescription?.sdp) ? made.sessionDescription.sdp : null,
          // In the order they were asked for. Each can fail alone: somebody who is only just arriving.
          tracks: tracks.map((x, i) => {
            const g = got.find((y: any) => y?.sessionId === x.sessionId && y?.trackName === x.trackName) ?? got[i];
            return g && !g.errorCode && MID.test(String(g.mid)) ? { mid: String(g.mid) } : { error: String(g?.errorCode ?? 'missing').slice(0, 60) };
          }),
        } };
      }
      case 'answer':
        if (!isSdp(body.sdp)) return bad('invalid');
        await ask(app, 'PUT', `${at}/renegotiate`, { sessionDescription: { type: 'answer', sdp: body.sdp } });
        return { status: 200, body: { ok: true } };
      case 'layer': {
        const tracks = list(body.tracks, (t) => (MID.test(String(t?.mid)) && RIDS.includes(t?.rid) ? { mid: String(t.mid), simulcast: { preferredRid: t.rid, priorityOrdering: 'asciibetical', ridNotAvailable: 'asciibetical' } } : null));
        if (!tracks) return bad('invalid');
        await ask(app, 'PUT', `${at}/tracks/update`, { tracks });
        return { status: 200, body: { ok: true } };
      }
      case 'close': {
        const tracks = list(body.mids, (m) => (MID.test(String(m)) ? { mid: String(m) } : null));
        if (!tracks) return bad('invalid');
        await ask(app, 'PUT', `${at}/tracks/close`, { tracks, force: true });
        return { status: 200, body: { ok: true } };
      }
      default: return bad('invalid');
    }
  } catch (e) {
    if (e instanceof Refused) return bad(e.code, e.status);
    throw e;
  }
}
