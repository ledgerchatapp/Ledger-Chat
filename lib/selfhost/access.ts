/**
 * lib/selfhost/access.ts (server only): who may open an account on a server that is not ledgerchat.org (lib/site/self-host.ts).
 *
 * By invitation, unless whoever runs it writes SELF_HOST_ACCESS=open. Who already has an account comes in, unless it was closed with
 * `./ledgerchat members remove` (the suspensions of lib/moderation). An invitation is taken when the account opens, and not when the
 * link does: the preview of a link in another chat does not use it up. The same person can try again with the same one. If the database
 * or Redis do not answer, nobody comes in.
 */
import 'server-only';
import { prisma } from '@/lib/prisma';
import { findSuspensionForWallet } from '@/lib/moderation/store';
import { getRedisClient } from '@/lib/redis';
import { selfHost } from '@/lib/site/self-host';

const { openInvite } = require('./invite-code.js') as {
  openInvite: (code: unknown, key: string | undefined, now?: number) => { ok: true; id: string; ends: number; people: number } | { ok: false; why: 'bad' | 'expired' };
};

/** HttpOnly, for a day: the time to make a passkey and come back. */
export const SERVER_INVITE_COOKIE = 'hl_server_invite';
export const SERVER_INVITE_TTL_S = 86_400;

export const byInvitation = (access: string | undefined = process.env.SELF_HOST_ACCESS): boolean => selfHost() !== null && access !== 'open';

export const readInvite = (code: unknown, now?: number) => openInvite(code, process.env.SELF_HOST_INVITE_KEY, now);

type Refusal = { ok: false; status: 403 | 503; detail: string; error: string };
const refuse = (status: 403 | 503, detail: string, error: string): Refusal => ({ ok: false, status, detail, error });
/** English, and translated on the screen (lib/i18n/server-words.ts). */
export const NEEDED = refuse(403, 'server_invite', 'This server is by invitation. Ask whoever runs it for a link and open it on this device.');
export const EXPIRED = refuse(403, 'server_invite', 'This invitation has ended. Ask for a new one.');
export const USED = refuse(403, 'server_invite', 'This invitation was already used. Ask for a new one.');
export const CLOSED = refuse(403, 'server_closed', 'Whoever runs this server has closed this account.');
const DOWN = refuse(503, 'server_invite_unavailable', 'This server cannot check invitations right now. Try again in a minute.');

/**
 * Whether whoever runs this server has closed this account, asked of the database. Ending its sessions is not enough by itself: that is read
 * from Redis, and in the moment after a start, before Redis answers, a session that was ended counts as good (lib/security/sessionRevocation.ts).
 */
export async function closedHere(wallet: string): Promise<Refusal | null> {
  if (!selfHost()) return null;
  try { return (await findSuspensionForWallet(wallet)) ? CLOSED : null; } catch { return DOWN; }
}

/** Whether this wallet, which has just signed, may have a session here. Takes one place of the invitation if the account is new. */
export async function mayEnter(wallet: string, code: string | undefined, now: number = Date.now()): Promise<{ ok: true } | Refusal> {
  if (!selfHost()) return { ok: true };
  try {
    if (await findSuspensionForWallet(wallet)) return CLOSED;
    if (!byInvitation()) return { ok: true };
    if (await prisma.user.findUnique({ where: { walletAddress: wallet }, select: { id: true } })) return { ok: true };
    if (!code) return NEEDED;
    const invite = readInvite(code, now);
    if (!invite.ok) return invite.why === 'expired' ? EXPIRED : NEEDED;
    const redis = await getRedisClient();
    const left = Math.max(1, invite.ends - Math.floor(now / 1000));
    for (let place = 0; place < invite.people; place++) {
      const key = `selfhost:invite:${invite.id}:${place}`;
      if (await redis.set(key, wallet, 'EX', left, 'NX')) return { ok: true };
      if ((await redis.get(key)) === wallet) return { ok: true };
    }
    return USED;
  } catch {
    return DOWN;
  }
}
