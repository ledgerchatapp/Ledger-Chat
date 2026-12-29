/**
 * lib/notifications/contact-accepted.ts (server only): "<name> accepted your contact request", written
 * once, and read with the name that person has now (29 Dec 2026).
 *
 * The name used to be frozen in the text of the notification, and it was "Ledger User" for anybody
 * without an old handle. The address is in actionUrl, so the name is put again each time it is read.
 */
import { prisma } from '@/lib/prisma';
import { publicNames } from '@/lib/chat/public-names';
import { shortWallet } from '@/lib/chat/public-name';
import { safeRedisDel } from '@/lib/redis/client';
import { inboxCacheKey, peerOfAction, type InboxItem } from './inbox';

export const CONTACT_ACCEPTED = 'CONTACT_ACCEPTED';
const acceptedMessage = (name: string) => `${name} accepted your contact request. You can now message each other.`;

/** Tells whoever asked. Never throws: the acceptance is already saved, and the list says it too. */
export async function notifyAccepted({ requester, accepter }: { requester: string; accepter: string }): Promise<void> {
  try {
    const user = await prisma.user.findFirst({ where: { walletAddress: requester }, select: { id: true } });
    if (!user) return;
    const name = (await publicNames([accepter])).get(accepter) ?? shortWallet(accepter);
    await prisma.notification.create({
      data: {
        userId: user.id,
        title: 'Contact Request Accepted',
        message: acceptedMessage(name),
        type: CONTACT_ACCEPTED,
        // The bell's panel opens this chat when the notification is touched (lib/notifications/inbox.ts).
        actionUrl: `/chat?peer=${accepter}`,
        read: false,
      },
    });
    await safeRedisDel(inboxCacheKey(requester));
  } catch (err) {
    console.warn('[ChatContactRequest] acceptance not notified:', (err as Error)?.message);
  }
}

/** The same notifications with the names those people have today. */
export async function withCurrentNames(items: InboxItem[]): Promise<InboxItem[]> {
  const peerOf = (n: InboxItem) => (n.type === CONTACT_ACCEPTED ? peerOfAction(n.actionUrl) : null);
  const peers = items.map(peerOf).filter((a): a is string => !!a);
  if (!peers.length) return items;
  const names = await publicNames(peers).catch(() => new Map<string, string>());
  return items.map((n) => {
    const peer = peerOf(n);
    return peer ? { ...n, message: acceptedMessage(names.get(peer) ?? shortWallet(peer)) } : n;
  });
}
