/**
 * lib/chat/preview-picture-key.ts (server only): the signed address of the picture of a preview (lib/chat/preview-picture.ts).
 *
 * Whoever has a page can have any public address signed, so the signature does not say that a picture is good: it says that it comes from a
 * preview of today or yesterday, and nobody can use the route by writing addresses. The address travels in base 64 because Next.js changes
 * 127.0.0.1 for localhost inside a question.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import { PREVIEW_PICTURE } from './preview-picture';

const DAY = 86_400_000, LONGEST = 2048;
function mark(url: string, until: string): Buffer | null {
  const secret = process.env.JWT_SECRET || process.env.NEXTAUTH_SECRET;
  return secret && secret.length >= 32 ? createHmac('sha256', secret).update(`ledger-chat preview picture v1\0${until}\0${url}`).digest() : null;
}

/** Where a browser asks us for the picture at `url`, which our server has just read in a page. The same all day, so the browser keeps it. */
export function pictureAddress(url: string | undefined, now = Date.now()): string | undefined {
  const until = String(Math.floor(now / DAY) + 2), k = url && url.length <= LONGEST ? mark(url, until) : null;
  return url && k ? `${PREVIEW_PICTURE}?${new URLSearchParams({ u: Buffer.from(url).toString('base64url'), e: until, k: k.toString('base64url') })}` : undefined;
}

/** The address of the picture, or null if we did not write this one, or not lately. */
export function pictureAsked(q: URLSearchParams, now = Date.now()): string | null {
  const url = Buffer.from(q.get('u') ?? '', 'base64url').toString(), until = q.get('e') ?? '', given = Buffer.from(q.get('k') ?? '', 'base64url');
  if (!url || url.length > LONGEST || !/^\d{1,6}$/.test(until) || Number(until) * DAY <= now) return null;
  const good = mark(url, until);
  return good && given.length === good.length && timingSafeEqual(given, good) ? url : null;
}
