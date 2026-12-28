/**
 * lib/communities/door-send.ts: writing in an encrypted community from outside its group (lib/communities/door.ts says why).
 *
 * One door for each person and channel, made the first time that it is needed and used from all their devices. Before each post
 * its people are put in line with the server's list. If somebody who is no longer a member cannot be taken out, or if there is
 * nobody to read it, nothing is sent: the post stays on this device, as it did before, and goes out when a device lets this one in.
 */
import { createSecureGroup, resolveGroupForClient, runGroupSerial, sendGroupMessage } from '@/lib/xmtp/groups';
import { doorName, doorsHere, limited, makerOf, wrapDoorPost } from './door';
import { COMMUNITY_GROUP_MARK } from './group-marker';
import { addPeople } from './mls';
import { membersComplete, serverMembers, type CommunityLike } from './mls-membership';

/** People made part of a door with its first commit (createSecureGroup), and in all: the network takes 250 in a group. */
const FIRST = 99;
const MOST = 249;

/** Who gets a post first when a community is larger than a group can be: who runs it, then the rest as listed. */
function readers(c: CommunityLike, me: string): string[] {
  const owner = String(c.ownerAddress ?? '').toLowerCase();
  const admins = new Set((c.members ?? []).filter((m) => m?.role === 'ADMIN').map((m) => String(m?.walletAddress ?? '').toLowerCase()));
  const rank = (a: string) => (a === owner ? 0 : admins.has(a) ? 1 : 2);
  return serverMembers(c).filter((a) => a !== me).sort((a, b) => rank(a) - rank(b)).slice(0, MOST);
}

const addressesOf = (m: any): string[] => (m?.accountIdentifiers ?? []).map((i: any) => String(i?.identifier ?? '').toLowerCase());

async function openDoor(client: any, c: CommunityLike & { id: string }, channelId: string, me: string): Promise<any> {
  const self = String(client.inboxId ?? '');
  for (const g of await doorsHere(client, c.id, channelId)) if ((await makerOf(g, c))?.inbox === self) return g;
  const people = readers(c, me);
  const name = doorName(c.id, channelId);
  let id: string, rest = people.slice(FIRST);
  try {
    id = await createSecureGroup(client, people.slice(0, FIRST), name, COMMUNITY_GROUP_MARK, { allowCreatorOnly: true, adminOnly: true });
  } catch {
    // Somebody has no messages yet: the door is made without them, and the others are added one by one.
    id = await createSecureGroup(client, [], name, COMMUNITY_GROUP_MARK, { allowCreatorOnly: true, adminOnly: true });
    rest = people;
  }
  const group = await resolveGroupForClient(client, id);
  if (!group) throw new Error('the door is not on this device');
  if (rest.length) await addPeople(client, id, group, rest);
  return group;
}

/** The people of the door as the server lists them now. Throws when that cannot be made sure. */
async function inLine(client: any, group: any, c: CommunityLike, me: string): Promise<void> {
  const id = String(group.id), self = String(client.inboxId ?? '');
  const members = () => runGroupSerial<any[]>(id, async () => { await limited(group.sync?.(), 5_000); return (await group.members?.()) ?? []; });
  const listed = new Set(serverMembers(c));
  const strangers = (list: any[]) => list.filter((m) => String(m?.inboxId ?? '') !== self && !addressesOf(m).some((a) => listed.has(a))).map((m) => String(m.inboxId));
  let now = await members();
  const out = strangers(now);
  if (out.length) {
    await runGroupSerial(id, () => group.removeMembers(out));
    now = await members();
    if (strangers(now).length) throw new Error('somebody who is not a member is still at the door');
  }
  const here = new Set(now.flatMap(addressesOf));
  const missing = readers(c, me).filter((a) => !here.has(a)).slice(0, Math.max(0, MOST + 1 - now.length));
  if (missing.length) { await addPeople(client, id, group, missing); now = await members(); }
  if (!now.some((m) => String(m?.inboxId ?? '') !== self)) throw new Error('nobody to read it yet');
}

const turns = new WeakMap<object, Map<string, Promise<unknown>>>();

/** Sends one post through this person's door, one at a time for each channel. Gives its id; throws when it did not go out. */
export function postThroughDoor(client: any, c: CommunityLike & { id: string }, channelId: string, self: string, text: string): Promise<string | undefined> {
  const me = self.toLowerCase();
  if (!client?.conversations || !c?.id || !channelId || !membersComplete(c) || !serverMembers(c).includes(me)) return Promise.reject(new Error('not a member on the list'));
  const mine = turns.get(client) ?? new Map<string, Promise<unknown>>();
  turns.set(client, mine);
  const key = `${c.id}|${channelId}`;
  const go = async () => {
    const door = await openDoor(client, c, channelId, me);
    await inLine(client, door, c, me);
    return sendGroupMessage(client, String(door.id), wrapDoorPost(c.id, channelId, text));
  };
  const task = (mine.get(key) ?? Promise.resolve()).then(go, go);
  mine.set(key, task);
  void task.catch(() => {}).then(() => { if (mine.get(key) === task) mine.delete(key); });
  return task;
}
