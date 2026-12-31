/**
 * POST /api/wire/token: ten minutes of permission to reach our own message server, for the signed-in wallet.
 * 503 until the operator sets WIRE_JWT_PRIVATE_JWK (lib/wire/token.ts, infra/wire/README.md).
 */
import { NextRequest, NextResponse } from 'next/server';
import { requireWallet } from '@/lib/security/requireWallet';
import { checkRateLimit } from '@/lib/security/rateLimiter';
import { retryAfter } from '@/lib/security/retryAfter';
import { closedHere } from '@/lib/selfhost/access';
import { issueWireToken, wireKey } from '@/lib/wire/token';

export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store' };

export async function POST(req: NextRequest) {
  const key = wireKey();
  if (!key) return NextResponse.json({ error: 'NOT_CONFIGURED' }, { status: 503, headers: NO_STORE });
  const auth = await requireWallet(req);
  if (auth.errorResponse) return auth.errorResponse;
  // Ten minutes of messages are not given to somebody who was put out of somebody else's server. Never on ledgerchat.org.
  const closed = await closedHere(auth.walletAddress.toLowerCase());
  if (closed) return NextResponse.json({ error: closed.detail }, { status: closed.status, headers: NO_STORE });
  const rl = await checkRateLimit(auth.walletAddress.toLowerCase(), { max: 60, windowSec: 600, prefix: 'rl:wire-token' });
  if (!rl.allowed) return NextResponse.json({ error: 'RATE_LIMITED' }, { status: 429, headers: { ...NO_STORE, ...retryAfter(rl) } });
  const issued = await issueWireToken(auth.walletAddress, key);
  if (!issued) return NextResponse.json({ error: 'WALLET_NOT_SUPPORTED' }, { status: 422, headers: NO_STORE });
  return NextResponse.json(issued, { headers: NO_STORE });
}
