import { NextRequest, NextResponse } from 'next/server';
import { requireWallet } from '@/lib/security/requireWallet';
import { checkRateLimit } from '@/lib/security/rateLimiter';
import { retryAfter } from '@/lib/security/retryAfter';
import { readJson } from '@/lib/security/readJson';
import { handleSfu, sfuApp } from '@/lib/calls/sfu/server';
import { saySfu } from '@/lib/calls/sfu/say';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * POST /api/calls/sfu { op, … }: group calls through a media server: ours (relay/sfu, with CALL_SFU_URL and CALL_SFU_TOKEN) or Cloudflare Realtime SFU
 * (CLOUDFLARE_SFU_APP_ID and CLOUDFLARE_SFU_APP_TOKEN). lib/calls/sfu/server.ts says what each op does and what this server sees. Signed-in
 * sessions only. Without either it answers 503 "off", and the app calls person to person through the relay, as before.
 *
 * There is no limit on people or on spending (the operator's decision, 28 Dec 2026). The one here is on requests, against
 * somebody who asks without end: a call of fifty people with a network that comes and goes stays far below it.
 */
export async function POST(req: NextRequest) {
  const headers = { 'cache-control': 'private, no-store' };
  const auth = await requireWallet(req);
  if (auth.errorResponse) return auth.errorResponse;
  const app = sfuApp();
  if (!app) { saySfu({ is: 'off' }); return NextResponse.json({ error: 'off' }, { status: 503, headers }); }
  const rl = await checkRateLimit(auth.walletAddress, { max: 600, windowSec: 60, prefix: 'rl:call-sfu' });
  if (!rl.allowed) return NextResponse.json({ error: 'too_many' }, { status: 429, headers: { ...headers, ...retryAfter(rl) } });
  // What a call of a hundred people agrees with the server is some 200 KB.
  const { body, refused } = await readJson(req, { maxBytes: 600_000 });
  if (refused) return refused;
  // Each one opened takes a place in the media server, for all. Coming in is two, and so is coming back after a change of network.
  if ((body as { op?: unknown } | null)?.op === 'open') {
    const open = await checkRateLimit(auth.walletAddress, { max: 30, windowSec: 60, prefix: 'rl:call-sfu-open' });
    if (!open.allowed) return NextResponse.json({ error: 'too_many' }, { status: 429, headers: { ...headers, ...retryAfter(open) } });
  }
  const { status, body: reply } = await handleSfu(app, auth.walletAddress, body);
  // Only of opening one: what fails in the middle of a call says nothing of the keys.
  if ((body as { op?: unknown } | null)?.op === 'open' && (status === 200 || status >= 500)) saySfu(status === 200 ? { is: 'works', ours: app.ours } : { is: 'refused', ours: app.ours, code: String((reply as { error?: unknown }).error ?? status) });
  return NextResponse.json(reply, { status, headers });
}
