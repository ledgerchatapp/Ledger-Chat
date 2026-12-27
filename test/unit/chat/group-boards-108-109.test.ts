/**
 * Designs 108 (add people to a group) and 109 (the group's permissions), wave 103, 27 Dec 2026.
 * Fichas docs/plan/fichas/108-anadir-personas-al-grupo.md and 109-permisos-del-grupo.md, approved by
 * the operator's delegation (docs/plan/DECISIONES_2026-12-27.md): today's policy, no cap of our own,
 * permissions shown and never changed.
 *
 * What is proved here: the policy is read and named the same way everywhere; you are offered «Add
 * people» only when the policy lets you; nobody is added without a clear yes from their privacy
 * setting; one failure does not stop the others; «added» is only what the member list shows; the
 * invite check now has a rate limit keyed on the wallet and the network; nothing calls
 * updatePermission.
 */
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  PERMISSION_POLICY as P,
  WHO_WORD,
  addButtonLabel,
  addPeople,
  addableContacts,
  inviteAnswerFrom,
  mayAct,
  permissionsView,
  whoFromPolicy,
  type GroupManage,
} from '@/lib/chat/group-manage';
import { readGroupPermissions } from '@/lib/xmtp/groups';
import { checkGroupInvite } from '@/lib/chat/group-manage-client';
import { AddPeopleView } from '@/components/chat/group/AddPeopleView';
import { GroupPermissionsView } from '@/components/chat/group/GroupPermissionsView';

const h = vi.hoisted(() => ({ caller: '0x' + 'aa'.repeat(20), rl: true as boolean, keys: [] as string[], audience: 'everybody' as string }));
vi.mock('@/lib/security/requireWallet', () => ({ requireWallet: async () => ({ walletAddress: h.caller }) }));
vi.mock('@/lib/security/rateLimiter', async (orig) => ({
  ...(await orig<object>()),
  checkRateLimit: async (key: string) => { h.keys.push(key); return { allowed: h.rl, remaining: 0, resetAt: 0 }; },
}));
vi.mock('@/lib/privacy/visibility-server', () => ({
  audiencesFor: async (list: string[]) => new Map(list.map((a) => [a, { photo: 'everybody', bio: 'everybody', groups: h.audience }])),
  ownersWithContact: async () => new Set<string>(),
}));

const read = (p: string) => fs.readFileSync(p, 'utf8');
const code = (p: string) => read(p).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
const echo = (text: string, vars?: Record<string, string | number>) =>
  vars ? text.replace(/\{(\w+)\}/g, (_, k) => String(vars[k])) : text;

const ME = '0x' + 'e2'.repeat(20);
const A = '0x1111111111111111111111111111111111111111';
const B = '0x2222222222222222222222222222222222222222';
const C = '0x3333333333333333333333333333333333333333';
const D = '0x4444444444444444444444444444444444444444';
const policy = (over: Partial<Record<string, unknown>> = {}) => ({
  policyType: 0,
  policySet: {
    addMemberPolicy: P.Allow, removeMemberPolicy: P.Admin, addAdminPolicy: P.SuperAdmin, removeAdminPolicy: P.SuperAdmin,
    updateGroupNamePolicy: P.Allow, updateGroupDescriptionPolicy: P.Allow, updateGroupImageUrlSquarePolicy: P.Allow, updateMessageDisappearingPolicy: P.Admin,
    ...over,
  },
});

