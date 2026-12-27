/**
 * Designs 108 (add people to a group) and 109 (the group's permissions), 27 Dec 2026, approved by
 * the operator's delegation (docs/plan/DECISIONES_2026-12-27.md): groups keep today's policy
 * (XMTP `Default`), there is no cap of our own, and the permissions are shown, never changed.
 *
 * Pure: no SDK import, so the screens, the harness and the tests share the same rules. The XMTP
 * side lives in lib/xmtp/groups.ts (readGroupPermissions, addGroupMember, readGroupRoster) and the
 * glue in lib/chat/group-manage-client.ts.
 *
 *   permissionsView   what the group's policy lets every member do, from `group.permissions()`
 *   mayAct            whether you, with your role in the group, may do it
 *   addableContacts   your saved contacts that are not you and not in the group yet
 *   addPeople         one person at a time: the invite privacy check first, then XMTP, then a
 *                     summary of what really happened
 */
import type { SavedContact } from '@/lib/chat/contacts-list';
import type { GroupRoster } from '@/lib/chat/group-roster';
import { filterNewChatContacts, type NewChatContact } from '@/lib/chat/new-chat';

/**
 * XMTP's `PermissionPolicy`, as published in @xmtp/wasm-bindings 1.6.6 (the one @xmtp/browser-sdk
 * 5.2.0 uses): Allow 0, Deny 1, Admin 2, SuperAdmin 3, DoesNotExist 4, Other 5. Pinned by a test.
 */
export const PERMISSION_POLICY = { Allow: 0, Deny: 1, Admin: 2, SuperAdmin: 3, DoesNotExist: 4, Other: 5 } as const;

/** Who may do one thing in the group. `custom` is a policy this app does not name (Other, DoesNotExist, unknown). */
export type GroupWho = 'everyone' | 'admins' | 'superAdmins' | 'nobody' | 'custom';

/** What XMTP gives for the policy set: numbers today; names are accepted in case a later SDK sends them. */
export function whoFromPolicy(p: unknown): GroupWho {
  const v = typeof p === 'string' ? p.trim().toLowerCase() : p;
  if (v === PERMISSION_POLICY.Allow || v === 'allow') return 'everyone';
  if (v === PERMISSION_POLICY.Admin || v === 'admin') return 'admins';
  if (v === PERMISSION_POLICY.SuperAdmin || v === 'superadmin' || v === 'super_admin') return 'superAdmins';
  if (v === PERMISSION_POLICY.Deny || v === 'deny') return 'nobody';
  return 'custom';
}

/** What lib/xmtp/groups.ts reads for this device: the policy and your role in the group. */
export interface GroupPermissionsRead {
  /** `group.permissions()` as the SDK returns it ({ policyType, policySet }). */
  permissions: unknown;
  admin: boolean;
  superAdmin: boolean;
}

export interface GroupPermissionsView {
  /** Add people (`addMemberPolicy`). */
  addPeople: GroupWho;
  /** Change the name, the description and the image: three policies shown as one row; `custom` when they differ. */
  editInfo: GroupWho;
  /** «Admins can always do all of this» is true only when no row is limited to super admins or to nobody. */
  adminsCanAll: boolean;
}

/** null when the answer is not a policy set at all: the sheet then says it could not read it. */
export function permissionsView(raw: unknown): GroupPermissionsView | null {
  const set = raw && typeof raw === 'object' ? (raw as { policySet?: unknown }).policySet : undefined;
  if (!set || typeof set !== 'object') return null;
  const s = set as Record<string, unknown>;
  const addPeople = whoFromPolicy(s.addMemberPolicy);
  const info = [s.updateGroupNamePolicy, s.updateGroupDescriptionPolicy, s.updateGroupImageUrlSquarePolicy].map(whoFromPolicy);
  const editInfo = info.every((w) => w === info[0]) ? info[0] : 'custom';
  const open = (w: GroupWho) => w === 'everyone' || w === 'admins';
  return { addPeople, editInfo, adminsCanAll: open(addPeople) && open(editInfo) };
}

/** May you do it? null when the policy is one this app does not name: the action is then not offered. */
export function mayAct(who: GroupWho, role: { admin: boolean; superAdmin: boolean }): boolean | null {
  if (who === 'everyone') return true;
  if (who === 'admins') return role.admin || role.superAdmin;
  if (who === 'superAdmins') return role.superAdmin;
  if (who === 'nobody') return false;
  return null;
}

