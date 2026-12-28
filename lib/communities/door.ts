/**
 * lib/communities/door.ts: how somebody who has just joined an encrypted community is read before any device lets them in
 * (28 Dec 2026).
 *
 * In MLS only a device already in the group can add another one. Whoever joined while nobody inside had the app open could write
 * nothing: their posts waited on their phone until a member opened Ledger Chat, and then until they opened it again. But anybody
 * can make a new group with people who are not there, from the keys they leave on the network. So a member who is still outside
 * opens a "door": a group of their own with every member of the community, end-to-end encrypted as the channel is, where they
 * write until a device lets them in. Everybody reads the channel and the doors as one list.
 *
 * What a door is trusted for, and nothing else:
 *  - the posts of the person who made it, in the community and channel that each post names. They must be a member on the
 *    server's list, which is also who the channel lets in. Anything that somebody else writes there is ignored.
 *  - only its maker can change who is in it or what it is called (admin-only group), and it is brought in line with the
 *    server's list before each post (door-send.ts), so somebody who was taken out does not read what comes after.
 * Our server learns nothing new: it holds no door, no name of one, and none of their posts.
 *
 * It carries the mark of the community groups, so every version of the app keeps it out of Chats, and its posts start with
 * __HL_HIST_, which every version hides (lib/xmtp/message-kind.ts).
 */
import { getGroupMessages, runGroupSerial } from '@/lib/xmtp/groups';
import { COMMUNITY_GROUP_MARK } from './group-marker';
import { membersComplete, serverMembers, type CommunityLike } from './mls-membership';
import type { RawGroupMsg } from './mls-history-backfill';

const NAME = 'hl.door.v1';
const PREFIX = '__HL_HIST_DOOR__::1::';
/** Newest doors read in one channel. A door is used for the short time before its maker is let in. */
const MAX_DOORS = 60;
const SYNC_MS = 6_000;

export const doorName = (communityId: string, channelId: string): string => `${NAME}:${communityId}:${channelId}`;
export const wrapDoorPost = (communityId: string, channelId: string, text: string): string => `${PREFIX}${communityId}::${channelId}::${text}`;
/** The post, or null when it is not one for this channel. */
export function unwrapDoorPost(communityId: string, channelId: string, content: unknown): string | null {
  const head = wrapDoorPost(communityId, channelId, '');
  return typeof content === 'string' && content.startsWith(head) && content.length > head.length ? content.slice(head.length) : null;
}

/** The channel of each group, with the newest complete list of members this device has read. */
interface Channel { communityId: string; channelId: string; c: CommunityLike }
const channels = new Map<string, Channel>();
const MANY = 1_000;
export function noteChannels(c: CommunityLike & { id?: unknown }): void {
  if (typeof c?.id !== 'string' || !c.id || !membersComplete(c)) return;
  for (const ch of c.channels ?? []) {
    const gid = String(ch?.xmtpGroupId ?? '').trim().toLowerCase();
    if (!gid || !ch?.id) continue;
    if (channels.size >= MANY && !channels.has(gid)) continue;
    channels.set(gid, { communityId: c.id, channelId: ch.id, c });
  }
}
export const channelOf = (groupId: string): Channel | undefined => channels.get(groupId.toLowerCase());

type Maker = { inbox: string; address: string };
const isDoor = (g: any, name: string) => String(g?.name ?? '') === name && String(g?.description ?? '').trim() === COMMUNITY_GROUP_MARK;
const madeAt = (g: any): number => { try { return Number(BigInt(g?.createdAtNs ?? 0) / 1_000_000n); } catch { return 0; } };

/** The doors of a channel that this device holds, newest first. */
export async function doorsHere(client: any, communityId: string, channelId: string): Promise<any[]> {
  const name = doorName(communityId, channelId);
  const groups: any[] = (await Promise.resolve(client?.conversations?.listGroups?.({ consentStates: [0, 1] })).catch(() => [])) ?? [];
  return groups.filter((g) => isDoor(g, name)).sort((a, b) => madeAt(b) - madeAt(a)).slice(0, MAX_DOORS);
}

/** SDK 5.2 gives the word (`SuperAdmin`), although lib/xmtp/contract.ts and our engine give the number 2: seen in a real browser. */
const runs = (m: any): boolean => { const l = m?.permissionLevel; return l === 2 || /^super_?admin$/i.test(String(l ?? '')); };

/** Who runs a door: its only super admin, if the server lists them in the community. */
export async function makerOf(group: any, c: CommunityLike): Promise<Maker | null> {
  const members: any[] = await runGroupSerial<any[]>(String(group.id), async () => (await group.members?.()) ?? []).catch(() => []);
  const run = members.filter((m) => m?.inboxId && runs(m));
  if (run.length !== 1) return null;
  const listed = new Set(serverMembers(c));
  const address = (run[0].accountIdentifiers ?? []).map((i: any) => String(i?.identifier ?? '').toLowerCase()).find((a: string) => listed.has(a));
  return address ? { inbox: String(run[0].inboxId), address } : null;
}

export function limited<T>(p: unknown, ms: number): Promise<T | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    Promise.resolve(p as Promise<T>).then((v) => v, () => undefined),
    new Promise<undefined>((resolve) => { timer = setTimeout(() => resolve(undefined), ms); }),
  ]).finally(() => { if (timer) clearTimeout(timer); });
}

/**
 * The posts that members wrote at the door of this channel, as posts of the channel. `sync` asks the network for new doors and
 * new posts first, for a moment only. Without it: what this device already holds. Never throws.
 */
export async function readDoors(client: any, groupId: string, opts: { sync?: boolean } = {}): Promise<RawGroupMsg[]> {
  const at = channelOf(groupId);
  if (!client || !at) return [];
  try {
    if (opts.sync) await limited(client.conversations?.syncAll?.([0, 1]), SYNC_MS);
    const out: RawGroupMsg[] = [];
    for (const g of await doorsHere(client, at.communityId, at.channelId)) {
      const maker = await makerOf(g, at.c);
      if (!maker) continue;
      for (const m of await getGroupMessages(client, String(g.id), { held: true })) {
        if (String(m?.senderInboxId ?? '') !== maker.inbox) continue;
        const content = unwrapDoorPost(at.communityId, at.channelId, m?.content);
        if (content === null) continue;
        out.push({ id: String(m.id), senderInboxId: maker.inbox, content, createdAt: m.sentAtNs === undefined ? Date.now() : Number(BigInt(m.sentAtNs) / 1_000_000n), authorAddress: maker.address });
      }
    }
    return out.sort((a, b) => a.createdAt - b.createdAt);
  } catch {
    return [];
  }
}
