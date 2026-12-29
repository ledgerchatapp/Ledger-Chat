/**
 * lib/chat/profile-cache.ts (server only): the public profile kept for two minutes, shared by
 * /api/user/profile and /api/user/profiles.
 *
 * A changed name has to be seen at once. Forgetting the old one when it is saved is not enough: a
 * request that read the row just before can still write the old name after it, and that one stayed
 * for two minutes. So it is forgotten twice, the second time when those requests have ended.
 */
import { safeRedisDel } from '@/lib/redis';

export const PROFILE_CACHE_TTL_S = 120;
const AGAIN_MS = 2_500;

export const publicProfileKey = (wallet: string): string => `profile:pub:${wallet.toLowerCase()}`;

/** Call it after saving a name, a @username, a photo or a bio. */
export async function forgetProfile(wallet: string): Promise<void> {
  const key = publicProfileKey(wallet);
  await safeRedisDel(key);
  const again = setTimeout(() => { void safeRedisDel(key).catch(() => {}); }, AGAIN_MS);
  (again as { unref?: () => void }).unref?.();
}
