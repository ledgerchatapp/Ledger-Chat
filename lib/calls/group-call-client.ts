/**
 * Designs 163 and 172: a group call wired to XMTP (lib/xmtp/groups.ts) and to the relay
 * credentials calls already use (lib/calls/media.ts, /api/calls/ice). The rules are in
 * lib/calls/group-call.ts; the connections in lib/calls/group-call-session.ts.
 *
 * What leaves this device: hidden posts in the group itself (who joins, the connection offers),
 * end-to-end encrypted to the group like any post there, and the sound and picture through the
 * relay. Nothing new goes to our server.
 */
import { contentText } from '@/lib/chat/normalizeContent';
import { iceConfigFor } from '@/lib/calls/media';
import { hearGroupCallHistory } from '@/lib/calls/group-call-bus';
import { GROUP_CALL_STALE_MS } from '@/lib/calls/group-call';
import { resolveGroupForClient, runGroupSerial, sendGroupMessage } from '@/lib/xmtp/groups';
import type { ChatMessageQuery } from '@/lib/xmtp/contract';

type Client = Parameters<typeof sendGroupMessage>[0];

export interface GroupCallMember { inbox: string; address: string | null }

const ADDR = /^0x[0-9a-f]{40}$/;

/** The group's members from this device's copy (no network), or null when it cannot tell. */
export async function readCallMembers(client: Client, groupId: string): Promise<GroupCallMember[] | null> {
  try {
    const group = await resolveGroupForClient(client, groupId);
    if (!group || typeof group.members !== 'function') return null;
    const members: unknown = await runGroupSerial(groupId, () => Promise.resolve(group.members()));
    if (!Array.isArray(members)) return null;
    return members
      .map((m) => {
        const inbox = String((m as { inboxId?: unknown })?.inboxId ?? '').toLowerCase();
        const ids = (m as { accountIdentifiers?: unknown })?.accountIdentifiers;
        const address = (Array.isArray(ids) ? ids : [])
          .map((i) => String((i as { identifier?: unknown })?.identifier ?? '').toLowerCase())
          .find((a) => ADDR.test(a)) ?? null;
        return { inbox, address };
      })
      .filter((m) => !!m.inbox);
  } catch {
    return null;
  }
}

/** One hidden post in the group. */
export const postToGroup = (client: Client, groupId: string) => (content: string) => sendGroupMessage(client, groupId, content);

/** The relay servers for a call from this account (kept while the credentials are good). */
export const relayServersFor = (address: string) => async () => (await iceConfigFor(address.toLowerCase())).iceServers;

const toMs = (ns: unknown): number => {
  if (ns instanceof Date) return ns.getTime();
  try {
    if (typeof ns === 'bigint') return Number(ns / BigInt(1_000_000));
    if (typeof ns === 'number') return ns > 1e15 ? Math.floor(ns / 1e6) : ns;
    if (typeof ns === 'string' && /^\d+$/.test(ns)) return Number(BigInt(ns) / BigInt(1_000_000));
  } catch { /* not a time */ }
  return NaN;
};

/**
 * When a group opens: the posts of the last few minutes on this device (no network), so «Call in
 * progress» shows for a call that began while this app was closed. Older posts are not read.
 */
export async function readRecentCallSignals(client: Client, groupId: string, now: number = Date.now()): Promise<void> {
  try {
    const convs = (client as unknown as { conversations?: { getConversationById?: (id: string) => Promise<unknown> } })?.conversations;
    const held = (await convs?.getConversationById?.(groupId)) as { messages?: (q: ChatMessageQuery) => Promise<unknown[]> } | undefined;
    if (!held || typeof held.messages !== 'function') return;
    const sentAfterNs = BigInt(Math.max(0, now - GROUP_CALL_STALE_MS)) * BigInt(1_000_000);
    const posts = ((await held.messages({ sentAfterNs, limit: BigInt(200), direction: 1 })) ?? []) as Array<{ senderInboxId?: unknown; content?: unknown; sentAtNs?: unknown; sentAt?: unknown }>;
    hearGroupCallHistory(groupId, posts.map((m) => ({ senderInboxId: m?.senderInboxId, content: contentText(m), sentAt: toMs(m?.sentAtNs ?? m?.sentAt) })));
  } catch {
    /* the line just does not show */
  }
}
