/**
 * Design 139 «Transferir la propiedad» (wave 108, 27 Dec 2026). Ficha docs/plan/fichas/139-transferir-la-propiedad.md,
 * approved by the operator's delegation in its narrowest form (docs/plan/DECISIONES_2026-12-27.md): only the owner, only to
 * an admin of the same community, the owner types the community's name, the change goes to the moderation log the operator
 * reads, and in a public community the new owner must be verified. The community never ends up without exactly one owner.
 */
import fs from 'node:fs';
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const A = (c: string) => `0x${c.repeat(40)}`;
const OWNER = A('a'), ADMIN = A('b'), ADMIN2 = A('2'), MOD = A('c'), MEMBER = A('d'), STRANGER = A('f'), SUSPENDED = A('5');

type Community = { id: string; ownerAddress: string; isPrivate: boolean; communityMls: boolean; openPosts: boolean; successorId?: string | null };
const h = vi.hoisted(() => ({
  caller: '',
  rl: true,
  locked: new Set<string>(),
  verified: new Set<string>(),
  suspended: new Set<string>(),
  suspensionDown: false,
  failUpsert: false,
  communities: {} as Record<string, Community>,
  members: {} as Record<string, Record<string, string>>,
  log: [] as { operator: string; action: string; targetType: string; targetId: string; meta: unknown }[],
}));

vi.mock('@/lib/security/requireWallet', async () => {
  const { NextResponse } = await import('next/server');
  return { requireWallet: async () => (h.caller ? { walletAddress: h.caller } : { errorResponse: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }) };
});
vi.mock('@/lib/security/rateLimiter', async (orig) => ({ ...(await orig<object>()), checkRateLimit: async () => ({ allowed: h.rl, remaining: 0, resetAt: 0 }) }));
vi.mock('@/lib/moderation/gates', async () => {
  const { NextResponse } = await import('next/server');
  return { refuseIfCommunityLocked: async (id: string) => (h.locked.has(id) ? NextResponse.json({ error: 'This community is frozen', code: 'COMMUNITY_FROZEN' }, { status: 423 }) : null) };
});
vi.mock('@/lib/moderation/store', () => ({
  findSuspensionForWallet: async (w: string) => {
    if (h.suspensionDown) throw new Error('db down');
    return h.suspended.has(w) ? { id: 's1' } : null;
  },
}));
vi.mock('@/lib/communities/identity', () => ({ zkVerifiedWallets: async (list: string[]) => new Set(list.filter((a) => h.verified.has(a))) }));
vi.mock('@/lib/prisma', () => {
  const tick = () => new Promise((r) => setTimeout(r, 0));
  const db: any = {
    community: {
      findUnique: async ({ where }: { where: { id: string } }) => { await tick(); const c = h.communities[where.id]; return c ? { ...c } : null; },
      updateMany: async ({ where, data }: { where: { id: string; ownerAddress: string }; data: { ownerAddress: string } }) => {
        await tick();
        const c = h.communities[where.id];
        if (!c || c.ownerAddress !== where.ownerAddress) return { count: 0 };
        c.ownerAddress = data.ownerAddress;
        return { count: 1 };
      },
    },
    communityMember: {
      findUnique: async ({ where }: { where: { communityId_walletAddress: { communityId: string; walletAddress: string } } }) => {
        const { communityId, walletAddress } = where.communityId_walletAddress;
        const role = h.members[communityId]?.[walletAddress];
        return role ? { walletAddress, role } : null;
      },
      upsert: async ({ where, update, create }: { where: { communityId_walletAddress: { communityId: string; walletAddress: string } }; update: { role: string }; create: { role: string } }) => {
        if (h.failUpsert) throw new Error('injected failure');
        const { communityId, walletAddress } = where.communityId_walletAddress;
        h.members[communityId] ??= {};
        h.members[communityId][walletAddress] = h.members[communityId][walletAddress] ? update.role : create.role;
        return {};
      },
    },
    moderationAction: { create: async ({ data }: { data: any }) => { h.log.push(data); return data; } },
    // A transaction: everything it changed is put back when it throws.
    $transaction: async (fn: (tx: any) => Promise<unknown>) => {
      const snap = JSON.stringify({ c: h.communities, m: h.members, l: h.log });
      try { return await fn(db); } catch (e) {
        const s = JSON.parse(snap);
        h.communities = s.c; h.members = s.m; h.log = s.l;
        throw e;
      }
    },
  };
  return { prisma: db, prismaRead: db };
});

