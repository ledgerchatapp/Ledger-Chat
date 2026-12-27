/**
 * Designs 123 «Moderación» and 141 «denuncias resueltas» (wave 107, 27 Dec 2026). Fichas
 * docs/plan/fichas/123-moderacion-de-la-comunidad.md and 141-denuncias-resueltas.md, approved by the operator's
 * delegation (docs/plan/DECISIONES_2026-12-27.md): the owner, admins and moderators of a community read and resolve
 * the reports about its members and posts; never who reported; child safety stays with the operator; the operator's
 * copy stays open; delete only in an open community; remove only someone below you.
 */
import fs from 'node:fs';
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const A = (c: string) => `0x${c.repeat(40)}`;
const OWNER = A('a'), ADMIN = A('b'), MOD = A('c'), MEMBER = A('d'), MEMBER2 = A('e'), STRANGER = A('f'), AUTHOR = A('1');

type Row = {
  id: string; messageHash: string; reporterAddress: string; kind: string; reason: string | null; reportedAddress: string | null;
  communityId: string | null; evidence: string | null; status: string; timestamp: Date; communityVisible: boolean;
  communityResolvedAt: Date | null; communityResolution: string | null;
};
const h = vi.hoisted(() => ({
  caller: '',
  rl: true,
  reports: [] as Row[],
  members: {} as Record<string, Record<string, string>>,
  posts: [] as { id: string; communityId: string; authorAddress: string; content: string }[],
  deletedPosts: [] as string[],
  removed: [] as string[],
  updates: 0,
  logged: [] as string[],
  created: [] as Record<string, unknown>[],
}));

const COMMUNITIES: Record<string, { id: string; ownerAddress: string; openPosts?: boolean; communityMls?: boolean; moderationStatus?: string; moderationReason?: string | null }> = {
  c1: { id: 'c1', ownerAddress: OWNER, openPosts: true, communityMls: false, moderationStatus: 'ACTIVE' },
  c2: { id: 'c2', ownerAddress: OWNER, openPosts: false, communityMls: true, moderationStatus: 'ACTIVE' },
  c3: { id: 'c3', ownerAddress: OWNER, openPosts: true, communityMls: false, moderationStatus: 'FROZEN', moderationReason: 'Under review' },
};

/** The subset of Prisma's where the routes use: equality, null, { in }, { not }. */
function matches(row: Record<string, unknown>, where: Record<string, unknown> = {}): boolean {
  return Object.entries(where).every(([k, cond]) => {
    const v = row[k];
    if (cond && typeof cond === 'object' && !(cond instanceof Date)) {
      const c = cond as { in?: unknown[]; not?: unknown };
      if ('in' in c) return (c.in ?? []).includes(v);
      if ('not' in c) return c.not === null ? v !== null && v !== undefined : v !== c.not;
      return false;
    }
    return cond === null ? v === null || v === undefined : v === cond;
  });
}

