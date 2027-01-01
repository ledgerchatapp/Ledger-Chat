/**
 * Design 144 (wave 101, 27 Dec 2026): archived channels. Ficha docs/plan/fichas/144-canal-archivado.md,
 * approved by the operator's delegation (docs/plan/DECISIONES_2026-12-27.md): nobody writes, reacts or
 * votes in an archived channel; what was posted stays readable; only the owner and admins; never the main
 * channel; our server enforces it in open communities, each member's app in encrypted ones.
 */
import fs from 'node:fs';
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const OWNER = `0x${'a'.repeat(40)}`, MOD = `0x${'b'.repeat(40)}`, MEMBER = `0x${'c'.repeat(40)}`, STRANGER = `0x${'d'.repeat(40)}`;
const h = vi.hoisted(() => ({
  caller: '',
  rl: true,
  channels: [] as { id: string; communityId: string; position: number; archivedAt: Date | null }[],
  writes: [] as { where: unknown; data: unknown }[],
  posts: [] as unknown[],
}));
vi.mock('@/lib/security/requireWallet', () => ({ requireWallet: async () => ({ walletAddress: h.caller }) }));
vi.mock('@/lib/security/rateLimiter', async (orig) => ({ ...(await orig<object>()), checkRateLimit: async () => ({ allowed: h.rl, remaining: 0, resetAt: 0 }) }));
vi.mock('@/lib/moderation/raidStore', () => ({ creationCounts: async () => ({ publicToday: 0, allToday: 0 }), decideFor: async () => ({ status: 'ACTIVE' }), checkSurge: async () => {} }));
vi.mock('@/lib/moderation/gates', () => ({ refuseIfSuspended: async () => null, refuseIfCommunityLocked: async () => null }));
vi.mock('@/lib/moderation/store', () => ({ logAction: async () => {} }));
vi.mock('@/lib/events/publish', () => ({ communityAudience: async () => [], publishUserEvent: async () => {} }));
vi.mock('@/lib/prisma', () => {
  const role = (w: string) => (w === OWNER ? 'ADMIN' : w === MOD ? 'MODERATOR' : w === MEMBER ? 'MEMBER' : null);
  const db = {
    community: { findUnique: async ({ where }: { where: { id: string } }) => (where.id === 'c1' ? { id: 'c1', ownerAddress: OWNER } : null) },
    communityMember: {
      findUnique: async ({ where }: { where: { communityId_walletAddress: { communityId: string; walletAddress: string } } }) => {
        const r = where.communityId_walletAddress.communityId === 'c1' ? role(where.communityId_walletAddress.walletAddress) : null;
        return r ? { role: r } : null;
      },
      findFirst: async ({ where }: { where: { communityId: string; walletAddress: string } }) => {
        const r = where.communityId === 'c1' ? role(where.walletAddress) : null;
        return r ? { walletAddress: where.walletAddress, role: r } : null;
      },
    },
    communityPermission: { findUnique: async () => null },
    communityChannel: {
      findMany: async ({ where }: { where: { communityId: string } }) => h.channels.filter((c) => c.communityId === where.communityId).sort((a, b) => a.position - b.position),
      updateMany: async (q: { where: { id: string; communityId: string }; data: { archivedAt: Date | null } }) => {
        h.writes.push(q);
        const c = h.channels.find((x) => x.id === q.where.id && x.communityId === q.where.communityId);
        if (!c) return { count: 0 };
        c.archivedAt = q.data.archivedAt;
        return { count: 1 };
      },
    },
    communityPost: {
      findUnique: async () => null,
      findFirst: async () => null,
      create: async ({ data }: { data: object }) => { h.posts.push(data); return { id: 'p1', ...data }; },
    },
  };
  return { prisma: db, prismaRead: db };
});