import { POST } from '@/app/api/chat/communities/[id]/owner/route';
import { OWNER_TRANSFER_ACTION, TRANSFER_REFUSAL, nameMatches, prepareChannelsForOwner, transferCandidates, transferRefusal } from '@/lib/communities/ownership';
import { manageGroups, manageRows, withReportsRow, withTransferRow } from '@/components/communities/CommunityManage';
import { ROW_HELP } from '@/lib/communities/settings';
import { SAID } from '@/lib/i18n/server-words';
import { HARNESS_COMMUNITY_VIEWS } from '@/components/chat/e2e/communityFixtures';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const code = (p: string) => read(p).replace(/\/\*[\s\S]*?\*\/|\{\/\*[\s\S]*?\*\/\}|\/\/.*$/gm, '');
const dicts = ['es', 'de', 'ru', 'zh'].map((l) => [l, Object.assign(JSON.parse(read(`lib/i18n/messages/${l}.json`)) as Record<string, string>,
  ...fs.readdirSync(`lib/i18n/messages/${l}.d`).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(read(`lib/i18n/messages/${l}.d/${f}`)) as Record<string, string>))] as const);

const post = (caller: string, id: string, body: unknown) => {
  h.caller = caller;
  return POST(new NextRequest(`http://localhost/api/chat/communities/${id}/owner`, { method: 'POST', body: JSON.stringify(body) }), { params: Promise.resolve({ id }) });
};

beforeEach(() => {
  h.rl = true;
  h.locked = new Set();
  h.verified = new Set([ADMIN]);
  h.suspended = new Set();
  h.suspensionDown = false;
  h.failUpsert = false;
  h.log = [];
  h.communities = {
    priv: { id: 'priv', ownerAddress: OWNER, isPrivate: true, communityMls: true, openPosts: false },
    pub: { id: 'pub', ownerAddress: OWNER, isPrivate: false, communityMls: true, openPosts: false },
    open: { id: 'open', ownerAddress: OWNER, isPrivate: false, communityMls: false, openPosts: true },
    legacy: { id: 'legacy', ownerAddress: OWNER, isPrivate: true, communityMls: false, openPosts: false },
    other: { id: 'other', ownerAddress: STRANGER, isPrivate: true, communityMls: true, openPosts: false },
  };
  const roles = { [OWNER]: 'ADMIN', [ADMIN]: 'ADMIN', [ADMIN2]: 'ADMIN', [MOD]: 'MODERATOR', [MEMBER]: 'MEMBER', [SUSPENDED]: 'ADMIN' };
  h.members = { priv: { ...roles }, pub: { ...roles }, open: { ...roles }, legacy: { ...roles }, other: { [STRANGER]: 'ADMIN', [ADMIN]: 'ADMIN' } };
});

