/**
 * GET /api/link-preview/picture?u=…&k=…
 *
 * The picture or the icon of a link preview. Our server asks the site for it, so the site does not learn who received the link. Only addresses
 * that /api/link-preview has signed; only bitmaps, by what the bytes are and not by what the site says; with a limit of weight, of time and
 * of asks, and through fetchPublicUrl, which reaches nothing that is not on the public internet. Nothing is kept here.
 */
import { NextRequest, NextResponse } from 'next/server';
import { sniffType } from '@/lib/chat/file-sniff';
import { pictureAsked } from '@/lib/chat/preview-picture-key';
import { fetchPublicUrl } from '@/lib/security/publicFetch';
import { checkRateLimit, getClientIP } from '@/lib/security/rateLimiter';
import { retryAfter } from '@/lib/security/retryAfter';
import { getVerifiedCaller } from '@/lib/security/verifiedCaller';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const MOST = 3 * 1024 * 1024;
const none = (status: number, headers?: HeadersInit) => new NextResponse(null, { status, headers });

/** What the bytes are, if it is a picture that every browser draws without running anything. An SVG is a program, and is not one of them. */
function bitmap(b: Uint8Array): string | null {
  const type = sniffType(b, 'image');
  if (type.startsWith('image/')) return type;
  return b.length > 6 && b[0] === 0 && b[1] === 0 && b[2] === 1 && b[3] === 0 ? 'image/x-icon' : null;
}

export async function GET(req: NextRequest) {
  const url = pictureAsked(req.nextUrl.searchParams);
  if (!url) return none(403);
  const rl = await checkRateLimit((await getVerifiedCaller(req).catch(() => null)) ?? getClientIP(req), { max: 90, windowSec: 60, prefix: 'rl:link-picture' });
  if (!rl.allowed) return none(429, retryAfter(rl));

  const got = await fetchPublicUrl(url, {
    timeoutMs: 6000, maxBytes: MOST, maxRedirects: 3, binary: true,
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; LedgerChatBot/1.0; +https://ledgerchat.org)', Accept: 'image/webp,image/png,image/jpeg,image/gif' },
  }).catch(() => null);
  const bytes = got && got.status >= 200 && got.status < 300 && !got.truncated ? got.bytes : undefined;
  const type = bytes && bitmap(bytes);
  // The same silence for a site that does not answer, one that is not public and a file that is not a picture: the card is drawn without it.
  if (!bytes || !type) return none(404, { 'Cache-Control': 'private, max-age=600' });

  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      'Content-Type': type,
      'Content-Length': String(bytes.length),
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Cross-Origin-Resource-Policy': 'same-origin',
      'Cache-Control': 'private, max-age=86400',
    },
  });
}
