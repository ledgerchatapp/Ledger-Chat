/**
 * /api/chat/contacts/request
 *
 * Instagram-style peer-to-peer contact request system.
 *
 * POST  — Send a friend request (fromAddress → toAddress)
 * GET   — List incoming or outgoing requests for the authenticated wallet
 */
import { NextRequest, NextResponse } from 'next/server';
import { storeUnavailable } from '@/lib/api/store-unavailable';
import { prisma } from '@/lib/prisma';
import { getVerifiedCaller } from '@/lib/security/verifiedCaller';
import { isMutuallyBlocked, blockedCounterparties } from '@/lib/chat/blockFirewall';
import { contactCacheKeys, sendContactRequest } from '@/lib/chat/contact-request-store';
import { publicNames } from '@/lib/chat/public-names';
import { shortWallet } from '@/lib/chat/public-name';
import { applyProfilePrivacy } from '@/lib/privacy/visibility-server';
import { audiencesFrom } from '@/lib/privacy/visibility';
import { notifyAccepted } from '@/lib/notifications/contact-accepted';
import { checkRateLimit } from '@/lib/security/rateLimiter';
import { retryAfter, retryIn } from '@/lib/security/retryAfter';
import { safeRedisDel } from '@/lib/redis/client';
import { publishUserEvent } from '@/lib/events/publish';
import { inboxCacheKey } from '@/lib/notifications/inbox';
import { readJson } from '@/lib/security/readJson';

/** An EVM address or an Aztec address (both are used as contact ids). */
const ADDRESS_RE = /^0x(?:[0-9a-f]{40}|[0-9a-f]{64})$/;

export const dynamic = 'force-dynamic';

/** Requests in one answer. `total` says how many there are. */
const MAX_LISTED = 200;

// The session (revocation-aware), never a client-supplied address.
const resolveCallerAddress = (req: NextRequest) => getVerifiedCaller(req);