vi.mock('@/lib/security/requireWallet', async () => {
  const { NextResponse } = await import('next/server');
  return { requireWallet: async () => (h.caller ? { walletAddress: h.caller } : { errorResponse: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }) };
});
vi.mock('@/lib/security/verifiedCaller', () => ({ getVerifiedCaller: async () => h.caller || null }));
vi.mock('@/lib/security/rateLimiter', async (orig) => ({ ...(await orig<object>()), checkRateLimit: async () => ({ allowed: h.rl, remaining: 0, resetAt: 0 }) }));
vi.mock('@/lib/moderation/store', () => ({ logAction: async (_who: string, action: string) => { h.logged.push(action); } }));
vi.mock('@/lib/moderation/raidStore', () => ({ autoHideOnReports: async () => {} }));
vi.mock('@/lib/support/store', () => ({ createTicket: async () => ({ ref: 'T-1' }), notifyOperator: async () => {} }));
vi.mock('@/lib/communities/member-names', () => ({ memberNames: async () => new Map([[AUTHOR, 'Promo Global']]) }));
vi.mock('@/lib/communities/open-posts', async () => {
  const { NextResponse } = await import('next/server');
  return {
    deleteOpenPost: async (_c: unknown, _who: string, id: string) => {
      const i = h.posts.findIndex((p) => p.id === id);
      if (i < 0) return NextResponse.json({ error: 'Post not found' }, { status: 404 });
      h.posts.splice(i, 1);
      h.deletedPosts.push(id);
      return NextResponse.json({ ok: true });
    },
  };
});
vi.mock('@/lib/prisma', () => {
  const member = (communityId: string, w: string) => (h.members[communityId]?.[w] ? { walletAddress: w, role: h.members[communityId][w] } : null);
  const db = {
    community: { findUnique: async ({ where }: { where: { id: string } }) => COMMUNITIES[where.id] ?? null },
    communityMember: {
      findUnique: async ({ where }: { where: { communityId_walletAddress: { communityId: string; walletAddress: string } } }) => member(where.communityId_walletAddress.communityId, where.communityId_walletAddress.walletAddress),
      findMany: async ({ where }: { where: { communityId: string; walletAddress: { in: string[] } } }) => where.walletAddress.in.map((w) => member(where.communityId, w)).filter(Boolean),
      deleteMany: async ({ where }: { where: { communityId: string; walletAddress: string } }) => { delete h.members[where.communityId]?.[where.walletAddress]; h.removed.push(where.walletAddress); return { count: 1 }; },
    },
    communityPost: {
      findMany: async ({ where }: { where: { communityId: string; id: { in: string[] } } }) => h.posts.filter((p) => p.communityId === where.communityId && where.id.in.includes(p.id)),
      findFirst: async ({ where }: { where: { id: string; communityId: string } }) => h.posts.find((p) => p.id === where.id && p.communityId === where.communityId) ?? null,
    },
    story: { findUnique: async () => null },
    moderationReport: {
      findMany: async ({ where, distinct }: { where: Record<string, unknown>; distinct?: string[] }) => {
        const rows = h.reports.filter((r) => matches(r, where));
        if (!distinct) return rows;
        const seen = new Set<string>();
        return rows.filter((r) => { const k = distinct.map((d) => String((r as Record<string, unknown>)[d])).join('|'); if (seen.has(k)) return false; seen.add(k); return true; });
      },
      findFirst: async ({ where }: { where: Record<string, unknown> }) => h.reports.find((r) => matches(r, where)) ?? null,
      create: async ({ data }: { data: Record<string, unknown> }) => { h.created.push(data); h.reports.push({ id: `r${h.reports.length}`, communityVisible: false, communityResolvedAt: null, communityResolution: null, kind: 'message', reason: null, reportedAddress: null, communityId: null, evidence: null, ...data } as Row); return data; },
      updateMany: async ({ where, data }: { where: Record<string, unknown>; data: Partial<Row> }) => {
        h.updates++;
        let count = 0;
        for (const r of h.reports) if (matches(r, where)) { Object.assign(r, data); count++; }
        return { count };
      },
    },
  };
  return { prisma: db, prismaRead: db };
});

import { GET, POST } from '@/app/api/chat/communities/[id]/reports/route';
import { POST as REPORT } from '@/app/api/moderation/report/route';
import {
  MIN_PEOPLE_SHOWN, RESOLUTION_LABEL, communityQueueWhere, groupForCommunity, parseCommunityReportKey, postReportKey, queueActions, reasonPhrase,
} from '@/lib/moderation/community-queue';
import { groupReports } from '@/lib/moderation/policy';
import { withReportsRow, manageRows, manageGroups } from '@/components/communities/CommunityManage';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const code = (p: string) => read(p).replace(/\/\*[\s\S]*?\*\/|\{\/\*[\s\S]*?\*\/\}|\/\/.*$/gm, '');
const dicts = ['es', 'de', 'ru', 'zh'].map((l) => [l, Object.assign(JSON.parse(read(`lib/i18n/messages/${l}.json`)) as Record<string, string>,
  ...fs.readdirSync(`lib/i18n/messages/${l}.d`).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(read(`lib/i18n/messages/${l}.d/${f}`)) as Record<string, string>))] as const);