describe('the rules, with no I/O', () => {
  const base = { callerRole: 'OWNER' as const, caller: OWNER, to: ADMIN, toRole: 'ADMIN' as const, isPrivate: true, toVerified: false };
  it('only the owner, only to another person who is an admin, verified when the community is public', () => {
    expect(transferRefusal(base)).toBeNull();
    for (const r of ['ADMIN', 'MODERATOR', 'MEMBER', null] as const) expect(transferRefusal({ ...base, callerRole: r })).toBe('NOT_OWNER');
    expect(transferRefusal({ ...base, to: OWNER.toUpperCase().replace('0X', '0x') })).toBe('SELF');
    expect(transferRefusal({ ...base, to: '' })).toBe('SELF');
    for (const r of ['MODERATOR', 'MEMBER', null] as const) expect(transferRefusal({ ...base, toRole: r })).toBe('NOT_ADMIN');
    expect(transferRefusal({ ...base, isPrivate: false })).toBe('NOT_VERIFIED');
    expect(transferRefusal({ ...base, isPrivate: false, toVerified: true })).toBeNull();
    expect(TRANSFER_REFUSAL.NOT_OWNER.status).toBe(403);
    expect(TRANSFER_REFUSAL.NOT_ADMIN.status).toBe(400);
  });
  it('the screen lists only admins, once, never the owner, and marks who a public community cannot take', () => {
    const members = [
      { walletAddress: OWNER, role: 'ADMIN' }, { walletAddress: ADMIN, role: 'ADMIN', isZkVerified: true }, { walletAddress: ADMIN.toUpperCase().replace('0X', '0x'), role: 'ADMIN' },
      { walletAddress: ADMIN2, role: 'ADMIN', isZkVerified: false }, { walletAddress: MOD, role: 'MODERATOR' }, { walletAddress: MEMBER, role: 'MEMBER' }, { walletAddress: '', role: 'ADMIN' },
    ];
    expect(transferCandidates(members, OWNER, true).map((p) => [p.address, p.allowed])).toEqual([[ADMIN, true], [ADMIN2, true]]);
    expect(transferCandidates(members, OWNER, false).map((p) => [p.address, p.allowed])).toEqual([[ADMIN, true], [ADMIN2, false]]);
    expect(transferCandidates([], OWNER, true)).toEqual([]);
  });
  it('the typed name must be the community’s, trimmed and exact', () => {
    expect(nameMatches(' Builders Madrid ', 'Builders Madrid')).toBe(true);
    expect(nameMatches('builders madrid', 'Builders Madrid')).toBe(false);
    expect(nameMatches('', '')).toBe(false);
    expect(nameMatches('Builders', 'Builders Madrid')).toBe(false);
  });
});

describe('encrypted channels: the new owner becomes super admin first', () => {
  const ME = 'inbox-me', HUGO = 'inbox-hugo';
  const member = (inboxId: string, address: string) => ({ inboxId, accountIdentifiers: [{ identifier: address, identifierKind: 'Ethereum' }] });
  const group = (supers: string[], people = [member(ME, OWNER), member(HUGO, ADMIN)], fail = false) => {
    const g = {
      calls: [] as string[],
      isSuperAdmin: async (i: string) => supers.includes(i),
      addSuperAdmin: async (i: string) => { if (fail) throw new Error('refused'); g.calls.push(i); supers.push(i); },
      members: async () => people,
    };
    return g;
  };
  it('adds the new owner once in each group this device runs, skips the others, and removes nobody', async () => {
    const mine = group([ME]), theirs = group(['inbox-other']), already = group([ME, HUGO]);
    const groups: Record<string, any> = { g1: mine, g2: theirs, g3: already };
    const r = await prepareChannelsForOwner(
      [{ name: 'general', xmtpGroupId: 'g1' }, { name: 'eventos', xmtpGroupId: 'g2' }, { name: 'tres', xmtpGroupId: 'g3' }, { name: 'sin grupo', xmtpGroupId: null }],
      ADMIN, { selfInbox: ME, resolveGroup: async (id) => groups[id] ?? null },
    );
    expect(r).toEqual({ ok: true, prepared: 2, skipped: 1 });
    expect(mine.calls).toEqual([HUGO]);
    expect(theirs.calls).toEqual([]);
    expect(already.calls).toEqual([]);
  });
  it('stops, naming the channel, when a group is not on this device, the new owner is not in it, or it refuses', async () => {
    expect(await prepareChannelsForOwner([{ name: 'general', xmtpGroupId: 'g1' }], ADMIN, { selfInbox: ME, resolveGroup: async () => null })).toEqual({ ok: false, channel: 'general' });
    const alone = group([ME], [member(ME, OWNER)]);
    expect(await prepareChannelsForOwner([{ name: 'eventos', xmtpGroupId: 'g' }], ADMIN, { selfInbox: ME, resolveGroup: async () => alone })).toEqual({ ok: false, channel: 'eventos' });
    const refusing = group([ME], undefined, true);
    expect(await prepareChannelsForOwner([{ name: 'general', xmtpGroupId: 'g' }], ADMIN, { selfInbox: ME, resolveGroup: async () => refusing })).toEqual({ ok: false, channel: 'general' });
    expect(await prepareChannelsForOwner([{ name: 'general', xmtpGroupId: 'g' }], ADMIN, { selfInbox: '', resolveGroup: async () => group([ME]) })).toEqual({ ok: false, channel: 'general' });
  });
  it('the screen asks the server only after every channel is ready', () => {
    const src = code('components/communities/CommunityTransfer.tsx');
    const prep = src.indexOf('prepareChannelsForOwner(');
    const ask = src.indexOf('`${base}/owner`');
    expect(prep).toBeGreaterThan(0);
    expect(ask).toBeGreaterThan(prep);
    expect(src.slice(prep, ask)).toMatch(/if \(!prep\.ok\)[^\n]*return;/);
  });
});