import { PATCH } from '@/app/api/chat/communities/route';
import { encodeReaction } from '@/lib/communities/interactions';
import { writeOpenPost } from '@/lib/communities/open-posts';
import { ARCHIVED_ENFORCEMENT_MLS, ARCHIVED_REASON, archiveCheck, archivedDate, archiveUpdate, channelsInOrder, isArchived } from '@/lib/communities/archive';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const code = (p: string) => read(p).replace(/\/\*[\s\S]*?\*\/|\{\/\*[\s\S]*?\*\/\}|\/\/.*$/gm, '');
const dicts = ['es', 'de', 'ru', 'zh'].map((l) => [l, JSON.parse(read(`lib/i18n/messages/${l}.json`)) as Record<string, string>] as const);

const patch = (caller: string, body: object, headers: Record<string, string> = {}) => {
  h.caller = caller;
  return PATCH(new NextRequest('http://localhost/api/chat/communities', { method: 'PATCH', body: JSON.stringify(body), headers }));
};
const ARCHIVED_AT = new Date('2026-12-01T10:00:00.000Z');
beforeEach(() => {
  h.rl = true;
  h.writes = [];
  h.posts = [];
  h.channels = [
    { id: 'general', communityId: 'c1', position: 0, archivedAt: null },
    { id: 'ofertas', communityId: 'c1', position: 1, archivedAt: null },
    { id: 'old', communityId: 'c1', position: 2, archivedAt: ARCHIVED_AT },
    { id: 'theirs', communityId: 'c2', position: 1, archivedAt: null },
  ];
});

describe('144: the rule', () => {
  it('a channel is archived when it has a valid date', () => {
    expect(isArchived({ archivedAt: ARCHIVED_AT })).toBe(true);
    expect(isArchived({ archivedAt: '2026-12-01T10:00:00.000Z' })).toBe(true);
    for (const v of [null, undefined, '', 'nope']) expect(isArchived({ archivedAt: v }), String(v)).toBe(false);
    expect(isArchived(null)).toBe(false);
    expect(archivedDate({ archivedAt: '2026-12-01T10:00:00.000Z' })?.toISOString()).toBe('2026-12-01T10:00:00.000Z');
  });

  it('nobody writes in an archived channel, whatever the role', () => {
    expect(archiveCheck({ archivedAt: ARCHIVED_AT })).toEqual({ ok: false, reason: ARCHIVED_REASON });
    expect(archiveCheck({ archivedAt: null })).toEqual({ ok: true });
  });

  it('archived channels go last, each list in its order', () => {
    const list = [{ id: 'a', archivedAt: null }, { id: 'b', archivedAt: ARCHIVED_AT }, { id: 'c', archivedAt: null }, { id: 'd', archivedAt: ARCHIVED_AT }];
    expect(channelsInOrder(list).map((c) => c.id)).toEqual(['a', 'c', 'b', 'd']);
  });

  it('idempotent: archiving an archived channel keeps its date; unarchiving an open one writes nothing', () => {
    const now = new Date('2026-12-27T12:00:00.000Z');
    expect(archiveUpdate('ARCHIVE_CHANNEL', { archivedAt: null }, now)).toEqual({ archivedAt: now });
    expect(archiveUpdate('ARCHIVE_CHANNEL', { archivedAt: ARCHIVED_AT }, now)).toBeNull();
    expect(archiveUpdate('UNARCHIVE_CHANNEL', { archivedAt: ARCHIVED_AT }, now)).toEqual({ archivedAt: null });
    expect(archiveUpdate('UNARCHIVE_CHANNEL', { archivedAt: null }, now)).toBeNull();
  });
});

