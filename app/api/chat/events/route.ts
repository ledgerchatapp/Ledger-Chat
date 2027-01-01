/**
 * GET /api/chat/events — one Server-Sent Events stream per signed-in tab (phase 3, 2 Dec 2026,
 * docs/SCALABILITY_PLAN.md §7). It replaces the background polls of the chat screen: while it is
 * live, those polls slow down to a few minutes and run at once when an event says so.
 *
 * Wire format:
 *   event: hello   data: {"mode":"live"|"degraded"}   first message; "degraded" = keep polling normally
 *   event: mode    data: {"mode":...}                  the cross-instance subscriber went down or came back
 *   event: <kind>  data: {}                            lib/events/kinds.ts; refetch that route
 *   event: ping    data: {}                            every 25 s, so the tab can tell a dead stream
 *   event: bye     data: {}                            the server rotates the stream (≈10 min); reconnect
 *
 * No message content, amount, address or id is sent. Signed-in accounts only (requireWallet).
 * Per instance at most MAX_EVENT_STREAMS streams (default 4000); above that, 503 with Retry-After,
 * and the tab keeps polling. EVENTS_SSE_DISABLED=1 turns the route off (503) without a deploy of
 * the client.
 */
import { NextRequest } from 'next/server';
import { requireWallet } from '@/lib/security/requireWallet';
import { userEventHub } from '@/lib/events/hub';
import { normAccount, type UserEventKind } from '@/lib/events/kinds';
import { COALESCE_MS, PING_MS, ROTATE_MS } from '@/lib/events/config';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

let open = 0;

function maxStreams(): number {
  const v = Number(process.env.MAX_EVENT_STREAMS || '');
  return Number.isFinite(v) && v >= 50 ? Math.floor(v) : 4000;
}

const unavailable = (retryAfterS: number) =>
  new Response(JSON.stringify({ error: 'Event stream unavailable' }), {
    status: 503,
    headers: { 'Content-Type': 'application/json', 'Retry-After': String(retryAfterS), 'Cache-Control': 'no-store' },
  });

export async function GET(req: NextRequest) {
  if (process.env.EVENTS_SSE_DISABLED === '1') return unavailable(300);
  const auth = await requireWallet(req);
  if (auth.errorResponse) return auth.errorResponse;
  const account = normAccount(auth.walletAddress);
  if (!account) return new Response(null, { status: 401 });
  if (open >= maxStreams()) return unavailable(60);

  open += 1;
  const encoder = new TextEncoder();
  let cleanup: () => void = () => {};

  const stream = new ReadableStream({
    start(controller) {
      let closed = false;
      const lastSent = new Map<UserEventKind, number>();
      const waiting = new Map<UserEventKind, ReturnType<typeof setTimeout>>();
      const write = (event: string, data: unknown = {}) => {
        if (closed) return;
        try { controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)); } catch { cleanup(); }
      };
      const mode = () => ({ mode: userEventHub.healthy() ? 'live' : 'degraded' });

      const offEvents = userEventHub.on(account, (kind) => {
        // The first at once, and the rest of the same second together when it ends. They used to be dropped: the tab had
        // already asked, so the last change of a burst was not seen until the next slow check (1 Jan 2027).
        if (waiting.has(kind)) return;
        const send = () => { waiting.delete(kind); lastSent.set(kind, Date.now()); write(kind); };
        const left = (lastSent.get(kind) ?? 0) + COALESCE_MS - Date.now();
        if (left <= 0) send(); else waiting.set(kind, setTimeout(send, left));
      });
      const offHealth = userEventHub.onHealth(() => write('mode', mode()));
      const ping = setInterval(() => write('ping'), PING_MS);
      // ±20 % so streams opened together do not all reconnect together.
      const rotate = setTimeout(() => { write('bye'); cleanup(); }, Math.round(ROTATE_MS * (0.8 + Math.random() * 0.4)));
      (ping as any).unref?.();
      (rotate as any).unref?.();

      cleanup = () => {
        if (closed) return;
        closed = true;
        open = Math.max(0, open - 1);
        clearInterval(ping);
        clearTimeout(rotate);
        for (const w of waiting.values()) clearTimeout(w);
        try { offEvents(); } catch { /* gone */ }
        try { offHealth(); } catch { /* gone */ }
        req.signal.removeEventListener('abort', cleanup);
        try { controller.close(); } catch { /* already closed */ }
      };
      req.signal.addEventListener('abort', cleanup);
      if (req.signal.aborted) { cleanup(); return; }

      // retry: the browser's reconnect delay after a dropped stream (EventSource default is ~3 s).
      try { controller.enqueue(encoder.encode('retry: 5000\n\n')); } catch { cleanup(); return; }
      write('hello', mode());
    },
    cancel() { cleanup(); },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