describe('POST /api/chat/communities/[id]/owner', () => {
  it('needs a session and respects the rate limit', async () => {
    expect((await post('', 'priv', { to: ADMIN })).status).toBe(401);
    h.rl = false;
    expect((await post(OWNER, 'priv', { to: ADMIN })).status).toBe(429);
    expect(h.communities.priv.ownerAddress).toBe(OWNER);
  });
  it('checks the address and the community', async () => {
    expect((await post(OWNER, 'priv', { to: 'nope' })).status).toBe(400);
    expect((await post(OWNER, 'priv', {})).status).toBe(400);
    expect((await post(OWNER, 'missing', { to: ADMIN })).status).toBe(404);
  });
  it('IDOR: an admin, a moderator, a member or the owner of another community cannot transfer it', async () => {
    for (const who of [ADMIN, MOD, MEMBER, STRANGER]) {
      const r = await post(who, 'priv', { to: ADMIN2 });
      expect(r.status, who).toBe(403);
      expect((await r.json()).code).toBe('NOT_OWNER');
    }
    // The owner of «priv» is only an admin in «other».
    expect((await post(OWNER, 'other', { to: ADMIN })).status).toBe(403);
    expect(h.communities.priv.ownerAddress).toBe(OWNER);
    expect(h.communities.other.ownerAddress).toBe(STRANGER);
    expect(h.log).toEqual([]);
  });
  it('only to an admin of this community, never to yourself', async () => {
    for (const [to, code] of [[MOD, 'NOT_ADMIN'], [MEMBER, 'NOT_ADMIN'], [STRANGER, 'NOT_ADMIN'], [OWNER, 'SELF']] as const) {
      const r = await post(OWNER, 'priv', { to });
      expect(r.status, to).toBe(400);
      expect((await r.json()).code).toBe(code);
    }
    expect(h.communities.priv.ownerAddress).toBe(OWNER);
  });
  it('in a public community, only to a verified account; a private one does not ask', async () => {
    const r = await post(OWNER, 'pub', { to: ADMIN2 });
    expect(r.status).toBe(403);
    expect((await r.json()).code).toBe('NOT_VERIFIED');
    expect((await post(OWNER, 'open', { to: ADMIN2 })).status).toBe(403);
    expect((await post(OWNER, 'pub', { to: ADMIN })).status).toBe(200);
    expect((await post(OWNER, 'priv', { to: ADMIN2 })).status).toBe(200);
  });
  it('waits while Ledger Chat froze the community, and a read-only legacy one is not transferred', async () => {
    h.locked.add('priv');
    expect((await post(OWNER, 'priv', { to: ADMIN })).status).toBe(423);
    const r = await post(OWNER, 'legacy', { to: ADMIN });
    expect(r.status).toBe(409);
    expect((await r.json()).code).toBe('COMMUNITY_LEGACY_READ_ONLY');
    expect(h.communities.priv.ownerAddress).toBe(OWNER);
    expect(h.communities.legacy.ownerAddress).toBe(OWNER);
  });
  it('a suspended person is not handed a community, and if that cannot be checked nothing changes', async () => {
    h.suspended.add(SUSPENDED);
    expect((await post(OWNER, 'priv', { to: SUSPENDED })).status).toBe(403);
    h.suspensionDown = true;
    expect((await post(OWNER, 'priv', { to: ADMIN })).status).toBe(503);
    expect(h.communities.priv.ownerAddress).toBe(OWNER);
  });
  it('transfers: the admin owns it, the old owner is an admin who may leave and no longer delete, and the operator’s log has it', async () => {
    delete h.members.priv[OWNER]; // the owner may have no member row
    const r = await post(OWNER, 'priv', { to: ADMIN.toUpperCase().replace('0X', '0x') });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true, ownerAddress: ADMIN });
    expect(h.communities.priv.ownerAddress).toBe(ADMIN);
    expect(h.members.priv[OWNER]).toBe('ADMIN');
    expect(h.log).toEqual([expect.objectContaining({ operator: OWNER, action: OWNER_TRANSFER_ACTION, targetType: 'community', targetId: 'priv', meta: { from: OWNER, to: ADMIN } })]);
    const before = manageRows({ isOwner: true, isAdmin: true }).map((x) => x.view);
    const after = manageRows({ isOwner: false, isAdmin: true }).map((x) => x.view);
    expect(before).toContain('delete');
    expect(after).toContain('leave');
    expect(after).not.toContain('delete');
  });
  it('is idempotent: the same transfer again changes nothing and says who owns it', async () => {
    expect((await post(OWNER, 'priv', { to: ADMIN })).status).toBe(200);
    const again = await post(OWNER, 'priv', { to: ADMIN });
    expect(again.status).toBe(409);
    expect(await again.json()).toMatchObject({ code: 'ALREADY_OWNER', ownerAddress: ADMIN });
    expect(h.log).toHaveLength(1);
    // Someone who is not a member learns nothing.
    expect((await post(STRANGER, 'priv', { to: ADMIN })).status).toBe(403);
  });
  it('two transfers at once leave exactly one owner', async () => {
    const [x, y] = await Promise.all([post(OWNER, 'priv', { to: ADMIN }), (async () => { await Promise.resolve(); return post(OWNER, 'priv', { to: ADMIN2 }); })()]);
    const codes = [x.status, y.status].sort();
    expect(codes[0]).toBe(200);
    expect([403, 409]).toContain(codes[1]);
    expect([ADMIN, ADMIN2]).toContain(h.communities.priv.ownerAddress);
    expect(h.log).toHaveLength(1);
    expect(h.log[0].meta).toEqual({ from: OWNER, to: h.communities.priv.ownerAddress });
  });
  it('a failure inside the transaction leaves the owner as it was, with no log line', async () => {
    h.failUpsert = true;
    expect((await post(OWNER, 'priv', { to: ADMIN })).status).toBe(500);
    expect(h.communities.priv.ownerAddress).toBe(OWNER);
    expect(h.members.priv[OWNER]).toBe('ADMIN');
    expect(h.log).toEqual([]);
  });
  it('trusts the session, never an address header, and is in the route inventory', async () => {
    const src = code('app/api/chat/communities/[id]/owner/route.ts');
    expect(src).toContain('requireWallet(req)');
    expect(src).toContain('getClientIP(req)');
    expect(src).toContain('checkRateLimit(');
    expect(src).not.toMatch(/x-web3-address|x-wallet-address|x-forwarded-for|x-verified-session-address/);
    expect(src).toContain('updateMany({ where: { id, ownerAddress: community.ownerAddress }');
    expect(read('docs/security/routes.csv')).toContain('"/api/chat/communities/[id]/owner","POST",false,"requireWallet"');
    h.caller = OWNER;
    const r = await POST(new NextRequest('http://localhost/api/chat/communities/priv/owner', { method: 'POST', body: JSON.stringify({ to: ADMIN }), headers: { 'x-web3-address': STRANGER } }), { params: Promise.resolve({ id: 'priv' }) });
    expect(r.status).toBe(200);
    expect(h.log[0].operator).toBe(OWNER);
  });
  it('no database change: the owner column and the moderation log already exist', () => {
    const schema = read('prisma/schema.prisma');
    expect(schema).toMatch(/model Community \{[\s\S]*?ownerAddress String/);
    expect(schema).toMatch(/model ModerationAction \{[\s\S]*?meta\s+Json\?/);
    expect(schema).not.toMatch(/CommunityOwnershipTransfer/);
  });
});