describe('144: the route', () => {
  it('the owner archives and unarchives a channel of their community', async () => {
    const a = await patch(OWNER, { communityId: 'c1', action: 'ARCHIVE_CHANNEL', channelId: 'ofertas' });
    expect(a.status).toBe(200);
    expect((await a.json()).channel.archivedAt).toBeTruthy();
    expect(h.channels.find((c) => c.id === 'ofertas')!.archivedAt).toBeInstanceOf(Date);
    const u = await patch(OWNER, { communityId: 'c1', action: 'UNARCHIVE_CHANNEL', channelId: 'ofertas' });
    expect(u.status).toBe(200);
    expect(h.channels.find((c) => c.id === 'ofertas')!.archivedAt).toBeNull();
    // The write is scoped to this community (IDOR).
    for (const w of h.writes) expect(w.where).toMatchObject({ communityId: 'c1' });
  });

  it('repeating changes nothing: the date stays and nothing is written', async () => {
    const r = await patch(OWNER, { communityId: 'c1', action: 'ARCHIVE_CHANNEL', channelId: 'old' });
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ unchanged: true });
    expect(h.writes).toEqual([]);
    expect(h.channels.find((c) => c.id === 'old')!.archivedAt).toBe(ARCHIVED_AT);
  });

  it('a moderator, a member or a stranger get 403, and nothing is written', async () => {
    for (const who of [MOD, MEMBER, STRANGER]) {
      expect((await patch(who, { communityId: 'c1', action: 'ARCHIVE_CHANNEL', channelId: 'ofertas' })).status, who).toBe(403);
    }
    expect(h.writes).toEqual([]);
  });

  it('the main channel is 400, a channel of another community 404, no channel 400', async () => {
    const main = await patch(OWNER, { communityId: 'c1', action: 'ARCHIVE_CHANNEL', channelId: 'general' });
    expect(main.status).toBe(400);
    expect(await main.json()).toMatchObject({ code: 'MAIN_CHANNEL' });
    expect((await patch(OWNER, { communityId: 'c1', action: 'ARCHIVE_CHANNEL', channelId: 'theirs' })).status).toBe(404);
    expect((await patch(OWNER, { communityId: 'c1', action: 'ARCHIVE_CHANNEL' })).status).toBe(400);
    expect(h.writes).toEqual([]);
  });

  it('at a bounded rate: 429 past the limit', async () => {
    h.rl = false;
    expect((await patch(OWNER, { communityId: 'c1', action: 'ARCHIVE_CHANNEL', channelId: 'ofertas' })).status).toBe(429);
    expect(h.writes).toEqual([]);
  });

  it('address headers change nothing: the caller is the session', async () => {
    const r = await patch(MEMBER, { communityId: 'c1', action: 'ARCHIVE_CHANNEL', channelId: 'ofertas' }, { 'x-wallet-address': OWNER, 'x-web3-address': OWNER, 'x-forwarded-for': '1.2.3.4' });
    expect(r.status).toBe(403);
  });

  it('the route uses requireWallet, getClientIP and checkRateLimit, never address headers', () => {
    const src = code('app/api/chat/communities/route.ts');
    const block = src.slice(src.indexOf("action === 'ARCHIVE_CHANNEL'"), src.indexOf("action === 'UPDATE_PERMISSIONS'"));
    expect(block).toContain('checkRateLimit(');
    expect(block).toContain('getClientIP(req)');
    expect(src).not.toMatch(/x-wallet-address|x-web3-address/);
  });
});

describe('144: in an open community our server refuses posts, reactions and votes there', () => {
  const community = { id: 'c1', ownerAddress: OWNER, moderationStatus: 'ACTIVE', permissions: null };
  const post = (who: string, body: object) => writeOpenPost(new NextRequest('http://localhost/x', { method: 'POST', body: JSON.stringify(body) }), community, who);

  it('a post, from the owner too, is 403 with the reason, and nothing is written', async () => {
    for (const who of [OWNER, MEMBER]) {
      const r = await post(who, { content: 'hola', channelId: 'old' });
      expect(r.status, who).toBe(403);
      expect((await r.json()).error).toBe(ARCHIVED_REASON);
    }
    expect(h.posts).toEqual([]);
  });

  it('a reaction or a vote too', async () => {
    const r = await post(MEMBER, { content: encodeReaction('p0', '👍'), channelId: 'old' });
    expect(r.status).toBe(403);
    expect(h.posts).toEqual([]);
  });

  it('an open channel takes the post as before', async () => {
    const r = await post(MEMBER, { content: 'hola', channelId: 'ofertas' });
    expect(r.status).toBe(201);
    expect(h.posts).toHaveLength(1);
  });
});

