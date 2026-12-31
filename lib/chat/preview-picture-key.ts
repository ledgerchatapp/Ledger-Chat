/** lib/chat/preview-picture-key.ts (server only): the signed address of the picture of a preview (lib/chat/preview-picture.ts). */
import { createHmac, timingSafeEqual } from 'node:crypto';
import { PREVIEW_PICTURE } from './preview-picture';

function mark(url: string): Buffer {
  const secret = process.env.JWT_SECRET || process.env.NEXTAUTH_SECRET;
  if (!secret || secret.length < 32) throw new Error('JWT_SECRET (or NEXTAUTH_SECRET) must be set to at least 32 characters.');
  return createHmac('sha256', secret).update(`ledger-chat preview picture v1\0${url}`).digest();
}

/** Where a browser asks us for the picture at `url`, which our server has just read in a page. */
export const pictureAddress = (url: string): string => `${PREVIEW_PICTURE}?${new URLSearchParams({ u: url, k: mark(url).toString('base64url') })}`;

/** The address of the picture, or null if we did not write this one. */
export function pictureAsked(q: URLSearchParams): string | null {
  const url = q.get('u') ?? '', given = Buffer.from(q.get('k') ?? '', 'base64url');
  if (!url || url.length > 4096) return null;
  const good = mark(url);
  return given.length === good.length && timingSafeEqual(given, good) ? url : null;
}
