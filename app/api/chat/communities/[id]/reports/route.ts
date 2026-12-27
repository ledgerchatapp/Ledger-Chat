import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireWallet } from '@/lib/security/requireWallet';
import { checkRateLimit, getClientIP } from '@/lib/security/rateLimiter';
import { retryAfter } from '@/lib/security/retryAfter';
import { readJson } from '@/lib/security/readJson';
import { communityLockedBody, isCommunityId, normalizeCommunityStatus, settingsLocked } from '@/lib/moderation/policy';
import { logAction } from '@/lib/moderation/store';
import {
  COMMUNITY_REPORT_ACTIONS, COMMUNITY_REPORT_PAGE, RESOLUTION_FOR, communityQueueWhere, groupForCommunity, parseCommunityReportKey,
  type CommunityReportAction,
} from '@/lib/moderation/community-queue';
import { canActOn, roleOf, type CommunityRole } from '@/lib/communities/roles';
import { isOpenCommunity } from '@/lib/communities/open';
import { isMlsCommunity } from '@/lib/communities/mls-membership';
import { deleteOpenPost } from '@/lib/communities/open-posts';
import { memberNames } from '@/lib/communities/member-names';

/**
 * Reports of one community for its own moderation (designs 123 and 141, wave 107, 27 Dec 2026).
 * Fichas docs/plan/fichas/123-moderacion-de-la-comunidad.md and 141-denuncias-resueltas.md, approved by the
 * operator's delegation (docs/plan/DECISIONES_2026-12-27.md). Rules in lib/moderation/community-queue.ts.
 *
 *   GET  ?status=open|resolved&page=N → { items, more, open, encrypted, locked }
 *        The owner, admins and moderators of THIS community only. Never who reported, never the details someone
 *        wrote about a member; the text a reporter attached only for a post of an encrypted community.
 *   POST { key, action: "keep" | "delete" | "remove" } → resolves every open report of that member or post here.
 *        delete: a post of an open community (lib/communities/open-posts.ts deleteOpenPost). remove: someone of a
 *        lower role who is still a member (the same rule as DELETE …/members). Twice is the same answer.
 *        The operator's copy of each report stays open for the operator, with what the community did.
 *
 * The caller comes from the session (requireWallet), never from an address header.
 */
export const dynamic = 'force-dynamic';
const db = prisma as any;
const NO_STORE = { 'Cache-Control': 'no-store' };
const err = (status: number, error: string, extra: object = {}) => NextResponse.json({ error, ...extra }, { status, headers: NO_STORE });
const STAFF: readonly CommunityRole[] = ['OWNER', 'ADMIN', 'MODERATOR'];

type Community = { id: string; ownerAddress: string; moderationStatus?: unknown; moderationReason?: string | null; communityMls?: boolean | null; openPosts?: boolean | null };

/** Session, rate limit, the community and the caller's role in it: the owner, an admin or a moderator, or a refusal. */
async function gate(req: NextRequest, communityId: string, prefix: string): Promise<{ response: NextResponse } | { caller: string; community: Community; role: CommunityRole }> {
  const auth = await requireWallet(req);
  if (auth.errorResponse) return { response: auth.errorResponse };
  const caller = auth.walletAddress.toLowerCase();
  const rl = await checkRateLimit(`${caller}|${getClientIP(req)}`, { max: 30, windowSec: 60, prefix });
  if (!rl.allowed) return { response: NextResponse.json({ error: 'Too many requests. Wait a moment.' }, { status: 429, headers: { ...NO_STORE, ...retryAfter(rl) } }) };
  if (!isCommunityId(communityId)) return { response: err(400, 'Invalid community') };
  const community: Community | null = await db.community.findUnique({
    where: { id: communityId },
    select: { id: true, ownerAddress: true, moderationStatus: true, moderationReason: true, communityMls: true, openPosts: true },
  });
  if (!community) return { response: err(404, 'Community not found') };
  const role = await roleIn(community, caller);
  if (!role || !STAFF.includes(role)) return { response: err(403, 'Only the owner, admins and moderators see the reports of this community.') };
  return { caller, community, role };
}

