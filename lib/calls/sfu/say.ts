/**
 * lib/calls/sfu/say.ts (server only): how the group calls of this server go, in its own log (28 Dec 2026).
 *
 * The app goes on one with one when Cloudflare does not take it, so without this line a wrong key could not be told from a
 * good one: everything worked, a little worse, and nobody knew why. It says it when it changes and every hour while it is
 * wrong. Never who, nor which session.
 */
import { logger } from '@/lib/logger';

export type SfuState = { is: 'works' } | { is: 'off' } | { is: 'refused'; code: string };
const AGAIN_MS = 3_600_000;
let last = ''; let at = 0;

/** What there is to say now, or null. */
export function sfuNews(s: SfuState, now: number): string | null {
  const key = s.is === 'refused' ? `refused:${s.code}` : s.is;
  if (key === last && (s.is === 'works' || now - at < AGAIN_MS)) return null;
  last = key; at = now;
  if (s.is === 'works') return 'group calls: through Cloudflare';
  if (s.is === 'off') return 'group calls: one with one, because CLOUDFLARE_SFU_APP_ID or CLOUDFLARE_SFU_APP_TOKEN is missing or has another shape';
  return `group calls: one with one, because Cloudflare refuses the session (${s.code}). Try the two keys with scripts/calls/check-sfu.mjs`;
}
export function saySfu(s: SfuState): void {
  const text = sfuNews(s, Date.now()); if (!text) return;
  if (s.is === 'works') logger.info(text); else logger.warn(text);
}
/** Tests only. */
export const forgetSfuNews = () => { last = ''; at = 0; };