describe('109: the policy, named', () => {
  it('pins XMTP PermissionPolicy as published in @xmtp/wasm-bindings 1.6.6 (browser-sdk 5.2.0)', () => {
    expect(P).toEqual({ Allow: 0, Deny: 1, Admin: 2, SuperAdmin: 3, DoesNotExist: 4, Other: 5 });
    expect(read('package.json')).toContain('"@xmtp/browser-sdk": "5.2.0"');
  });

  it('each policy has one word; anything else is «Custom», never a guess', () => {
    expect([P.Allow, P.Admin, P.SuperAdmin, P.Deny, P.Other, P.DoesNotExist].map(whoFromPolicy)).toEqual(['everyone', 'admins', 'superAdmins', 'nobody', 'custom', 'custom']);
    expect(whoFromPolicy('Allow')).toBe('everyone');
    expect(whoFromPolicy('SuperAdmin')).toBe('superAdmins');
    expect(whoFromPolicy(undefined)).toBe('custom');
    expect(whoFromPolicy(42)).toBe('custom');
    expect(Object.keys(WHO_WORD).sort()).toEqual(['admins', 'custom', 'everyone', 'nobody', 'superAdmins']);
  });

  it('two rows: add people, and name + description + image as one; mixed metadata policies say «Custom»', () => {
    expect(permissionsView(policy())).toEqual({ addPeople: 'everyone', editInfo: 'everyone', adminsCanAll: true });
    expect(permissionsView(policy({ addMemberPolicy: P.Admin, updateGroupDescriptionPolicy: P.Admin }))).toEqual({ addPeople: 'admins', editInfo: 'custom', adminsCanAll: false });
    expect(permissionsView(policy({ updateGroupNamePolicy: P.Admin, updateGroupDescriptionPolicy: P.Admin, updateGroupImageUrlSquarePolicy: P.Admin })).editInfo).toBe('admins');
  });

  it('«Admins can always do all of this» only when no row is limited to super admins or nobody', () => {
    expect(permissionsView(policy({ addMemberPolicy: P.Admin }))!.adminsCanAll).toBe(true);
    expect(permissionsView(policy({ addMemberPolicy: P.SuperAdmin }))!.adminsCanAll).toBe(false);
    expect(permissionsView(policy({ addMemberPolicy: P.Deny }))!.adminsCanAll).toBe(false);
  });

  it('what is not a policy set reads as «could not read»', () => {
    expect(permissionsView(null)).toBeNull();
    expect(permissionsView({})).toBeNull();
    expect(permissionsView({ policySet: 3 })).toBeNull();
  });

  it('who may act, by role; an unnamed policy is never offered', () => {
    const member = { admin: false, superAdmin: false };
    const admin = { admin: true, superAdmin: false };
    const owner = { admin: false, superAdmin: true };
    expect([mayAct('everyone', member), mayAct('admins', member), mayAct('admins', admin), mayAct('admins', owner)]).toEqual([true, false, true, true]);
    expect([mayAct('superAdmins', admin), mayAct('superAdmins', owner), mayAct('nobody', owner), mayAct('custom', owner)]).toEqual([false, true, false, null]);
  });
});

