import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireWallet } from '@/lib/security/requireWallet';
import { checkRateLimit, getClientIP } from '@/lib/security/rateLimiter';
import { retryAfter } from '@/lib/security/retryAfter';
import { readJson } from '@/lib/security/readJson';
import { isCommunityId } from '@/lib/moderation/policy';
import { refuseIfCommunityLocked } from '@/lib/moderation/gates';
import { findSuspensionForWallet } from '@/lib/moderation/store';
import { legacyPostsClosed, LEGACY_READ_ONLY_CODE } from '@/lib/communities/legacy';
import { zkVerifiedWallets } from '@/lib/communities/identity';
import { roleOf } from '@/lib/communities/roles';
import { OWNER_TRANSFER_ACTION, TRANSFER_REFUSAL, transferRefusal } from '@/lib/communities/ownership';

/**
 * Hand the ownership of a community to one of its admins (design 139, wave 108, 27 Dec 2026). Ficha
 * docs/plan/fichas/139-transferir-la-propiedad.md, approved by the operator's delegation in its narrowest form
 * (docs/plan/DECISIONES_2026-12-27.md). Rules in lib/communities/ownership.ts.
 *
 *   POST { to: <address> } → { ok, ownerAddress }
 *
 * In this order: a session (requireWallet, never an address header) and a rate limit per person and IP; the caller owns
 * THIS community; the community is not frozen or removed by Ledger Chat, nor a read-only legacy one; `to` is another person,
 * an admin of this community, verified when the community is public, and not suspended. Then, in one transaction: the
 * owner changes only if it is still the caller (compare-and-set, so two transfers at once leave one owner), the caller's
 * member row becomes ADMIN, and the change is written to the moderation log the operator reads. If any step fails,
 * nothing changes: the community always has exactly one owner.
 *
 * Repeating a transfer that already happened answers 409 ALREADY_OWNER and changes nothing.
 */
export const dynamic = 'force-dynamic';
const db = prisma as any;
const NO_STORE = { 'Cache-Control': 'no-store' };
const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const err = (status: number, error: string, extra: object = {}) => NextResponse.json({ error, ...extra }, { status, headers: NO_STORE });

async function memberRole(communityId: string, ownerAddress: string, address: string) {
  const m = await db.communityMember.findUnique({
    where: { communityId_walletAddress: { communityId, walletAddress: address } },
    select: { walletAddress: true, role: true },
  });
  return roleOf(address, { ownerAddress, members: m ? [m] : [] });
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const auth = await requireWallet(req);
    if (auth.errorResponse) return auth.errorResponse;
    const caller = auth.walletAddress.toLowerCase();
    // Rare by nature: five tries in ten minutes is plenty for one person.
    const rl = await checkRateLimit(`${caller}|${getClientIP(req)}`, { max: 5, windowSec: 600, prefix: 'rl:community-owner' });
    if (!rl.allowed) return NextResponse.json({ error: 'Too many requests. Wait a moment.' }, { status: 429, headers: { ...NO_STORE, ...retryAfter(rl) } });
    if (!isCommunityId(id)) return err(400, 'Invalid community');

    const read = await readJson<{ to?: unknown }>(req);
    if (read.refused) return read.refused;
    const raw = read.body?.to;
    if (typeof raw !== 'string' || !ADDRESS.test(raw)) return err(400, 'Invalid address');
    const to = raw.toLowerCase();

    const community: { id: string; ownerAddress: string; isPrivate?: boolean | null; communityMls?: boolean | null; openPosts?: boolean | null; successorId?: string | null } | null =
      await db.community.findUnique({
        where: { id },
        select: { id: true, ownerAddress: true, isPrivate: true, communityMls: true, openPosts: true, successorId: true },
      });
    if (!community) return err(404, 'Community not found');
    const owner = String(community.ownerAddress || '').toLowerCase();

    const callerRole = await memberRole(id, community.ownerAddress, caller);
    if (callerRole !== 'OWNER') {
      // The same transfer again, by the person who made it (now an admin): nothing to do, and nothing new is said.
      if (callerRole && owner === to) return err(409, 'They already own this community.', { code: 'ALREADY_OWNER', ownerAddress: owner });
      return err(TRANSFER_REFUSAL.NOT_OWNER.status, TRANSFER_REFUSAL.NOT_OWNER.error, { code: 'NOT_OWNER' });
    }

    const locked = await refuseIfCommunityLocked(id);
    if (locked) return locked;
    if (legacyPostsClosed(community)) return err(409, 'This community is read-only. Its ownership cannot be transferred.', { code: LEGACY_READ_ONLY_CODE });

    const toRole = to === caller ? 'OWNER' : await memberRole(id, community.ownerAddress, to);
    const toVerified = community.isPrivate === true ? true : (await zkVerifiedWallets([to])).has(to);
    const refusal = transferRefusal({ callerRole, caller, to, toRole, isPrivate: community.isPrivate === true, toVerified });
    if (refusal) return err(TRANSFER_REFUSAL[refusal].status, TRANSFER_REFUSAL[refusal].error, { code: refusal });

    // A suspended person is not handed a community. Fails closed: if the check cannot run, nothing changes.
    const suspended = await findSuspensionForWallet(to).catch(() => 'unavailable' as const);
    if (suspended === 'unavailable') return err(503, 'Ledger Chat could not check this person right now. Try again in a minute.', { code: 'CHECK_UNAVAILABLE' });
    if (suspended) return err(403, 'This person cannot be made the owner.', { code: 'SUSPENDED' });

    const done: boolean = await db.$transaction(async (tx: any) => {
      // Compare-and-set on the owner as it was read: if another transfer won in between, this one changes nothing.
      const cas = await tx.community.updateMany({ where: { id, ownerAddress: community.ownerAddress }, data: { ownerAddress: to } });
      if (cas.count !== 1) return false;
      await tx.communityMember.upsert({
        where: { communityId_walletAddress: { communityId: id, walletAddress: caller } },
        create: { communityId: id, walletAddress: caller, role: 'ADMIN' },
        update: { role: 'ADMIN' },
      });
      // In the same transaction, so a transfer is never left out of the log the operator reads.
      await tx.moderationAction.create({
        data: { operator: caller, action: OWNER_TRANSFER_ACTION, targetType: 'community', targetId: id, reason: 'Ownership transferred by its owner', meta: { from: caller, to } },
      });
      return true;
    });
    if (!done) return err(409, 'Someone changed the owner first. Nothing was changed.', { code: 'OWNER_CHANGED' });

    return NextResponse.json({ ok: true, ownerAddress: to }, { headers: NO_STORE });
  } catch (e) {
    console.error('[communities owner POST]', e);
    return err(500, 'Internal server error');
  }
}
