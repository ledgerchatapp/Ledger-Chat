/** lib/calls/sfu/api.ts: the five things the app asks our server for a call through the server (app/api/calls/sfu). 28 Dec 2026. */
import type { Rid } from './layers';
import type { SfuTrack } from './server';

export interface Opened { session: string; ticket: string; sdp?: string; /** The server is ours (relay/sfu), and not Cloudflare's. */ ours?: boolean }
export interface Wanted { session: string; name: SfuTrack; rid?: Rid }
export type Pulled = { mid: string; error?: undefined } | { mid?: undefined; error: string };
type Mine = Pick<Opened, 'session' | 'ticket'>;

export class SfuError extends Error {
  constructor(readonly status: number, readonly code: string) { super(`sfu ${status} ${code}`); }
  /** The server is not configured, or this app may not use it: there is nothing to try again. */
  get off() { return this.status === 503 && this.code === 'off'; }
  /** The media server, or the app's, did not answer: it says nothing of the session. */
  get nobody() { return this.status >= 500 && !this.off && (this.status !== 502 || /^(unreachable|http_5|internal_error|failed)/.test(this.code)); }
}

export interface SfuApi {
  open(o?: { sdp: string; tracks: Array<{ mid: string; name: SfuTrack }> }): Promise<Opened>;
  pull(s: Mine, tracks: Wanted[]): Promise<{ sdp: string | null; tracks: Pulled[] }>;
  answer(s: Mine, sdp: string): Promise<void>;
  layer(s: Mine, tracks: Array<{ mid: string; rid: Rid }>): Promise<void>;
  close(s: Mine, mids: string[]): Promise<void>;
}

export function sfuApi(send: (body: unknown) => Promise<{ status: number; body: any }> = overHttp): SfuApi {
  const ask = async (body: Record<string, unknown>) => {
    const r = await send(body);
    if (r.status !== 200) throw new SfuError(r.status, String(r.body?.error ?? 'failed'));
    return r.body;
  };
  const mine = ({ session, ticket }: Mine) => ({ session, ticket });
  return {
    open: (o) => ask({ op: 'open', ...(o ?? {}) }),
    pull: (s, tracks) => ask({ op: 'pull', ...mine(s), tracks }),
    answer: async (s, sdp) => { await ask({ op: 'answer', ...mine(s), sdp }); },
    layer: async (s, tracks) => { await ask({ op: 'layer', ...mine(s), tracks }); },
    close: async (s, mids) => { await ask({ op: 'close', ...mine(s), mids }); },
  };
}

async function overHttp(body: unknown): Promise<{ status: number; body: any }> {
  const res = await fetch('/api/calls/sfu', { method: 'POST', credentials: 'include', cache: 'no-store', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(10_000) });
  return { status: res.status, body: await res.json().catch(() => null) };
}