describe('144: the screens', () => {
  it('the reader: archived last with the word, no box to write, no reactions or votes, the date', () => {
    const src = code('components/communities/CommunityReader.tsx');
    expect(src).toContain('return channelsInOrder(out);');
    expect(src).toContain('const archived = isArchived(activeChannel);');
    expect(src).toMatch(/\) : archived \? \([\s\S]{0,400}data-testid="channel-archived"/);
    expect(src).toContain('<Archive size={16} aria-hidden="true" />{tr("Archived channel")}');
    expect(src).toContain('tr("The administration archived this channel on {date}. You can read it, but not write."');
    expect(src).toContain('disabled={!live || readOnly || archived}');
    expect(src).toContain('onVote={live && !readOnly && !archived && myRank !== null ? sendControl : undefined}');
    expect(src).toContain('if (archived) return;');
    expect(src).toContain('{ch.archivedAt && <span className="font-medium"> · {tr("Archived")}</span>}');
    expect(code('components/communities/CommunityColumns.tsx')).toContain("{ch.archivedAt ? <span className=\"ld-meta shrink-0 !ml-auto\">{t('Archived')}</span> : null}");
  });

  it('Manage › Channels: Archive with ConfirmDialog, Unarchive, never on the main channel', () => {
    const src = code('components/communities/CommunityManage.tsx');
    expect(src).toContain("action: archive ? 'ARCHIVE_CHANNEL' : 'UNARCHIVE_CHANNEL'");
    expect(src).toMatch(/<ConfirmDialog\s+open=\{!!archiving\}/);
    expect(src).toContain("t('Nobody will be able to write in #{name}. What was posted stays and can be read. You can unarchive it whenever you want.'");
    expect(src).toContain('(mls ? \' \' + t(ARCHIVED_ENFORCEMENT_MLS) : \'\')');
    expect(src).toMatch(/\{i > 0 && confirm !== c\.id && \(\s*<MoreButton[^\n]*items=\{\[\s*isArchived\(c\)/); // in the «⋯» of its row since 1 Jan 2027
    expect(src).not.toMatch(/onMouseEnter|group-hover:/);
    expect(ARCHIVED_ENFORCEMENT_MLS).toContain('A modified or older app could still post.');
  });

  it('the data: one nullable column, an additive migration', () => {
    expect(read('prisma/schema.prisma')).toMatch(/model CommunityChannel \{[\s\S]*?archivedAt\s+DateTime\?[\s\S]*?\}/);
    const sql = read('prisma/migrations/20261227140000_channel_archived/migration.sql');
    expect(sql).toContain('ALTER TABLE "CommunityChannel" ADD COLUMN IF NOT EXISTS "archivedAt" TIMESTAMP(3);');
    expect(sql).not.toMatch(/DROP|UPDATE|DELETE|NOT NULL/);
  });

  it('the harness and the shots', () => {
    expect(read('components/chat/e2e/communityFixtures.ts')).toContain("'archived', 'archived-manage'");
    expect(read('components/chat/e2e/CommunitiesHarness.tsx')).toContain("view === 'archived'");
    expect(read('scripts/ui/screenshots.mjs')).toContain("['harness-community-archived', '/chat?e2e=communities&view=archived']");
  });
});

describe('144: texts and the map', () => {
  const KEYS = [
    ARCHIVED_REASON, ARCHIVED_ENFORCEMENT_MLS, 'Archived channel', 'The administration archived this channel on {date}. You can read it, but not write.',
    'Archive', 'Unarchive', 'Archived', 'Archive #{name}?', 'Nobody will be able to write in #{name}. What was posted stays and can be read. You can unarchive it whenever you want.',
    'Not archived. The channel is still open.', 'Not unarchived. The channel is still archived.', 'Channel {name} archived.', 'Channel {name} unarchived.',
    "The main channel cannot be archived. It carries the community's posts.", 'Too many changes. Wait a moment.',
  ];
  it('every text in the four languages', () => {
    for (const [l, d] of dicts) for (const k of KEYS) expect(d[k], `${l}: ${k}`).toBeTruthy();
  });

  it('144 is Integrado on the map', () => {
    const row = read('docs/design/INTEGRATION_MAP.md').split('\n').find((l) => l.startsWith('| 144 |'))!;
    expect(row).toMatch(/Ola 101[\s\S]*\| Integrado \|$/);
  });
});
