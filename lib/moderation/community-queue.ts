/**
 * lib/moderation/community-queue.ts — the reports a community's own moderation reads and resolves
 * (designs 123 and 141, wave 107, 27 Dec 2026). No I/O: app/api/chat/communities/[id]/reports, the
 * report route and components/communities/CommunityReports.tsx use these, and
 * test/unit/communities/moderation-boards-123-141.test.ts pins them.
 *
 * Fichas docs/plan/fichas/123-moderacion-de-la-comunidad.md and 141-denuncias-resueltas.md, approved by the
 * operator's delegation (docs/plan/DECISIONES_2026-12-27.md):
 * - the owner, admins and moderators see the reports about a member (member:<community>:<address>) and about a
 *   post (post:<community>:<post id>) of their community, never one about an account, a story or a whole
 *   community (those are the operator's);
 * - never who reported: the answer carries how many different people, and below 2 not even that;
 * - a target with any child-safety report stays with the operator alone, whatever else it was reported for;
 * - only reports filed by a member after this change (`communityVisible`), when the sheet already said so;
 * - what the community does is recorded next to the report (`communityResolvedAt`, `communityResolution`), and
 *   the operator's copy stays open for the operator;
 * - the answer never says which person of the moderation resolved it («La administración», ficha 141 decision 2).
 */
import { REPORT_REASON_VALUES } from './policy';

export const COMMUNITY_REPORT_KINDS = ['member', 'message'] as const;
export const COMMUNITY_REPORT_ACTIONS = ['keep', 'delete', 'remove'] as const;
export type CommunityReportAction = (typeof COMMUNITY_REPORT_ACTIONS)[number];
export const COMMUNITY_RESOLUTIONS = ['kept', 'deleted', 'removed'] as const;
export type CommunityResolution = (typeof COMMUNITY_RESOLUTIONS)[number];
export const RESOLUTION_FOR: Record<CommunityReportAction, CommunityResolution> = { keep: 'kept', delete: 'deleted', remove: 'removed' };

/** What a resolved report says, from a closed table (design 141; «Silenced 24 h» does not exist). */
export const RESOLUTION_LABEL: Record<CommunityResolution, string> = {
  kept: 'Kept: it did not break the rules',
  deleted: 'Post deleted',
  removed: 'Removed from the community',
};

/** «Reported for …», one phrase per reason the app offers (lib/moderation/policy.ts REPORT_REASON_VALUES). */
export const REASON_PHRASE: Record<string, string> = {
  spam: 'Reported for spam',
  harassment: 'Reported for harassment or threats',
  sexual: 'Reported for unwanted sexual content',
  investment_scam: 'Reported for a scam or fake investment',
  impersonation: 'Reported for pretending to be someone else',
  other: 'Reported for something else',
};
export const reasonPhrase = (reason: string | null | undefined): string => REASON_PHRASE[reason ?? ''] ?? 'Reported';

/** Below this many different people the count is not shown: in a small community «1 person» can point at someone. */
export const MIN_PEOPLE_SHOWN = 2;
export const COMMUNITY_REPORT_PAGE = 50;

const ID = /^[A-Za-z0-9_-]{1,64}$/;
const POST_ID = /^[A-Za-z0-9_-]{1,100}$/;
const ADDR = /^0x[0-9a-f]{40,64}$/;

/** The key a post of a community is reported under. Null when either id is not one the server keeps. */
export function postReportKey(communityId: string, postId: string): string | null {
  return ID.test(communityId) && POST_ID.test(postId) ? `post:${communityId}:${postId}` : null;
}

/** post:<community>:<id> or member:<community>:<address>, or null. */
export function parseCommunityReportKey(key: unknown): { kind: 'post'; communityId: string; postId: string } | { kind: 'member'; communityId: string; address: string } | null {
  if (typeof key !== 'string' || key.length > 200) return null;
  const post = /^post:([A-Za-z0-9_-]{1,64}):([A-Za-z0-9_-]{1,100})$/.exec(key);
  if (post) return { kind: 'post', communityId: post[1], postId: post[2] };
  const member = /^member:([A-Za-z0-9_-]{1,64}):(0x[0-9a-fA-F]{40,64})$/.exec(key);
  if (member) return { kind: 'member', communityId: member[1], address: member[2].toLowerCase() };
  return null;
}

/** Which rows of ModerationReport a community's moderation may read. Always this community, always filed for it. */
export function communityQueueWhere(communityId: string, status: 'open' | 'resolved') {
  return {
    communityId,
    communityVisible: true,
    kind: { in: [...COMMUNITY_REPORT_KINDS] },
    ...(status === 'open' ? { communityResolvedAt: null, status: { not: 'RESOLVED' } } : { communityResolvedAt: { not: null } }),
  };
}

