/**
 * Designs 108 and 109: the GroupManage of a real group, for LedgerChatV2. The rules are in
 * lib/chat/group-manage.ts; this file only wires them to XMTP (lib/xmtp/groups.ts) and to our
 * server's invite check (/api/user/privacy/invite, the same answer «Settings › Privacy › Groups»
 * of the other person gives).
 *
 * What leaves this device: for each person you choose, one question to our server, «may I add
 * this address to a group?» (it already answers that; the answer is yes or no, never their
 * contacts), and then XMTP's own commit that adds them, which every member of the group sees.
 */
import type { ChatClient } from '@/lib/xmtp/contract';
import type { SavedContact } from '@/lib/chat/contacts-list';
import { inviteAnswerFrom, type GroupManage, type InviteAnswer } from '@/lib/chat/group-manage';
import { addGroupMember, readGroupPermissions, readGroupRoster } from '@/lib/xmtp/groups';

export async function checkGroupInvite(address: string, fetchImpl: typeof fetch = fetch): Promise<InviteAnswer> {
  try {
    const res = await fetchImpl(`/api/user/privacy/invite?address=${encodeURIComponent(address.toLowerCase())}`, { cache: 'no-store' });
    let body: unknown = null;
    try { body = await res.json(); } catch { body = null; }
    return inviteAnswerFrom(res.status, body);
  } catch {
    return 'unknown';
  }
}

export function groupManageFor(client: ChatClient, groupId: string, contacts: readonly SavedContact[], onChanged?: () => void): GroupManage {
  return {
    contacts,
    readPermissions: () => readGroupPermissions(client, groupId),
    checkInvite: (address) => checkGroupInvite(address),
    addMember: (address) => addGroupMember(client, groupId, address),
    readMembers: async () => (await readGroupRoster(client, groupId))?.others ?? null,
    onChanged,
  };
}
