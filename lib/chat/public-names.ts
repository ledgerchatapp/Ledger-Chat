/**
 * lib/chat/public-names.ts (server only): the names of several accounts at once, by the rule of
 * lib/chat/public-name.ts. For routes that answer to a signed-in person. A lookup that fails leaves
 * out that part and never invents a name: the screen shows the shortened wallet.
 */
import * as prismaModule from '@/lib/prisma';
import { verifiedNames } from '@/lib/personhood/store';
import { publicName } from './public-name';

const ADDRESS = /^0x[0-9a-f]{40}$/;
const VERIFIED_BATCH = 200;

type NameRow = { walletAddress: string; displayName?: string | null; chatName?: string | null };
type Db = {
  user: { findMany(a: unknown): Promise<NameRow[]> };
  chatUsername?: { findMany(a: unknown): Promise<Array<{ walletAddress: string; username: string }>> };
};

/** The copy for reading when there is one. */
function readDb(): Db {
  const m = prismaModule as { prisma: unknown; prismaRead?: unknown };
  return (Object.prototype.hasOwnProperty.call(prismaModule, 'prismaRead') ? m.prismaRead ?? m.prisma : m.prisma) as Db;
}

/** lowercase wallet -> @username without "@", for the wallets that have one. */
export async function usernamesOf(wallets: readonly string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const db = readDb();
  if (!wallets.length || !db.chatUsername) return out;
  try {
    for (const r of await db.chatUsername.findMany({ where: { walletAddress: { in: [...wallets] } }, select: { walletAddress: true, username: true } })) {
      out.set(String(r.walletAddress).toLowerCase(), r.username);
    }
  } catch { /* no usernames: the next part of the rule */ }
  return out;
}

/** lowercase wallet -> name of their document, for verified accounts whose name is kept. */
export async function verifiedOf(wallets: readonly string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  try {
    for (let i = 0; i < wallets.length; i += VERIFIED_BATCH) {
      for (const [w, n] of Object.entries(await verifiedNames(wallets.slice(i, i + VERIFIED_BATCH)))) if (n) out.set(w.toLowerCase(), n);
    }
  } catch { /* unknown: the name they wrote */ }
  return out;
}

/**
 * lowercase wallet -> the name everybody sees, for the wallets that have one. `known`: rows already
 * read by the caller, so the User table is not asked twice.
 */
export async function publicNames(addresses: ReadonlyArray<string | null | undefined>, known?: readonly NameRow[]): Promise<Map<string, string>> {
  const wanted = [...new Set(addresses.map((a) => String(a ?? '').toLowerCase()).filter((a) => ADDRESS.test(a)))];
  const out = new Map<string, string>();
  if (!wanted.length) return out;
  const db = readDb();
  const rows = known ?? await db.user.findMany({ where: { walletAddress: { in: wanted } }, select: { walletAddress: true, displayName: true, chatName: true } }).catch(() => []);
  const byWallet = new Map(rows.map((r) => [String(r.walletAddress).toLowerCase(), r]));
  const verified = await verifiedOf(wanted);
  // The @username is only read for people with no name of their own.
  const nameless = wanted.filter((a) => !publicName({ verified: verified.get(a), displayName: byWallet.get(a)?.displayName }));
  const usernames = await usernamesOf(nameless);
  for (const a of wanted) {
    const r = byWallet.get(a);
    const name = publicName({ verified: verified.get(a), displayName: r?.displayName, username: usernames.get(a), chatName: r?.chatName });
    if (name) out.set(a, name);
  }
  return out;
}