export type QueueRow = {
  messageHash: string;
  reporterAddress: string;
  kind?: string | null;
  reason?: string | null;
  reportedAddress?: string | null;
  evidence?: string | null;
  timestamp: Date | string;
  communityResolvedAt?: Date | string | null;
  communityResolution?: string | null;
};

export type QueueItem = {
  key: string;
  kind: 'member' | 'post';
  postId: string | null;
  reportedAddress: string | null;
  /** The reason most people gave. */
  reason: string | null;
  /** Different people, or null below MIN_PEOPLE_SHOWN. */
  people: number | null;
  last: string;
  /** Encrypted community, a post: the text the reporter chose to attach (the server cannot check it). */
  attached: string | null;
  resolution: CommunityResolution | null;
  resolvedAt: string | null;
};

/**
 * One item per reported member or post, newest first. Rows of another community, of another kind, or of a key
 * in `childSafetyKeys` never come out; neither does who reported. `attached` only for a post of an encrypted
 * community, and never the details someone wrote about a member (those are for the operator).
 */
export function groupForCommunity(rows: readonly QueueRow[], opts: { communityId: string; encrypted: boolean; childSafetyKeys?: ReadonlySet<string> }): QueueItem[] {
  const by = new Map<string, QueueItem & { _who: Set<string>; _reasons: Map<string, number> }>();
  for (const r of rows) {
    const parsed = parseCommunityReportKey(r.messageHash);
    if (!parsed || parsed.communityId !== opts.communityId) continue;
    if ((parsed.kind === 'post' ? 'message' : 'member') !== (r.kind || 'message')) continue;
    if (opts.childSafetyKeys?.has(r.messageHash) || r.reason === 'child_safety') continue;
    const t = new Date(r.timestamp).toISOString();
    let g = by.get(r.messageHash);
    if (!g) {
      g = {
        key: r.messageHash, kind: parsed.kind, postId: parsed.kind === 'post' ? parsed.postId : null,
        reportedAddress: parsed.kind === 'member' ? parsed.address : null,
        reason: null, people: null, last: t, attached: null, resolution: null, resolvedAt: null,
        _who: new Set(), _reasons: new Map(),
      };
      by.set(r.messageHash, g);
    }
    g._who.add(r.reporterAddress.toLowerCase());
    const reason = (REPORT_REASON_VALUES as readonly string[]).includes(r.reason ?? '') ? r.reason! : 'other';
    g._reasons.set(reason, (g._reasons.get(reason) ?? 0) + 1);
    const reported = (r.reportedAddress || '').toLowerCase();
    if (!g.reportedAddress && ADDR.test(reported)) g.reportedAddress = reported;
    if (opts.encrypted && parsed.kind === 'post' && !g.attached && r.evidence) g.attached = r.evidence;
    if (t > g.last) g.last = t;
    if (r.communityResolvedAt) {
      const at = new Date(r.communityResolvedAt).toISOString();
      if (!g.resolvedAt || at > g.resolvedAt) {
        g.resolvedAt = at;
        g.resolution = (COMMUNITY_RESOLUTIONS as readonly string[]).includes(r.communityResolution ?? '') ? r.communityResolution as CommunityResolution : 'kept';
      }
    }
  }
  return [...by.values()]
    .map(({ _who, _reasons, ...g }) => ({
      ...g,
      people: _who.size >= MIN_PEOPLE_SHOWN ? _who.size : null,
      reason: [..._reasons.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0]?.[0] ?? null,
    }))
    .sort((a, b) => {
      const x = a.resolvedAt ?? a.last, y = b.resolvedAt ?? b.last;
      return x < y ? 1 : x > y ? -1 : a.key < b.key ? -1 : 1;
    });
}

/**
 * What the moderation may do about an item: keep it always; delete only a post of an open community (our
 * server cannot delete in an encrypted one); remove only someone who is still a member and of a lower role
 * (lib/communities/roles.ts canActOn, decided by the server).
 */
export function queueActions(item: Pick<QueueItem, 'kind' | 'resolution'>, opts: { open: boolean; canRemove: boolean; locked: boolean }): CommunityReportAction[] {
  if (item.resolution || opts.locked) return [];
  const out: CommunityReportAction[] = ['keep'];
  if (item.kind === 'post' && opts.open) out.push('delete');
  if (opts.canRemove) out.push('remove');
  return out;
}