describe('the screen', () => {
  const screen = 'components/communities/CommunityTransfer.tsx';
  it('Manage offers «Transfer ownership» to the owner only, last among the administration rows', () => {
    const owner = manageGroups(withTransferRow(withReportsRow(manageRows({ isOwner: true, isAdmin: true }), true), true));
    expect(owner.map((g) => g.key)).toEqual(['community', 'admin', 'exit']);
    expect(owner[1].rows.map((r) => r.view)).toEqual(['profile', 'channels', 'permissions', 'reports', 'moderation', 'privacy', 'analytics', 'transfer']);
    expect(owner[2].rows.map((r) => r.view)).toEqual(['delete']);
    for (const r of [manageRows({ isOwner: false, isAdmin: true }), manageRows({ isOwner: false, isAdmin: false })]) {
      expect(withTransferRow(r, false)).toEqual(r);
    }
    const manage = code('components/communities/CommunityManage.tsx');
    expect(manage).toContain("view === 'transfer' && isOwner");
    expect(manage).toContain('withTransferRow(withReportsRow(manageRows(role), isStaff), isOwner)');
    expect(ROW_HELP.transfer).toBeTruthy();
  });
  it('confirms with the community’s name and a ConfirmDialog, never window.confirm, and nothing waits for the pointer', () => {
    const src = code(screen);
    expect(src).toContain('<ConfirmDialog');
    expect(src).toContain('nameMatches(typed, name)');
    expect(src).toContain("t('Type the name to confirm: {typeToConfirm}'");
    expect(src).not.toMatch(/window\.confirm|onMouseEnter|onMouseOver|group-hover|:hover/);
    expect(src).not.toMatch(/#25D366|animate-pulse|animate-spin|navigator\.credentials|passkey/i);
    // The role is a word; the chosen one says so with an icon and a word.
    expect(src).toContain("<LdStatus kind=\"ok\">{t('Chosen')}</LdStatus>");
    expect(src).toContain('role="radiogroup"');
  });
  it('every sentence goes through t() and is in the four languages, and the server’s answers are readable', () => {
    const src = code(screen) + code('components/communities/CommunityManage.tsx');
    const keys = [...src.matchAll(/\bt\('((?:[^'\\]|\\.)+)'/g)].map((m) => m[1].replace(/\\'/g, "'"));
    const mine = keys.filter((k) => /transfer|owner|super admin|Chosen|Who will own|take it over|gives it back|verified account/i.test(k));
    expect(mine.length).toBeGreaterThan(10);
    for (const [l, d] of dicts) expect(mine.filter((k) => !d[k]), l).toEqual([]);
    expect(Object.values(dicts[0][1]).length).toBe(Object.values(dicts[3][1]).length);
    for (const s of Object.values(TRANSFER_REFUSAL)) expect(SAID[s.error]).toBe(s.error);
    for (const s of ['They already own this community.', 'Someone changed the owner first. Nothing was changed.', 'This person cannot be made the owner.', 'This community is read-only. Its ownership cannot be transferred.']) {
      expect(SAID[s]).toBe(s);
      expect(read('app/api/chat/communities/[id]/owner/route.ts')).toContain(s);
    }
    for (const [l, d] of dicts) expect(Object.values(SAID).filter((k) => !d[k]).filter((k) => /owner|transfer/i.test(k)), l).toEqual([]);
    for (const [l, d] of dicts) expect(d[ROW_HELP.transfer], l).toBeTruthy();
  });
  it('the board’s passkey line stays out, and only admins are offered', () => {
    const src = code(screen);
    expect(src).not.toMatch(/llave de acceso|passkey/i);
    expect(src).toContain('transferCandidates(');
  });
  it('has its harness view and its screenshot', () => {
    expect(HARNESS_COMMUNITY_VIEWS).toContain('transfer');
    expect(read('components/chat/e2e/CommunitiesHarness.tsx')).toContain("view === 'transfer'");
    expect(read('scripts/ui/screenshots.mjs')).toContain("['harness-community-transfer', '/chat?e2e=communities&view=transfer']");
  });
});