let n = 0;
const report = (over: Partial<Row>): Row => ({
  id: `r${n++}`, messageHash: `post:c1:p1`, reporterAddress: MEMBER, kind: 'message', reason: 'spam', reportedAddress: AUTHOR, communityId: 'c1',
  evidence: null, status: 'PENDING', timestamp: new Date(Date.parse('2026-12-27T10:00:00Z') + n * 1000), communityVisible: true, communityResolvedAt: null, communityResolution: null, ...over,
});
const get = (caller: string, id: string, status = 'open', headers: Record<string, string> = {}) => {
  h.caller = caller;
  return GET(new NextRequest(`http://localhost/api/chat/communities/${id}/reports?status=${status}`, { headers }), { params: Promise.resolve({ id }) });
};
const post = (caller: string, id: string, body: object, headers: Record<string, string> = {}) => {
  h.caller = caller;
  return POST(new NextRequest(`http://localhost/api/chat/communities/${id}/reports`, { method: 'POST', body: JSON.stringify(body), headers }), { params: Promise.resolve({ id }) });
};
const fileReport = (caller: string, body: object) => {
  h.caller = caller;
  return REPORT(new NextRequest('http://localhost/api/moderation/report', { method: 'POST', body: JSON.stringify(body) }));
};

beforeEach(() => {
  h.rl = true;
  h.updates = 0;
  h.logged = [];
  h.created = [];
  h.deletedPosts = [];
  h.removed = [];
  h.members = {
    c1: { [OWNER]: 'ADMIN', [ADMIN]: 'ADMIN', [MOD]: 'MODERATOR', [MEMBER]: 'MEMBER', [MEMBER2]: 'MEMBER', [AUTHOR]: 'MEMBER' },
    c2: { [OWNER]: 'ADMIN', [MOD]: 'MODERATOR', [MEMBER]: 'MEMBER', [AUTHOR]: 'MEMBER' },
    c3: { [OWNER]: 'ADMIN', [MEMBER]: 'MEMBER', [AUTHOR]: 'MEMBER' },
  };
  h.posts = [{ id: 'p1', communityId: 'c1', authorAddress: AUTHOR, content: 'Gana un 30 % diario con nuestro bot.' }];
  h.reports = [
    report({ reporterAddress: MEMBER }),
    report({ reporterAddress: MEMBER2 }),
    report({ reporterAddress: MEMBER2 }), // the same person twice counts once
    report({ messageHash: `member:c1:${AUTHOR}`, kind: 'member', reason: 'harassment', evidence: 'He wrote to me in private, I am Lucía' }),
    // Never for the community: another community, an account, a whole community, an older report, a child-safety target.
    report({ messageHash: 'post:c9:p1', communityId: 'c9' }),
    report({ messageHash: `account:${AUTHOR}`, kind: 'account' }),
    report({ messageHash: 'community:c1', kind: 'community' }),
    report({ messageHash: 'post:c1:old', communityVisible: false }),
    report({ messageHash: 'post:c1:p2', reason: 'spam' }),
    report({ messageHash: 'post:c1:p2', reason: 'child_safety', communityVisible: false }),
  ];
});