// ─── POST /api/chat/contacts/request ─────────────────────────────────────────
// Body: { toAddress: string }
// Creates a PENDING request, then drops a Notification row for the recipient.
export async function POST(req: NextRequest) {
  try {
    const caller = await resolveCallerAddress(req);
    if (!caller) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const read = await readJson<any>(req);
    if (read.refused) return read.refused;
    const { toAddress } = read.body;
    if (!toAddress || typeof toAddress !== 'string') {
      return NextResponse.json({ error: 'toAddress is required' }, { status: 400 });
    }

    const to = toAddress.toLowerCase().trim();
    // Requests (and the notification each one creates) go to real addresses
    // only, and one account cannot flood others with them.
    if (!ADDRESS_RE.test(to)) {
      return NextResponse.json({ error: 'toAddress must be a wallet address' }, { status: 400 });
    }
    const rl = await checkRateLimit(caller, { max: 30, windowSec: 3600, prefix: 'rl:contact-req' });
    if (!rl.allowed) {
      return NextResponse.json({ error: 'Too many contact requests. Try again later.' }, { status: 429, headers: retryAfter(rl) });
    }

    if (to === caller) {
      return NextResponse.json({ error: 'Cannot send request to yourself' }, { status: 400 });
    }
    // A block in either direction: no request row, no notification, no hint of who blocked.
    if (await isMutuallyBlocked(caller, to)) {
      return NextResponse.json({ error: 'Cannot send contact request' }, { status: 403 });
    }

    // One transaction, one writer at a time for these two people (lib/chat/contact-request-store.ts).
    const outcome = await sendContactRequest(caller, to);
    if (outcome.status === 'ALREADY_CONNECTED' || outcome.status === 'ALREADY_PENDING') {
      return NextResponse.json({ ok: true, status: outcome.status });
    }
    if (outcome.status === 'DECLINED') {
      return NextResponse.json({ error: 'Request was declined. You can try again after 24 hours.' }, { status: 429, headers: retryIn(outcome.retryInMs / 1000) });
    }
    if (outcome.status === 'ACCEPTED_THEIRS') {
      // They had asked first, and adding them back is a yes: both are connected and nothing waits.
      await safeRedisDel(...contactCacheKeys([caller, to]));
      await notifyAccepted({ requester: to, accepter: caller });
      await publishUserEvent([to, caller], 'contacts');
      return NextResponse.json({ ok: true, status: 'ALREADY_CONNECTED' });
    }

    // Resolve the recipient's User.id to attach the notification
    const recipientUser = await prisma.user.findFirst({
      where: { walletAddress: to },
      select: { id: true },
    }).catch(() => null);

    if (recipientUser?.id) {
      const callerName = (await publicNames([caller])).get(caller) ?? shortWallet(caller);
      // The request is saved: a notification that fails must not tell the sender that it was not.
      await prisma.notification.create({
        data: {
          userId: recipientUser.id,
          title: 'New Contact Request',
          message: `${callerName} wants to connect with you.`,
          type: 'CONTACT_REQUEST',
          actionUrl: `/chat?requests=1`,
          read: false,
        },
      }).catch((err: unknown) => console.warn('[ChatContactRequest] notification not saved:', (err as Error)?.message));
      await safeRedisDel(inboxCacheKey(to));
    }
    // Phase 3: the recipient's open tabs (badge, panel) and the sender's other devices refetch now.
    await publishUserEvent([to, caller], 'contacts');

    return NextResponse.json({ ok: true, status: 'SENT' });
  } catch (err) {
    console.error('[ChatContactRequest] POST error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// ─── GET /api/chat/contacts/request?direction=incoming|outgoing ──────────────
export async function GET(req: NextRequest) {
  try {
    const caller = await resolveCallerAddress(req);
    if (!caller) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const dir = new URL(req.url).searchParams.get('direction') ?? 'incoming';
    
    // Requests are keyed by the canonical session EVM address only (the old
    // derived "Aztec address" was not a real Aztec address; CLAUDE.md §3).
    const incoming = dir === 'incoming';
    const hidden = [...(await blockedCounterparties(caller))];
    const where = incoming
      ? { toAddress: caller, status: 'PENDING', ...(hidden.length && { fromAddress: { notIn: hidden } }) }
      : { fromAddress: caller, status: { in: ['PENDING', 'ACCEPTED', 'REJECTED'] }, ...(hidden.length && { toAddress: { notIn: hidden } }) };
    const requests = await prisma.chatContactRequest.findMany({ where, orderBy: { createdAt: 'desc' }, take: MAX_LISTED });
    // The bell counts all that wait, also those past the ones listed.
    const total = requests.length < MAX_LISTED ? requests.length : await prisma.chatContactRequest.count({ where });

    // Enrich with user profiles
    const other = (r: { fromAddress: string; toAddress: string }) => (incoming ? r.fromAddress : r.toAddress).toLowerCase();
    const addresses = [...new Set(requests.map(other))];
    const users = addresses.length ? await prisma.user.findMany({
      where: { walletAddress: { in: addresses } },
      select: { walletAddress: true, chatName: true, displayName: true, avatarUrl: true, isZkVerified: true, tier: true, extendedSettings: true },
    }) : [];
    const userMap = new Map(users.map((u) => [u.walletAddress.toLowerCase(), u]));
    const names = await publicNames(addresses, users);
    // Settings → Privacy → Profile photo holds here too: a request does not show a photo that the profile hides.
    const photos = await applyProfilePrivacy(
      Object.fromEntries(addresses.map((a) => [a, { avatarUrl: userMap.get(a)?.avatarUrl ?? null }])), caller,
      new Map(addresses.map((a) => [a, audiencesFrom(userMap.get(a)?.extendedSettings)])),
    );

    const enriched = requests.map((r) => {
      const addr = other(r);
      const u = userMap.get(addr);
      return {
        id: r.id,
        fromAddress: r.fromAddress,
        toAddress: r.toAddress,
        status: r.status,
        createdAt: r.createdAt,
        user: {
          address: addr,
          nickname: names.get(addr) ?? shortWallet(addr),
          avatarUrl: photos[addr]?.avatarUrl || null,
          isVerified: u?.isZkVerified || false,
          tier: u?.tier || 'EXPLORER',
        },
      };
    });

    return NextResponse.json({ requests: enriched, total });
  } catch (err: any) {
    return storeUnavailable('chat/contacts/request GET', err);
  }
}
