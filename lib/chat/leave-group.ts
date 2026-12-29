/**
 * Leaving a group (29 Dec 2026).
 *
 * Nobody can take themselves out of an MLS group: another member does it. With our engine the app asks them. On the network of
 * XMTP Labs, with SDK 5, there is no way to ask. The button called a method that does not exist, removed the chat from the list
 * and said that the person was out, while they were still in the group. There it now says what really happens.
 */
type Client = object | null | undefined; // lib/xmtp/contract.ts, or our own (lib/wire/client.ts)

/** Can this network be asked to take a person out? */
export const canAskToLeave = (client: Client): boolean => (client as { ownEngine?: boolean } | null | undefined)?.ownEngine === true;

export type LeaveWords = { text: string; confirm: string };
export function leaveWords(client: Client): LeaveWords {
  return canAskToLeave(client)
    ? { text: 'Another member’s app takes you out as soon as it is open. To come back, someone who can add members has to add you again.', confirm: 'Leave group' }
    : { text: 'You cannot leave by yourself for now. This removes the chat from your devices, but you stay in the group, and the chat comes back if someone writes. To be out, ask someone who can remove members.', confirm: 'Delete chat' };
}

/** True if the chat can go from the list: the others were asked, or there is nobody to ask and the person was told. */
export async function leaveOrTell(client: Client, ask: () => Promise<void>): Promise<boolean> {
  if (!canAskToLeave(client)) return true;
  try { await ask(); return true; } catch { return false; }
}
