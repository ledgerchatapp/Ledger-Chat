/**
 * lib/communities/ownership.ts — design 139, handing the ownership of a community to someone else (wave 108, 27 Dec 2026).
 *
 * Ficha docs/plan/fichas/139-transferir-la-propiedad.md, approved by the operator's delegation in its narrowest form
 * (docs/plan/DECISIONES_2026-12-27.md):
 *   - only the owner transfers, only to an admin of the same community, never to themselves;
 *   - the owner types the community's name to confirm (no passkey: passkey.ts is not touched);
 *   - the change is written to the moderation log the operator reads (app/api/operator/actions);
 *   - in a public community the new owner needs a verified account (User.isZkVerified, lib/communities/identity.ts).
 * Whoever transfers becomes an admin, so they can then leave like any other admin.
 *
 * The server applies transferRefusal (app/api/chat/communities/[id]/owner/route.ts); the screen uses the same rules to
 * offer only the people the server would accept (components/communities/CommunityTransfer.tsx).
 *
 * Encrypted communities: each channel is an XMTP group whose super admin is whoever made it. Before the server changes
 * the owner, the owner's app makes the new owner a super admin of every channel group the owner runs, and removes nobody.
 * If one of those groups cannot be reached or prepared, the server is not asked, so the server and the groups never
 * disagree about who runs the channels the owner made.
 */
import type { CommunityRole } from './roles';

/** The action written to the moderation log (ModerationAction.action). */
export const OWNER_TRANSFER_ACTION = 'community_owner_transfer';

export type TransferRefusal = 'NOT_OWNER' | 'SELF' | 'NOT_ADMIN' | 'NOT_VERIFIED';

/** What the server answers for each refusal, in English (lib/i18n/server-words.ts shows it in the reader's language). */
export const TRANSFER_REFUSAL: Record<TransferRefusal, { status: number; error: string }> = {
  NOT_OWNER: { status: 403, error: 'Only the owner can transfer this community.' },
  SELF: { status: 400, error: 'You already own this community.' },
  NOT_ADMIN: { status: 400, error: 'Only an admin of this community can become its owner.' },
  NOT_VERIFIED: { status: 403, error: 'In a public community, the new owner needs a verified account.' },
};

/**
 * The rule, in the order the server checks it: the caller owns this community; the new owner is someone else; they are an
 * admin of this community (not a moderator or a member: that would jump the order of roles in roles.ts); in a public
 * community their account is verified. Null when the transfer may go ahead.
 */
export function transferRefusal(o: {
  callerRole: CommunityRole | null;
  caller: string;
  to: string;
  toRole: CommunityRole | null;
  isPrivate: boolean;
  toVerified: boolean;
}): TransferRefusal | null {
  if (o.callerRole !== 'OWNER') return 'NOT_OWNER';
  const caller = String(o.caller || '').toLowerCase(), to = String(o.to || '').toLowerCase();
  if (!to || to === caller) return 'SELF';
  if (o.toRole !== 'ADMIN') return 'NOT_ADMIN';
  if (!o.isPrivate && !o.toVerified) return 'NOT_VERIFIED';
  return null;
}

export interface TransferMember { walletAddress?: string | null; role?: string | null; isZkVerified?: boolean | null }

/**
 * The people the screen lists: the admins of the community, each once, never the owner. `allowed` is false for an admin the
 * server would refuse (a public community and an account that is not verified), so the screen says why instead of offering them.
 */
export function transferCandidates<T extends TransferMember>(members: readonly T[], owner: string, isPrivate: boolean): { member: T; address: string; allowed: boolean }[] {
  const o = String(owner || '').toLowerCase();
  const seen = new Set<string>();
  const out: { member: T; address: string; allowed: boolean }[] = [];
  for (const m of members) {
    const a = String(m?.walletAddress || '').toLowerCase();
    if (!a || a === o || seen.has(a) || m?.role !== 'ADMIN') continue;
    seen.add(a);
    out.push({ member: m, address: a, allowed: isPrivate || m.isZkVerified === true });
  }
  return out;
}

/** The name typed to confirm matches the community's: trimmed, exact (the same check as deleting it). */
export function nameMatches(typed: string, name: string): boolean {
  const n = String(name || '').trim();
  return n.length > 0 && String(typed || '').trim() === n;
}

/** The inboxes in a group's member list that this address opens (as inboxesOf in own-channel.ts, without its imports). */
function inboxesFor(members: readonly any[], address: string): string[] {
  const a = address.toLowerCase();
  return members
    .filter((m) => m?.inboxId && (m.accountIdentifiers ?? []).some((i: any) => String(i?.identifier ?? '').toLowerCase() === a))
    .map((m) => String(m.inboxId));
}

export interface ChannelRef { id?: string | null; name?: string | null; xmtpGroupId?: string | null }
export type PrepareResult = { ok: true; prepared: number; skipped: number } | { ok: false; channel: string };

/**
 * The owner's app, before asking the server: in every channel group this device's inbox is super admin of, the new owner's
 * inboxes become super admins too. Groups someone else runs (a channel an admin made) are skipped: their super admin already
 * makes the community's admins XMTP admins (grantAdmins in mls.ts), and the new owner is one of them. Nobody is removed.
 *
 * Stops at the first channel that cannot be read, where the new owner is not in the group yet, or where the group refuses.
 */
export async function prepareChannelsForOwner(
  channels: readonly ChannelRef[],
  to: string,
  deps: { selfInbox: string; resolveGroup: (groupId: string) => Promise<any | null>; serial?: <T>(groupId: string, task: () => Promise<T>) => Promise<T> },
): Promise<PrepareResult> {
  const serial = deps.serial ?? (<T,>(_g: string, task: () => Promise<T>) => task());
  let prepared = 0, skipped = 0;
  for (const ch of channels) {
    const gid = String(ch?.xmtpGroupId || '');
    if (!gid) continue;
    const channel = String(ch?.name || gid);
    if (!deps.selfInbox) return { ok: false, channel };
    const group = await deps.resolveGroup(gid).catch(() => null);
    if (!group || typeof group.isSuperAdmin !== 'function' || typeof group.addSuperAdmin !== 'function') return { ok: false, channel };
    const step = await serial(gid, async (): Promise<'prepared' | 'skipped' | 'failed'> => {
      if ((await group.isSuperAdmin(deps.selfInbox)) !== true) return 'skipped';
      const inboxes = inboxesFor((await group.members?.()) ?? [], to);
      if (!inboxes.length) return 'failed';
      for (const inbox of inboxes) if ((await group.isSuperAdmin(inbox)) !== true) await group.addSuperAdmin(inbox);
      return 'prepared';
    }).catch(() => 'failed' as const);
    if (step === 'failed') return { ok: false, channel };
    if (step === 'prepared') prepared++;
    else skipped++;
  }
  return { ok: true, prepared, skipped };
}
