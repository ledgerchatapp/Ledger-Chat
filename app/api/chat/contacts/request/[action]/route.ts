/**
 * POST /api/chat/contacts/request/[action]
 * action = "accept" | "reject"
 *
 * Body: { requestId: string }
 *
 * On accept:  upserts both directions in ChatContact so both wallets see each other,
 *             marks the request ACCEPTED, creates a notification for the requester.
 * On reject:  marks the request REJECTED (no notification sent — keeps it silent).
 */
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getVerifiedCaller } from '@/lib/security/verifiedCaller';
import { isMutuallyBlocked } from '@/lib/chat/blockFirewall';
import { answerContactRequest, contactCacheKeys } from '@/lib/chat/contact-request-store';
import { notifyAccepted } from '@/lib/notifications/contact-accepted';
import { publishUserEvent } from '@/lib/events/publish';
import { safeRedisDel } from '@/lib/redis/client';
import { readJson } from '@/lib/security/readJson';

export const dynamic = 'force-dynamic';

// The session (revocation-aware), never a client-supplied address.
const resolveCallerAddress = (req: NextRequest) => getVerifiedCaller(req);


export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ action: string }> }
) {
  try {
    const caller = await resolveCallerAddress(req);
    const resolvedParams = await params;
    const action = resolvedParams.action;
    if (!caller) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    if (action !== 'accept' && action !== 'reject') {
      return NextResponse.json({ error: 'Invalid action. Use accept or reject.' }, { status: 400 });
    }

    const read = await readJson<any>(req);
    if (read.refused) return read.refused;
    const { requestId } = read.body;
    if (typeof requestId !== 'string' || !requestId || requestId.length > 64) {
      return NextResponse.json({ error: 'requestId required' }, { status: 400 });
    }

    // Fetch and validate the request belongs to the caller as recipient
    const request = await prisma.chatContactRequest.findUnique({
      where: { id: requestId },
    });

    if (!request) return NextResponse.json({ error: 'Request not found' }, { status: 404 });
    
    if (request.toAddress !== caller) {
      return NextResponse.json({ error: 'Forbidden — you are not the recipient of this request' }, { status: 403 });
    }
    if (request.status !== 'PENDING') {
      return NextResponse.json({ ok: true, status: request.status, message: 'Already resolved' });
    }

    // Accepting across a block (either direction) is refused without saying who blocked.
    if (action === 'accept' && await isMutuallyBlocked(caller, request.fromAddress)) {
      return NextResponse.json({ error: 'Cannot accept this request' }, { status: 403 });
    }

    // One transaction: the request and both contact lists change together, and only one of several
    // answers at once (two taps, two devices) is the one that counts.
    const answer = await answerContactRequest(request, action);
    if (!answer.changed) {
      if (!answer.status) return NextResponse.json({ error: 'Request not found' }, { status: 404 });
      return NextResponse.json({ ok: true, status: answer.status, message: 'Already resolved' });
    }

    if (action === 'accept') {
      // Whose status each one sees, and the contact list a device opens its chats from.
      await safeRedisDel(...contactCacheKeys([caller, request.fromAddress]));
      await notifyAccepted({ requester: request.fromAddress, accepter: caller });
      // Phase 3: the requester learns of the acceptance (as the notification already says) and the
      // accepter's other devices update their list.
      await publishUserEvent([request.fromAddress, caller], 'contacts');
    } else {
      // Silent for the requester: only the rejecter's own devices are told.
      await publishUserEvent(caller, 'contacts');
    }
    return NextResponse.json({ ok: true, status: answer.status });
  } catch (err) {
    console.error('[ChatContactRequest] Action error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
