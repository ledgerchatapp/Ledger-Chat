/**
 * lib/communities/member-names.ts
 *
 * The Ledger Chat name of each wallet, for community posts and member lists, so people in a group
 * can tell who wrote what. The rule is the one of the whole app (lib/chat/public-name.ts): the name
 * the person wrote in Settings first, and the handle of the old onboarding only when there is none.
 * Until 29 Dec 2026 the handle went first here, so a new name never showed in communities.
 * Wallets with neither get no entry: the screen shows the shortened wallet instead.
 *
 * These are the same names /api/chat/users/search already returns to any signed-in person, so a
 * community member learns nothing new about another member from them.
 */

import { prisma } from '@/lib/prisma';
import { publicName } from '@/lib/chat/public-name';
import { usernamesOf } from '@/lib/chat/public-names';

const ADDRESS = /^0x[0-9a-f]{40}$/;

/** A name fit to show: trimmed, one line, at most 40 characters, never the default name. */
export function cleanName(chatName?: string | null, displayName?: string | null): string | null {
  return publicName({ displayName, chatName });
}

/** lowercase wallet -> name, for the wallets that have one. Never throws: no names is a valid answer. */
export async function memberNames(addresses: Array<string | null | undefined>): Promise<Map<string, string>> {
  const wanted = Array.from(new Set(addresses.map((a) => String(a ?? '').toLowerCase()).filter((a) => ADDRESS.test(a)))).slice(0, 500);
  const out = new Map<string, string>();
  if (!wanted.length) return out;
  let users: Array<{ walletAddress: string; chatName?: string | null; displayName?: string | null }> = [];
  try {
    users = await (prisma as any).user.findMany({
      where: { walletAddress: { in: wanted } },
      select: { walletAddress: true, chatName: true, displayName: true },
    });
  } catch {
    return out;
  }
  const nameless = users.filter((u) => !publicName({ displayName: u.displayName })).map((u) => String(u.walletAddress).toLowerCase());
  const usernames = await usernamesOf(nameless);
  for (const u of users) {
    const a = String(u.walletAddress).toLowerCase();
    const name = publicName({ displayName: u.displayName, username: usernames.get(a), chatName: u.chatName });
    if (name) out.set(a, name);
  }
  return out;
}