describe('the rules, with no I/O', () => {
  it('reads only post:<community>:<id> and member:<community>:<address> keys', () => {
    expect(postReportKey('c1', 'p1')).toBe('post:c1:p1');
    expect(postReportKey('c 1', 'p1')).toBeNull();
    expect(postReportKey('c1', 'p/../x')).toBeNull();
    expect(parseCommunityReportKey('post:c1:p1')).toEqual({ kind: 'post', communityId: 'c1', postId: 'p1' });
    expect(parseCommunityReportKey(`member:c1:${AUTHOR.toUpperCase().replace('0X', '0x')}`)).toEqual({ kind: 'member', communityId: 'c1', address: AUTHOR });
    for (const bad of [`account:${AUTHOR}`, 'community:c1', 'story:s1', 'post:c1', 42, null, `post:c1:${'x'.repeat(101)}`]) expect(parseCommunityReportKey(bad)).toBeNull();
  });
  it('the query is always this community, filed for it, member and message kinds; open and resolved are disjoint', () => {
    const open = communityQueueWhere('c1', 'open');
    const resolved = communityQueueWhere('c1', 'resolved');
    expect(open).toMatchObject({ communityId: 'c1', communityVisible: true, kind: { in: ['member', 'message'] }, communityResolvedAt: null, status: { not: 'RESOLVED' } });
    expect(resolved).toMatchObject({ communityId: 'c1', communityVisible: true, communityResolvedAt: { not: null } });
  });
  it('groups by target, never says who reported, hides a count below 2, and drops child safety and other communities', () => {
    const items = groupForCommunity(h.reports.filter((r) => r.communityVisible), { communityId: 'c1', encrypted: false, childSafetyKeys: new Set(['post:c1:p2']) });
    expect(items.map((i) => i.key).sort()).toEqual([`member:c1:${AUTHOR}`, 'post:c1:p1']);
    const p1 = items.find((i) => i.key === 'post:c1:p1')!;
    expect(p1.people).toBe(2);
    expect(MIN_PEOPLE_SHOWN).toBe(2);
    const m = items.find((i) => i.kind === 'member')!;
    expect(m.people).toBeNull();
    expect(m.reportedAddress).toBe(AUTHOR);
    // What someone wrote about a member stays with the operator; an open community's post has nothing attached.
    expect(m.attached).toBeNull();
    expect(p1.attached).toBeNull();
    expect(JSON.stringify(items)).not.toContain(MEMBER);
    expect(JSON.stringify(items)).not.toContain(MEMBER2);
    expect(JSON.stringify(items)).not.toContain('reporter');
  });
  it('an encrypted community shows the text a reporter attached to a post, the reason most people gave, and a key of another kind is dropped', () => {
    const rows = [
      report({ messageHash: 'post:c2:x1', communityId: 'c2', evidence: 'the text', reason: 'harassment', reporterAddress: MEMBER }),
      report({ messageHash: 'post:c2:x1', communityId: 'c2', reason: 'spam', reporterAddress: MOD }),
      report({ messageHash: 'post:c2:x1', communityId: 'c2', reason: 'harassment', reporterAddress: OWNER }),
      report({ messageHash: 'post:c2:x2', communityId: 'c2', kind: 'member' }),
    ];
    const items = groupForCommunity(rows, { communityId: 'c2', encrypted: true });
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ attached: 'the text', reason: 'harassment', people: 3 });
  });
  it('resolved items carry what was done, from a closed table, newest first', () => {
    const rows = [
      report({ communityResolvedAt: new Date('2026-12-26T10:00:00Z'), communityResolution: 'deleted' }),
      report({ messageHash: `member:c1:${AUTHOR}`, kind: 'member', communityResolvedAt: new Date('2026-12-27T10:00:00Z'), communityResolution: 'bogus' }),
    ];
    const items = groupForCommunity(rows, { communityId: 'c1', encrypted: false });
    expect(items.map((i) => i.resolution)).toEqual(['kept', 'deleted']);
    expect(Object.keys(RESOLUTION_LABEL)).toEqual(['kept', 'deleted', 'removed']);
    expect(Object.values(RESOLUTION_LABEL).join(' ')).not.toMatch(/24|silenc|mute/i);
    expect(reasonPhrase('spam')).toBe('Reported for spam');
    expect(reasonPhrase('child_safety')).toBe('Reported');
  });
  it('offers delete only for a post of an open community, remove only when the server allows, nothing once resolved or locked', () => {
    expect(queueActions({ kind: 'post', resolution: null }, { open: true, canRemove: true, locked: false })).toEqual(['keep', 'delete', 'remove']);
    expect(queueActions({ kind: 'post', resolution: null }, { open: false, canRemove: false, locked: false })).toEqual(['keep']);
    expect(queueActions({ kind: 'member', resolution: null }, { open: true, canRemove: true, locked: false })).toEqual(['keep', 'remove']);
    expect(queueActions({ kind: 'post', resolution: 'kept' }, { open: true, canRemove: true, locked: false })).toEqual([]);
    expect(queueActions({ kind: 'post', resolution: null }, { open: true, canRemove: true, locked: true })).toEqual([]);
  });
  it('the operator still sees every report, with what the community did', () => {
    const g = groupReports([{ ...report({}), communityResolution: 'deleted' }]);
    expect(g[0].communityResolution).toBe('deleted');
    expect(read('components/operator/OperatorPanel.tsx')).toContain('operator-community-resolution');
  });
});

