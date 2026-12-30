/**
 * POST /api/beta/add-money: one question to Shield's service for the signed-in person (lib/aztec/add-money/relay.ts).
 *   { op: 'nonce' | 'authenticate' | 'poch' | 'passport', message?, signature?, token?, amount? } → { status, text }
 *
 * `status` and `text` are Shield's own; a status other than 200 of this route is ours. Under /api/beta, so the
 * middleware asks for the session, the document, the same origin and the country first. Off with the feature. No
 * amount, address, signature or token is stored or written to a log.
 */
import { NextRequest, NextResponse } from 'next/server';
import { requireWallet } from '@/lib/security/requireWallet';
import { checkRateLimit } from '@/lib/security/rateLimiter';
import { readJson } from '@/lib/security/readJson';
import { addMoneyAvailability } from '@/lib/aztec/add-money/flag';
import { askShield } from '@/lib/aztec/add-money/relay';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const say = (body: unknown, status: number, headers: Record<string, string> = {}) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } });

export async function POST(req: NextRequest) {
  const auth = await requireWallet(req);
  if (auth.errorResponse) return auth.errorResponse;
  const on = addMoneyAvailability();
  if (!on.ok || !on.newDeposits) return say({ error: 'Adding money is not open.' }, 404);
  // A deposit asks four times.
  const rl = await checkRateLimit(auth.walletAddress.toLowerCase(), { max: 24, windowSec: 60, prefix: 'rl:add-money' });
  if (!rl.allowed) return say({ error: 'Too many tries. Wait a minute.' }, 429, { 'Retry-After': '60' });
  const { body, refused } = await readJson<Record<string, any>>(req, { maxBytes: 24_000, maxDepth: 2 });
  if (refused) return refused;
  try {
    const reply = await askShield(on.pins, body.op, { message: body.message, signature: body.signature, token: body.token, amount: body.amount });
    return reply ? say(reply, 200) : say({ error: 'Invalid request.' }, 400);
  } catch (e) {
    console.warn(`[add money] Shield did not answer (${(e as Error)?.name ?? 'error'})`);
    return say({ error: 'Shield does not answer.' }, 502);
  }
}