/** The word for each answer, as the English key of the dictionaries. */
export const WHO_WORD: Record<GroupWho, string> = {
  everyone: 'Yes',
  admins: 'Admins only',
  superAdmins: 'Super admins only',
  nobody: 'Nobody',
  custom: 'Custom',
};

const ADDR = /^0x[0-9a-f]{40}$/;

/**
 * Who you can choose in «Add people»: your saved contacts (filtered and sorted as «New chat» does),
 * without you, without anyone already in the group and without anything that is not a wallet address.
 */
export function addableContacts(
  contacts: readonly SavedContact[],
  roster: GroupRoster | null | undefined,
  self: string,
  query: string,
  verifiedName: (address: string) => string | null | undefined,
): NewChatContact[] {
  const me = String(self || '').toLowerCase();
  const inside = new Set((roster?.others ?? []).map((a) => a.toLowerCase()));
  return filterNewChatContacts(contacts, query, verifiedName).filter((c) => {
    const a = c.peerAddress.toLowerCase();
    return ADDR.test(a) && a !== me && !inside.has(a);
  });
}

/** The answer of /api/user/privacy/invite for one person. `unknown` (no answer, an error, 429) never adds anyone. */
export type InviteAnswer = 'allowed' | 'refused' | 'unknown';

export function inviteAnswerFrom(status: number, body: unknown): InviteAnswer {
  if (status !== 200 || !body || typeof body !== 'object') return 'unknown';
  const allowed = (body as { allowed?: unknown }).allowed;
  return allowed === true ? 'allowed' : allowed === false ? 'refused' : 'unknown';
}

/** What a group's screens need to add people and show the permissions. LedgerChatV2 and the harness build it. */
export interface GroupManage {
  contacts: readonly SavedContact[];
  readPermissions: () => Promise<GroupPermissionsRead | null>;
  checkInvite: (address: string) => Promise<InviteAnswer>;
  addMember: (address: string) => Promise<void>;
  /** The member list after adding, lower-case addresses of the others; null when it cannot tell. */
  readMembers: () => Promise<string[] | null>;
  /** Called once people were added, so the conversation reads its roster again. */
  onChanged?: () => void;
}

export interface AddSummary {
  /** In the member list afterwards. */
  added: string[];
  /** Their privacy setting does not let you add them: XMTP was never asked. */
  refused: string[];
  /** Their privacy setting could not be read: not added. */
  unchecked: string[];
  /** XMTP said no or failed (no XMTP account yet, the network). */
  failed: string[];
  /** XMTP took it, but the member list does not show them yet. */
  pending: string[];
}

/**
 * Adds the chosen people one at a time. Nobody is added without a clear «yes» from their privacy
 * setting; one failure does not stop the others; «added» is only what the member list shows.
 */
export async function addPeople(addresses: readonly string[], api: Pick<GroupManage, 'checkInvite' | 'addMember' | 'readMembers'>): Promise<AddSummary> {
  const out: AddSummary = { added: [], refused: [], unchecked: [], failed: [], pending: [] };
  const seen = new Set<string>();
  const tried: string[] = [];
  for (const raw of addresses) {
    const a = String(raw || '').toLowerCase();
    if (!ADDR.test(a) || seen.has(a)) continue;
    seen.add(a);
    let answer: InviteAnswer = 'unknown';
    try { answer = await api.checkInvite(a); } catch { answer = 'unknown'; }
    if (answer === 'refused') { out.refused.push(a); continue; }
    if (answer !== 'allowed') { out.unchecked.push(a); continue; }
    try {
      await api.addMember(a);
      tried.push(a);
    } catch {
      out.failed.push(a);
    }
  }
  if (tried.length) {
    let members: string[] | null = null;
    try { members = await api.readMembers(); } catch { members = null; }
    const inside = new Set((members ?? []).map((m) => m.toLowerCase()));
    for (const a of tried) (inside.has(a) ? out.added : out.pending).push(a);
  }
  return out;
}

/** «Add 1 person» / «Add N people»: the button says how many will be asked. */
export function addButtonLabel(n: number, tr: (text: string, vars?: Record<string, string | number>) => string): string {
  return n === 1 ? tr('Add 1 person') : tr('Add {count} people', { count: n });
}