describe('GET /api/chat/communities/[id]/reports', () => {
  it('401 without a session; 403 for a member, a stranger, and an address header that says otherwise', async () => {
    expect((await get('', 'c1')).status).toBe(401);
    expect((await get(MEMBER, 'c1')).status).toBe(403);
    expect((await get(STRANGER, 'c1')).status).toBe(403);
    expect((await get(MEMBER, 'c1', 'open', { 'x-web3-address': OWNER, 'x-wallet-address': OWNER, 'x-verified-session-address': OWNER })).status).toBe(403);
    // An admin of c1 is nobody in c3's moderation… but the owner of all three is; a moderator of c1 is not one of c3.
    expect((await get(MOD, 'c3')).status).toBe(403);
    expect((await get(OWNER, 'nope')).status).toBe(404);
  });
  it('the owner, an admin and a moderator read this community only: no reporter, no other community, no account or community report, no child safety, nothing older', async () => {
    for (const who of [OWNER, ADMIN, MOD]) {
      const res = await get(who, 'c1');
      expect(res.status).toBe(200);
      const d = await res.json();
      expect(d.items.map((i: { key: string }) => i.key).sort()).toEqual([`member:c1:${AUTHOR}`, 'post:c1:p1']);
      const text = JSON.stringify(d);
      expect(text).not.toMatch(/reporterAddress|reporter"/);
      for (const a of [MEMBER, MEMBER2]) expect(text).not.toContain(a);
      expect(text).not.toContain('I am Lucía');
      expect(d.open).toBe(true);
      const p1 = d.items.find((i: { key: string }) => i.key === 'post:c1:p1');
      expect(p1).toMatchObject({ reportedAddress: AUTHOR, name: 'Promo Global', post: { content: 'Gana un 30 % diario con nuestro bot.' }, people: 2, stillMember: true });
    }
  });
  it('who may be removed comes from the server: the owner may remove an admin, a moderator only a member', async () => {
    h.members.c1[AUTHOR] = 'ADMIN';
    const asOwner = await (await get(OWNER, 'c1')).json();
    expect(asOwner.items.every((i: { canRemove: boolean }) => i.canRemove)).toBe(true);
    const asMod = await (await get(MOD, 'c1')).json();
    expect(asMod.items.every((i: { canRemove: boolean }) => !i.canRemove)).toBe(true);
  });
  it('a deleted post reads as gone; the resolved tab shows only what the community resolved; 429 past the limit', async () => {
    h.posts = [];
    const d = await (await get(OWNER, 'c1')).json();
    expect(d.items.find((i: { key: string }) => i.key === 'post:c1:p1').post).toBeNull();
    expect((await (await get(OWNER, 'c1', 'resolved')).json()).items).toEqual([]);
    h.rl = false;
    expect((await get(OWNER, 'c1')).status).toBe(429);
  });
});

describe('POST /api/chat/communities/[id]/reports', () => {
  it('refuses without a session, for a member, for a key of another community, a bad action, a frozen community and past the limit', async () => {
    expect((await post('', 'c1', { key: 'post:c1:p1', action: 'keep' })).status).toBe(401);
    expect((await post(MEMBER, 'c1', { key: 'post:c1:p1', action: 'keep' }, { 'x-web3-address': OWNER })).status).toBe(403);
    expect((await post(OWNER, 'c1', { key: 'post:c9:p1', action: 'keep' })).status).toBe(404);
    expect((await post(OWNER, 'c1', { key: 'post:c1:p1', action: 'mute' })).status).toBe(400);
    expect((await post(OWNER, 'c1', { key: `account:${AUTHOR}`, action: 'keep' })).status).toBe(400);
    h.reports.push(report({ messageHash: 'post:c3:p1', communityId: 'c3' }));
    expect((await post(OWNER, 'c3', { key: 'post:c3:p1', action: 'keep' })).status).toBe(423);
    h.rl = false;
    expect((await post(OWNER, 'c1', { key: 'post:c1:p1', action: 'keep' })).status).toBe(429);
    expect(h.updates).toBe(0);
  });
  it('a target with a child-safety report is the operator’s: 403, nothing changed', async () => {
    const res = await post(OWNER, 'c1', { key: 'post:c1:p2', action: 'keep' });
    expect(res.status).toBe(403);
    expect(h.updates).toBe(0);
  });
  it('keep closes it for the community only, and twice is the same answer', async () => {
    const first = await (await post(MOD, 'c1', { key: 'post:c1:p1', action: 'keep' })).json();
    expect(first).toMatchObject({ ok: true, resolution: 'kept', resolved: 3 });
    const again = await (await post(MOD, 'c1', { key: 'post:c1:p1', action: 'delete' })).json();
    expect(again).toMatchObject({ ok: true, already: true, resolution: 'kept' });
    expect(h.updates).toBe(1);
    expect(h.deletedPosts).toEqual([]);
    // The operator's copy is untouched: still PENDING for the operator.
    expect(h.reports.filter((r) => r.messageHash === 'post:c1:p1').every((r) => r.status === 'PENDING' && r.communityResolution === 'kept')).toBe(true);
    expect(h.logged).toEqual(['community_report_kept']);
  });
  it('delete: only in an open community, through deleteOpenPost; a post already gone is closed as deleted', async () => {
    h.reports.push(report({ messageHash: 'post:c2:x1', communityId: 'c2' }));
    expect((await post(OWNER, 'c2', { key: 'post:c2:x1', action: 'delete' })).status).toBe(400);
    const d = await (await post(MOD, 'c1', { key: 'post:c1:p1', action: 'delete' })).json();
    expect(d).toMatchObject({ ok: true, resolution: 'deleted' });
    expect(h.deletedPosts).toEqual(['p1']);
    h.reports.push(report({ messageHash: 'post:c1:gone' }));
    expect((await (await post(MOD, 'c1', { key: 'post:c1:gone', action: 'delete' })).json()).resolution).toBe('deleted');
  });
  it('remove from a post report only where our server knows the author: never in an encrypted community', async () => {
    h.reports.push(report({ messageHash: 'post:c2:x1', communityId: 'c2', reportedAddress: MEMBER }));
    const d = await (await get(OWNER, 'c2')).json();
    expect(d.encrypted).toBe(true);
    expect(d.items.find((i: { key: string }) => i.key === 'post:c2:x1').canRemove).toBe(false);
    expect((await post(OWNER, 'c2', { key: 'post:c2:x1', action: 'remove' })).status).toBe(400);
    expect(h.removed).toEqual([]);
  });
  it('remove: someone below you who is still a member; never the owner or an equal; the author of an open post from our own record', async () => {
    h.reports.push(report({ messageHash: `member:c1:${OWNER}`, kind: 'member', reportedAddress: OWNER }));
    expect((await post(ADMIN, 'c1', { key: `member:c1:${OWNER}`, action: 'remove' })).status).toBe(403);
    h.reports.push(report({ messageHash: `member:c1:${ADMIN}`, kind: 'member', reportedAddress: ADMIN }));
    expect((await post(ADMIN, 'c1', { key: `member:c1:${ADMIN}`, action: 'remove' })).status).toBe(403);
    expect(h.removed).toEqual([]);
    // The reporter named someone else as the author: our record wins.
    h.reports.find((r) => r.messageHash === 'post:c1:p1')!.reportedAddress = MEMBER2;
    const d = await (await post(MOD, 'c1', { key: 'post:c1:p1', action: 'remove' })).json();
    expect(d).toMatchObject({ ok: true, resolution: 'removed', removed: AUTHOR });
    expect(h.removed).toEqual([AUTHOR]);
    h.reports.push(report({ messageHash: `member:c1:${STRANGER}`, kind: 'member', reportedAddress: STRANGER }));
    expect((await post(MOD, 'c1', { key: `member:c1:${STRANGER}`, action: 'remove' })).status).toBe(409);
  });
});

describe('POST /api/moderation/report: what goes to the community’s queue', () => {
  beforeEach(() => { h.reports = []; });
  it('a member’s report of a post is for the community too, with the author from our record in an open community', async () => {
    const res = await fileReport(MEMBER, { kind: 'message', messageHash: 'post:c1:p1', communityId: 'c1', reason: 'spam', reportedAddress: MEMBER2 });
    expect(res.status).toBe(200);
    expect(h.created[0]).toMatchObject({ communityId: 'c1', kind: 'message', communityVisible: true, reportedAddress: AUTHOR });
  });
  it('someone who is not a member still reaches the operator, and only the operator', async () => {
    expect((await fileReport(STRANGER, { messageHash: 'post:c1:p1', reason: 'spam' })).status).toBe(200);
    expect(h.created[0]).toMatchObject({ communityId: 'c1', communityVisible: false });
  });
  it('a child-safety report never goes to the community; another community in the body is refused', async () => {
    await fileReport(MEMBER, { messageHash: `member:c1:${AUTHOR}`, reportedAddress: AUTHOR, reason: 'child_safety' });
    expect(h.created[0]).toMatchObject({ kind: 'member', communityVisible: false });
    expect((await fileReport(MEMBER, { messageHash: 'post:c1:p1', communityId: 'c2', reason: 'spam' })).status).toBe(400);
  });
  it('an account or a story report is never for a community', async () => {
    await fileReport(MEMBER, { kind: 'account', reportedAddress: AUTHOR, reason: 'spam' });
    expect(h.created[0]).toMatchObject({ kind: 'account', communityVisible: false });
  });
});

describe('the screens', () => {
  const screen = 'components/communities/CommunityReports.tsx';
  it('Manage shows «Reports» to the owner, admins and moderators, and to nobody else', () => {
    const owner = withReportsRow(manageRows({ isOwner: true, isAdmin: true }), true);
    expect(manageGroups(owner)[1].rows.map((r) => r.view)).toEqual(['profile', 'channels', 'permissions', 'reports', 'moderation', 'privacy', 'analytics']);
    const mod = manageGroups(withReportsRow(manageRows({ isOwner: false, isAdmin: false }), true));
    expect(mod.map((g) => g.key)).toEqual(['community', 'admin', 'exit']);
    expect(mod[1].rows.map((r) => r.view)).toEqual(['reports']);
    expect(withReportsRow(manageRows({ isOwner: false, isAdmin: false }), false).some((r) => r.view === 'reports')).toBe(false);
    const manage = code('components/communities/CommunityManage.tsx');
    expect(manage).toContain("view === 'reports' && isStaff");
    expect(manage).toContain("const isStaff = rank === 'OWNER' || rank === 'ADMIN' || rank === 'MODERATOR';");
  });
  it('every action asks first; states have an icon and a word; nothing on hover only, nothing that pulses; nothing the code does not do', () => {
    const c = code(screen);
    expect(c).toContain('<ConfirmDialog');
    expect(c).toMatch(/setAsking\(\{ item, action: 'keep'/);
    expect(c).toMatch(/setAsking\(\{ item, action: 'delete'/);
    expect(c).toMatch(/setAsking\(\{ item, action: 'remove'/);
    expect(c).not.toMatch(/window\.confirm|group-hover|hover:opacity|opacity-0|animate-|Loader2|shimmer/);
    expect(c).toContain('<LdStatus kind="ok">');
    expect(c).not.toMatch(/24 ?h|Silenc|Mute|Average|Objetivo|por Hugo/i);
    expect(c).not.toMatch(/#[0-9a-f]{6}/i);
  });
  it('every visible sentence goes through t() and is in the four languages', () => {
    const src = read(screen) + read('components/chat/ReportMessageSheet.tsx') + read('lib/moderation/community-queue.ts');
    const keys = [...src.matchAll(/\bt\(\s*'((?:[^'\\]|\\.)+)'/g)].map((m) => m[1].replace(/\\'/g, "'"))
      .concat([...src.matchAll(/\bt\(\s*"((?:[^"\\]|\\.)+)"/g)].map((m) => m[1]))
      .concat(Object.values(RESOLUTION_LABEL), ['Reported for spam', 'Reported for harassment or threats', 'Reported for unwanted sexual content', 'Reported for a scam or fake investment', 'Reported for pretending to be someone else', 'Reported for something else', 'Kept. The report is closed.', 'Post deleted. The report is closed.', 'Removed. The report is closed.']);
    expect(keys.length).toBeGreaterThan(40);
    for (const [l, d] of dicts) for (const k of keys) expect(d[k], `${l}: ${k}`).toBeTruthy();
  });
  it('the report sheet of a post says who sees it, never who sent it; the text is attached only in an encrypted community', () => {
    const s = read('components/chat/ReportMessageSheet.tsx');
    expect(s).toContain('{post && encrypted && (');
    expect(s).toContain('t("The owner, admins and moderators of the community see the report, never who sent it. Ledger Chat moderation sees it too.")');
    expect(s).toContain('t("The owner, admins and moderators of the community see the reason, never who reported it or the details.")');
    const reader = code('components/communities/CommunityReader.tsx');
    expect(reader).toMatch(/live && !mine && !p\.state && !p\.id\.startsWith\('local-'\) && postReportKey\(communityId, p\.id\)/);
    expect(reader).toContain('...(mlsOn && includeText && r.text ? { evidence: r.text } : {})');
  });
  it('the harness shows both tabs and the encrypted case, and the screenshots take them', () => {
    const fx = read('components/chat/e2e/communityFixtures.ts');
    expect(fx).toMatch(/'reports', 'reports-resolved', 'reports-encrypted'/);
    const shots = read('scripts/ui/screenshots.mjs');
    for (const v of ['reports', 'reports-resolved', 'reports-encrypted']) expect(shots).toContain(`'/chat?e2e=communities&view=${v}'`);
    expect(fx).not.toMatch(/reporterAddress/);
  });
  it('the migration only adds, with defaults; nothing older becomes visible to a community', () => {
    const sql = fs.readdirSync('prisma/migrations').filter((d) => d.includes('community_report_queue')).map((d) => read(`prisma/migrations/${d}/migration.sql`)).join('\n');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS "communityVisible" BOOLEAN NOT NULL DEFAULT false');
    expect(sql.replace(/--.*$/gm, '')).not.toMatch(/\b(DROP|DELETE|UPDATE|TRUNCATE|RENAME)\b/i);
    expect(read('prisma/schema.prisma')).toMatch(/communityVisible\s+Boolean\s+@default\(false\)/);
  });
});
