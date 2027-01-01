/**
 * POST /api/agents/wire-token: ten minutes of permission to reach our own message server, for a linked agent, and where that
 * server is.
 *
 * The agent also learns here which network the chat is on: 404 OTHER_NETWORK while it is still on the old one
 * (lib/wire/config.ts). It asks before it connects, so nobody has to change anything on their computer the day the chat moves.
 *
 * Authentication is the agent key only (Authorization: Bearer lca_…), as in /api/agents/xmtp-token.
 */
import { NextRequest, NextResponse } from 'next/server';
import { checkRateLimit, getClientIP } from '@/lib/security/rateLimiter';
import { retryAfter } from '@/lib/security/retryAfter';
import { agentPepper } from '@/lib/agents/keys';
import { authenticateAgent } from '@/lib/agents/service';
import { prismaAgentStore } from '@/lib/agents/store';
import { wireConfig } from '@/lib/wire/config';
import { issueWireToken, wireKey } from '@/lib/wire/token';
import { NO_STORE, agentErrorResponse, agentsOff } from '../http';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const pepper = agentPepper();
  if (!pepper) return agentsOff();
  const ipLimit = await checkRateLimit(getClientIP(req), { max: 600, windowSec: 600, prefix: 'rl:agent-wire-ip' });
  if (!ipLimit.allowed) return NextResponse.json({ error: 'RATE_LIMITED' }, { status: 429, headers: { ...NO_STORE, ...retryAfter(ipLimit) } });
  try {
    const agent = await authenticateAgent(await prismaAgentStore(), req.headers.get('authorization'), pepper);
    const rl = await checkRateLimit(agent.id, { max: 60, windowSec: 600, prefix: 'rl:agent-wire' });
    if (!rl.allowed) return NextResponse.json({ error: 'RATE_LIMITED' }, { status: 429, headers: { ...NO_STORE, ...retryAfter(rl) } });
    const chat = wireConfig();
    if (!chat) return NextResponse.json({ error: 'OTHER_NETWORK' }, { status: 404, headers: NO_STORE });
    const key = wireKey();
    const issued = key && (await issueWireToken(agent.agentAddress, key));
    // The chat is on our network and there is no key for it: a mistake in the configuration, and not a reason to go back.
    if (!issued) return NextResponse.json({ error: 'NOT_CONFIGURED' }, { status: 503, headers: NO_STORE });
    return NextResponse.json({ ...issued, url: chat.url, log: chat.log }, { headers: NO_STORE });
  } catch (e) {
    return agentErrorResponse(e);
  }
}