describe('109: read on this device, never changed', () => {
  const fakeClient = (group: Record<string, unknown> | null) => ({ inboxId: 'me-inbox', conversations: { getConversationById: async () => group } });

  it('reads permissions() and your role, and never calls updatePermission', async () => {
    const updatePermission = vi.fn();
    const group = {
      permissions: async () => policy({ addMemberPolicy: P.Admin }),
      isAdmin: async (id: string) => id === 'me-inbox',
      isSuperAdmin: async () => false,
      updatePermission,
    };
    const r = await readGroupPermissions(fakeClient(group) as never, 'a'.repeat(32));
    expect(r).toEqual({ permissions: policy({ addMemberPolicy: P.Admin }), admin: true, superAdmin: false });
    expect(updatePermission).not.toHaveBeenCalled();
  });

  it('no group, an engine without permissions() or an error: null, and the sheet says so', async () => {
    expect(await readGroupPermissions(fakeClient(null) as never, 'b'.repeat(32))).toBeNull();
    expect(await readGroupPermissions(fakeClient({ members: async () => [] }) as never, 'c'.repeat(32))).toBeNull();
    expect(await readGroupPermissions(fakeClient({ permissions: async () => { throw new Error('x'); } }) as never, 'd'.repeat(32))).toBeNull();
  });

  it('a role that cannot be read counts as a plain member', async () => {
    const group = { permissions: async () => policy(), isAdmin: async () => { throw new Error('x'); } };
    expect(await readGroupPermissions(fakeClient(group) as never, 'e'.repeat(32))).toMatchObject({ admin: false, superAdmin: false });
  });

  it('no file of this wave changes a policy', () => {
    for (const f of ['lib/chat/group-manage.ts', 'lib/chat/group-manage-client.ts', 'lib/xmtp/groups.ts', 'components/chat/group/GroupPermissionsView.tsx', 'components/chat/ContactInfoPanel.tsx']) {
      expect(code(f), f).not.toMatch(/updatePermission\s*\(/);
    }
  });
});

describe('108: who you can add', () => {
  const contacts = [
    { peerAddress: A, name: 'Ana' },
    { peerAddress: B.toUpperCase().replace('0X', '0x'), name: 'Bruno' },
    { peerAddress: C, name: 'Clara' },
    { peerAddress: ME, name: 'Yo' },
    { peerAddress: 'group-xyz', name: 'A group' },
    { peerAddress: C, name: 'Clara again' },
  ];
  const roster = { count: 3, others: [A] };

  it('your contacts without you, without the members, without what is not an address, once each', () => {
    expect(addableContacts(contacts, roster, ME, '', () => null).map((c) => c.peerAddress.toLowerCase())).toEqual([B, C]);
  });

  it('the field filters on this device, as «New chat» does', () => {
    expect(addableContacts(contacts, roster, ME, 'clar', () => null).map((c) => c.name)).toEqual(['Clara']);
    expect(addableContacts(contacts, null, ME, '', () => null)).toHaveLength(3);
  });

  it('the button says how many', () => {
    expect(addButtonLabel(1, echo)).toBe('Add 1 person');
    expect(addButtonLabel(4, echo)).toBe('Add 4 people');
  });
});

describe('108: adding, one person at a time', () => {
  const api = (o: Partial<Record<'refuse' | 'unknown' | 'throwCheck' | 'failAdd' | 'missing', string[]>> = {}) => {
    const added: string[] = [];
    const m: Pick<GroupManage, 'checkInvite' | 'addMember' | 'readMembers'> = {
      checkInvite: vi.fn(async (a: string) => {
        if (o.throwCheck?.includes(a)) throw new Error('network');
        return o.refuse?.includes(a) ? 'refused' : o.unknown?.includes(a) ? 'unknown' : 'allowed';
      }),
      addMember: vi.fn(async (a: string) => { if (o.failAdd?.includes(a)) throw new Error('not on XMTP'); added.push(a); }),
      readMembers: vi.fn(async () => added.filter((a) => !o.missing?.includes(a))),
    };
    return m;
  };

  it('privacy «no» or no answer: XMTP is never asked for that person', async () => {
    const m = api({ refuse: [A], unknown: [B], throwCheck: [C] });
    const out = await addPeople([A, B, C], m);
    expect(m.addMember).not.toHaveBeenCalled();
    expect(m.readMembers).not.toHaveBeenCalled();
    expect(out).toEqual({ added: [], refused: [A], unchecked: [B, C], failed: [], pending: [] });
  });

  it('one failure does not stop the others; «added» is what the member list shows', async () => {
    const m = api({ failAdd: [B], missing: [D] });
    const out = await addPeople([A, B, C, D], m);
    expect(m.addMember).toHaveBeenCalledTimes(4);
    expect(out).toEqual({ added: [A, C], refused: [], unchecked: [], failed: [B], pending: [D] });
  });

  it('the member list cannot be read: nobody is called «added»', async () => {
    const m = { ...api(), readMembers: vi.fn(async () => null) };
    expect(await addPeople([A], m)).toMatchObject({ added: [], pending: [A] });
  });

  it('a person chosen twice or written in capitals is asked once; what is not an address is skipped', async () => {
    const m = api();
    await addPeople([A, A.toUpperCase().replace('0X', '0x'), 'nope', ''], m);
    expect(m.checkInvite).toHaveBeenCalledTimes(1);
    expect(m.addMember).toHaveBeenCalledWith(A);
  });

  it('the server answer: only a clear true adds; 429, 503 or a strange body never do', async () => {
    expect(inviteAnswerFrom(200, { allowed: true })).toBe('allowed');
    expect(inviteAnswerFrom(200, { allowed: false })).toBe('refused');
    expect(inviteAnswerFrom(200, { allowed: 'yes' })).toBe('unknown');
    expect(inviteAnswerFrom(429, { error: 'x' })).toBe('unknown');
    expect(inviteAnswerFrom(503, null)).toBe('unknown');
    const fetchOk = vi.fn(async () => new Response(JSON.stringify({ allowed: false }), { status: 200 }));
    expect(await checkGroupInvite(A.toUpperCase().replace('0X', '0x'), fetchOk as never)).toBe('refused');
    expect((fetchOk.mock.calls[0] as unknown as [string])[0]).toBe(`/api/user/privacy/invite?address=${A}`);
    expect(await checkGroupInvite(A, (async () => { throw new Error('offline'); }) as never)).toBe('unknown');
  });
});

describe('108: the invite check, with a rate limit', () => {
  beforeEach(() => { h.rl = true; h.keys = []; h.audience = 'everybody'; });
  const call = async (address: string, headers: Record<string, string> = {}) => {
    const { GET } = await import('@/app/api/user/privacy/invite/route');
    const res = await GET(new Request(`http://x/api/user/privacy/invite?address=${address}`, { headers }) as never);
    return { status: res.status, body: await res.json() };
  };

  it('answers yes or no for this caller only', async () => {
    expect(await call(A)).toEqual({ status: 200, body: { allowed: true, audience: 'everybody' } });
    h.audience = 'nobody';
    expect(await call(A)).toEqual({ status: 200, body: { allowed: false, audience: 'nobody' } });
  });

  it('keys the limit on the signed-in wallet and the network, never on an address header', async () => {
    await call(A, { 'x-wallet-address': B, 'x-web3-address': B });
    expect(h.keys[0]).toBe(`w:${h.caller}`);
    expect(h.keys[1]).toMatch(/^ip:/);
    expect(h.keys.join(' ')).not.toContain(B);
  });

  it('past the limit: 429, and nothing about the other person', async () => {
    h.rl = false;
    const r = await call(A);
    expect(r.status).toBe(429);
    expect(r.body).not.toHaveProperty('allowed');
    expect(r.body).not.toHaveProperty('audience');
  });

  it('the route reads the caller with requireWallet and the network with getClientIP', () => {
    const src = code('app/api/user/privacy/invite/route.ts');
    expect(src).toMatch(/const auth = await requireWallet\(req\);[\s\S]*getClientIP\(req\)[\s\S]*checkRateLimit\(key, limit\)[\s\S]*const target/);
    expect(src).not.toMatch(/x-forwarded-for|x-wallet-address|x-web3-address/i);
  });
});

describe('108 and 109: the screens', () => {
  const manage: GroupManage = {
    contacts: [{ peerAddress: A, name: 'Ana' }, { peerAddress: C, name: 'Clara' }, { peerAddress: D, name: 'Ein sehr langer Name für den Test, Gesellschaft mbH' }],
    readPermissions: async () => ({ permissions: policy(), admin: false, superAdmin: false }),
    checkInvite: async () => 'allowed',
    addMember: async () => undefined,
    readMembers: async () => [A],
  };

  it('«Add people» lists who is not in the group, says the earlier messages stay out, and starts off', () => {
    const html = renderToStaticMarkup(React.createElement(AddPeopleView, { groupName: 'Cena de los jueves', roster: { count: 2, others: [A] }, self: ME, manage, verifiedName: () => null, onClose: () => undefined }));
    expect(html).toContain('Clara');
    expect(html).toContain('Ein sehr langer Name');
    expect(html).not.toContain('>Ana<');
    expect(html).toContain('The people you add will see the messages from now on, not the earlier ones.');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Add people<\/button>/);
  });

  it('«Permissions» opens on this device, reading, and always says it does not change the rules', () => {
    const html = renderToStaticMarkup(React.createElement(GroupPermissionsView, { groupName: 'Cena de los jueves', read: manage.readPermissions }));
    expect(html).toContain('data-phase="loading"');
    expect(html).toContain('XMTP enforces these rules in every app. Ledger Chat shows them and does not change them.');
  });

  it('no «Send messages» or «Send files»: XMTP has no such permission', () => {
    for (const f of ['components/chat/group/GroupPermissionsView.tsx', 'lib/chat/group-manage.ts']) {
      expect(code(f), f).not.toMatch(/Send messages|Send files/);
    }
    expect(read('docs/design/canvas/gen/s2.py')).not.toMatch(/M\(109[^\n]*Enviar mensajes/);
  });

  it('the info offers «Add people» only when the policy lets you, and «Permissions» for every group with a client', () => {
    const sheet = code('components/chat/ContactInfoPanel.tsx');
    expect(sheet).toContain('mayAct(groupView.addPeople, groupPerm) === true');
    expect(sheet).toMatch(/\{manage && canAdd && <Row[^\n]*tr\("Add people"\)/);
    expect(sheet).toMatch(/\{manage && <Row[^\n]*tr\("Permissions"\)/);
    const v2 = code('components/terminal/LedgerChatV2.tsx');
    expect(v2).toContain('return groupManageFor(client, id, localContacts, reread);');
    expect(v2).toContain('manage: activeGroupManage');
  });

  it('every visible text goes through tr() and is in the four dictionaries', () => {
    const files = ['components/chat/group/GroupPermissionsView.tsx', 'components/chat/group/AddPeopleView.tsx'];
    const keys = new Set<string>();
    for (const f of files) for (const m of code(f).matchAll(/tr\((['"])((?:(?!\1).)+)\1/g)) keys.add(m[2]);
    for (const w of Object.values(WHO_WORD)) keys.add(w);
    for (const w of ['Added', 'Sent. Not in the member list yet', 'Their privacy settings do not allow it', 'Could not check their privacy settings. Not added', 'Not added', 'Add 1 person', 'Add {count} people', 'From your contacts', "Who can add people and change the group's details"]) keys.add(w);
    expect(keys.size).toBeGreaterThan(20);
    for (const lang of ['es', 'de', 'ru', 'zh']) {
      const dict = JSON.parse(read(`lib/i18n/messages/${lang}.json`));
      for (const k of keys) expect(dict[k], `${lang}: ${k}`).toBeTruthy();
    }
  });

  it('nothing depends on hover, pulses or uses the legacy green', () => {
    for (const f of ['components/chat/group/GroupPermissionsView.tsx', 'components/chat/group/AddPeopleView.tsx', 'lib/chat/group-manage.ts']) {
      expect(code(f), f).not.toMatch(/group-hover:|hover:|animate-pulse|animate-ping|#25D366/i);
    }
  });

  it('the harness shows both at /chat?e2e=group&view=permissions and &view=add, and the screenshots take them', () => {
    const hs = read('components/chat/e2e/GroupHarness.tsx');
    expect(hs).toContain("view === 'permissions'");
    expect(hs).toContain("view === 'add'");
    const shots = read('scripts/ui/screenshots.mjs');
    expect(shots).toContain("['harness-group-permissions', '/chat?e2e=group&view=permissions']");
    expect(shots).toContain("['harness-group-add', '/chat?e2e=group&view=add']");
  });
});
