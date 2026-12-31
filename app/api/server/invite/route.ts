/**
 * POST /api/server/invite { code }: keeps an invitation to this server for the account that is about to be opened in this browser. Only on
 * a server that is not ledgerchat.org (lib/site/self-host.ts). It is taken later, in /api/siwe/verify (lib/selfhost/access.ts): opening the
 * link twice, or on the wrong device, spends nothing.
 */
import { NextRequest, NextResponse } from 'next/server';
import { signInLimited } from '@/lib/security/signInLimit';
import { readJson } from '@/lib/security/readJson';
import { EXPIRED, NEEDED, readInvite, SERVER_INVITE_COOKIE, SERVER_INVITE_TTL_S } from '@/lib/selfhost/access';
import { selfHost } from '@/lib/site/self-host';

export const dynamic = 'force-dynamic';
const NO_STORE = { 'Cache-Control': 'no-store' };

export async function POST(req: NextRequest) {
  if (!selfHost()) return NextResponse.json({ error: 'Not found.' }, { status: 404, headers: NO_STORE });
  const wait = await signInLimited(req, { prefix: 'rl:server-invite', windowSec: 60, perClient: 10, perAddress: 120 });
  if (wait) return NextResponse.json({ error: 'Too many attempts. Wait a minute and try again.' }, { status: 429, headers: { ...NO_STORE, 'Retry-After': String(wait) } });
  const { body, refused } = await readJson<{ code?: unknown }>(req, { maxBytes: 1_024 });
  if (refused) return refused;
  const invite = readInvite(body.code);
  if (!invite.ok) return NextResponse.json({ error: (invite.why === 'expired' ? EXPIRED : NEEDED).error }, { status: 403, headers: NO_STORE });
  const secure = process.env.NODE_ENV === 'production';
  const res = NextResponse.json({ ok: true }, { headers: NO_STORE });
  // SameSite=None as the other cookies of signing in: on an iPhone, coming back from a wallet app counts as another site.
  res.cookies.set(SERVER_INVITE_COOKIE, String(body.code), {
    httpOnly: true, secure, sameSite: secure ? 'none' : 'lax', path: '/api/siwe',
    maxAge: Math.min(SERVER_INVITE_TTL_S, Math.max(60, invite.ends - Math.floor(Date.now() / 1000))),
  });
  return res;
}