async function roleIn(community: Community, address: string): Promise<CommunityRole | null> {
  const m = await db.communityMember.findUnique({ where: { communityId_walletAddress: { communityId: community.id, walletAddress: address } }, select: { walletAddress: true, role: true } });
  return roleOf(address, { ownerAddress: community.ownerAddress, members: m ? [m] : [] });
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const g = await gate(req, id, 'rl:community-reports');
    if ('response' in g) return g.response;
    const q = req.nextUrl.searchParams;
    const status = q.get('status') === 'resolved' ? 'resolved' : 'open';
    const page = Math.max(0, Math.min(100, Number.parseInt(q.get('page') ?? '0', 10) || 0));
    const encrypted = isMlsCommunity(g.community);
    const open = isOpenCommunity(g.community);

    const rows = await db.moderationReport.findMany({
      where: communityQueueWhere(id, status),
      orderBy: { timestamp: 'desc' },
      take: 2000,
      select: { messageHash: true, reporterAddress: true, kind: true, reason: true, reportedAddress: true, evidence: true, timestamp: true, communityResolvedAt: true, communityResolution: true },
    });
    // A target anyone reported for child safety stays with the operator alone, whatever else it was reported for.
    const keys = [...new Set<string>(rows.map((r: { messageHash: string }) => r.messageHash))];
    const child: { messageHash: string }[] = keys.length
      ? await db.moderationReport.findMany({ where: { messageHash: { in: keys }, reason: 'child_safety' }, select: { messageHash: true }, distinct: ['messageHash'] })
      : [];
    const all = groupForCommunity(rows, { communityId: id, encrypted, childSafetyKeys: new Set(child.map((c) => c.messageHash)) });
    const items = all.slice(page * COMMUNITY_REPORT_PAGE, (page + 1) * COMMUNITY_REPORT_PAGE);

    // Open community: the post as our server keeps it, and its author from our own record, not from the reporter.
    const postIds = open ? items.filter((i) => i.postId).map((i) => i.postId as string) : [];
    const posts: { id: string; authorAddress: string; content: string }[] = postIds.length
      ? await db.communityPost.findMany({ where: { communityId: id, id: { in: postIds } }, select: { id: true, authorAddress: true, content: true } })
      : [];
    const postBy = new Map(posts.map((p) => [p.id, p]));
    for (const i of items) {
      const p = i.postId ? postBy.get(i.postId) : undefined;
      if (p) i.reportedAddress = p.authorAddress.toLowerCase();
    }
    const people = [...new Set(items.map((i) => i.reportedAddress).filter((a): a is string => !!a))];
    const memberRows: { walletAddress: string; role: string }[] = people.length
      ? await db.communityMember.findMany({ where: { communityId: id, walletAddress: { in: people } }, select: { walletAddress: true, role: true } })
      : [];
    const names = await memberNames(people).catch(() => new Map<string, string>());
    const shape = { ownerAddress: g.community.ownerAddress, members: memberRows };

    return NextResponse.json({
      open, encrypted, locked: settingsLocked(g.community.moderationStatus),
      more: all.length > (page + 1) * COMMUNITY_REPORT_PAGE,
      items: items.map((i) => {
        const p = i.postId ? postBy.get(i.postId) : undefined;
        const target = i.reportedAddress ? roleOf(i.reportedAddress, shape) : null;
        return {
          ...i,
          name: i.reportedAddress ? names.get(i.reportedAddress) ?? null : null,
          // Open: what our server keeps (gone when its author or the moderation deleted it). Encrypted: only what a reporter attached.
          post: open && i.postId ? (p ? { content: p.content } : null) : undefined,
          stillMember: !!target,
          // A post of an encrypted community: who wrote it is what the reporter's app says, which nobody here can check.
          canRemove: !(i.kind === 'post' && !open) && canActOn(g.role, target, 'removeMember'),
        };
      }),
    }, { headers: NO_STORE });
  } catch (e) {
    console.error('[community reports GET]', e);
    return err(503, 'The reports could not be loaded. Try again.');
  }
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const g = await gate(req, id, 'rl:community-reports-act');
    if ('response' in g) return g.response;
    const { body, refused } = await readJson<any>(req, { allowEmpty: true });
    if (refused) return refused;
    const action = (COMMUNITY_REPORT_ACTIONS as readonly string[]).includes(body?.action) ? (body.action as CommunityReportAction) : null;
    const key = parseCommunityReportKey(body?.key);
    if (!action || !key) return err(400, 'key and action are required');
    // Only this community's reports, whatever key is sent.
    if (key.communityId !== id) return err(404, 'Report not found');
    if (settingsLocked(g.community.moderationStatus)) {
      return NextResponse.json(communityLockedBody(normalizeCommunityStatus(g.community.moderationStatus), g.community.moderationReason), { status: 423, headers: NO_STORE });
    }

    const rows: { reason: string | null; reportedAddress: string | null; communityResolvedAt: Date | null; communityResolution: string | null }[] = await db.moderationReport.findMany({
      where: { messageHash: body.key, communityId: id, communityVisible: true, kind: key.kind === 'post' ? 'message' : 'member' },
      select: { reason: true, reportedAddress: true, communityResolvedAt: true, communityResolution: true },
    });
    if (rows.length === 0) return err(404, 'Report not found');
    const childSafety = await db.moderationReport.findFirst({ where: { messageHash: body.key, reason: 'child_safety' }, select: { id: true } });
    if (childSafety) return err(403, 'Ledger Chat reviews this report.');
    const pending = rows.filter((r) => !r.communityResolvedAt);
    // Resolved already (a retry after a lost answer, or another moderator): the same answer, nothing done again.
    if (pending.length === 0) return NextResponse.json({ ok: true, already: true, resolution: rows[0].communityResolution ?? 'kept' }, { headers: NO_STORE });

    const resolution = RESOLUTION_FOR[action];
    let removed: string | null = null;
    if (action === 'delete') {
      if (key.kind !== 'post' || !isOpenCommunity(g.community)) return err(400, 'Only a post of an open community can be deleted here. In an encrypted community our server cannot read or delete posts.');
      const r = await deleteOpenPost(g.community, g.caller, key.postId);
      // Already gone (its author deleted it): the report is closed as deleted all the same.
      if (!r.ok && r.status !== 404) return r;
    }
    if (action === 'remove') {
      let target = key.kind === 'member' ? key.address : null;
      if (key.kind === 'post') {
        // Only where our server knows who wrote it. In an encrypted community the author comes from the reporter's app.
        if (!isOpenCommunity(g.community)) return err(400, 'In an encrypted community, read the post in its channel and remove its author from Members.');
        const p: { authorAddress: string } | null = await db.communityPost.findFirst({ where: { id: key.postId, communityId: id }, select: { authorAddress: true } });
        target = (p?.authorAddress ?? '').toLowerCase() || null;
      }
      if (!target || !/^0x[0-9a-f]{40}$/.test(target)) return err(400, 'It is not known who wrote this post.');
      const targetRole = await roleIn(g.community, target);
      if (!targetRole) return err(409, 'They are no longer a member of this community. Choose Keep to close the report.');
      if (!canActOn(g.role, targetRole, 'removeMember')) return err(403, 'You can only remove someone below you.');
      await db.communityMember.deleteMany({ where: { communityId: id, walletAddress: target } });
      removed = target;
    }

    const done = await db.moderationReport.updateMany({
      where: { messageHash: body.key, communityId: id, communityVisible: true, communityResolvedAt: null },
      data: { communityResolvedAt: new Date(), communityResolution: resolution },
    });
    // The operator's log keeps who of the moderation did it; the community never sees it.
    await logAction(g.caller, `community_report_${resolution}`, 'community_report', body.key, `By the moderation of community ${id}`, { communityId: id, role: g.role, count: done.count })
      .catch(() => undefined);
    return NextResponse.json({ ok: true, resolution, resolved: done.count, removed }, { headers: NO_STORE });
  } catch (e) {
    console.error('[community reports POST]', e);
    return err(503, 'Nothing was changed. Try again.');
  }
}
