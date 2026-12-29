/**
 * lib/chat/profile-handle.ts (server only): the old onboarding handle (User.chatName) and who has it.
 *
 * It lives beside the real @username (ChatUsername), in another table. Each one was checked against
 * itself only, so an account could take as its handle the @username of somebody else and be shown
 * with it (29 Dec 2026).
 */
import { prisma } from '@/lib/prisma';
import { canonicalUsername } from './usernames';
import { isPlaceholderName } from './public-name';

export const HANDLE_MAX = 32;

/** Only what a handle can have. '' when nothing is left or it is the default of the database. */
export function cleanHandle(raw: string): string {
  return isPlaceholderName(raw) ? '' : raw.replace(/[^a-zA-Z0-9_.-]/g, '').slice(0, HANDLE_MAX);
}

/** Another account shows this handle, or has it as its @username. Throws when it cannot know. */
export async function handleTaken(handle: string, wallet: string): Promise<boolean> {
  const w = wallet.toLowerCase();
  const other = await prisma.user.findFirst({
    where: { chatName: { equals: handle, mode: 'insensitive' }, NOT: { walletAddress: w } },
    select: { id: true },
  });
  if (other) return true;
  const holder = await prisma.chatUsername.findUnique({ where: { username: canonicalUsername(handle) }, select: { walletAddress: true } });
  return !!holder && holder.walletAddress.toLowerCase() !== w;
}
