/**
 * GET /api/link-preview/picture?u=…&e=…&k=…
 *
 * The picture or the icon of a link preview. Our server asks the site for it, so the site does not learn who received the link: only that
 * somebody has the chat open. Addresses that /api/link-preview has signed lately; bitmaps, by what the bytes are and not by what the site says;
 * for a picture in a page of ours and not for a link to it; through fetchPublicUrl, which reaches nothing that is not on the public internet.
 *
 * What it brings is in memory until the browser has taken it, so there is a limit for that too: so many at the same time, for everybody and
 * for each one, and so long. The rest wait for their turn, with nothing in memory, and a card that waits too much is drawn without a picture.
 * Nothing is kept here.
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

const MOST = 2 * 1024 * 1024, AT_ONCE = 16, EACH = 6, IN_LINE = 40, TURN_MS = 8_000, PATIENCE_MS = 15_000, PIECE = 64 * 1024;
const holding = new Map<string, number>();
let held = 0;
const line = new Map<string, number>();
/** A place for one picture, when its turn comes, or null if it does not. What it gives back frees it, once. */
async function place(who: string, gone: AbortSignal): Promise<(() => void) | null> {
  const before = line.get(who) ?? 0;
  if (before >= IN_LINE) return null;
  line.set(who, before + 1);
  try {
    for (const until = Date.now() + TURN_MS; held >= AT_ONCE || (holding.get(who) ?? 0) >= EACH;) {
      if (gone.aborted || Date.now() >= until) return null;
      await new Promise((r) => setTimeout(r, 60));
    }
  } finally { const n = (line.get(who) ?? 1) - 1; if (n) line.set(who, n); else line.delete(who); }
  const mine = holding.get(who) ?? 0;
  held++; holding.set(who, mine + 1);
  let done = false;
  return () => { if (done) return; done = true; held--; const n = (holding.get(who) ?? 1) - 1; if (n) holding.set(who, n); else holding.delete(who); };
}

const none = (status: number, headers?: HeadersInit) => new NextResponse(null, { status, headers });
/** Without it Next.js answers a HEAD with this GET, and we would bring a whole picture for nobody. */
export const HEAD = () => none(405, { Allow: 'GET' });

/** What the bytes are, if it is a picture that every browser draws without running anything. An SVG is a program, and is not one of them. */
function bitmap(b: Uint8Array): string | null {
  const type = sniffType(b, 'image');
  if (type.startsWith('image/')) return type;
  return b.length > 6 && b[0] === 0 && b[1] === 0 && b[2] === 1 && b[3] === 0 ? 'image/x-icon' : null;
}

/** The bytes in pieces, as the browser takes them. Whoever does not take them loses them. */
function slowly(bytes: Uint8Array, free: () => void): ReadableStream<Uint8Array> {
  let at = 0, timer: ReturnType<typeof setTimeout>;
  const over = () => { clearTimeout(timer); free(); };
  return new ReadableStream<Uint8Array>({
    start(c) { timer = setTimeout(() => { bytes = new Uint8Array(); at = 0; free(); try { c.error(new Error('Nobody took it')); } catch { /* it was over */ } }, PATIENCE_MS); timer.unref?.(); },
    pull(c) { c.enqueue(bytes.slice(at, at + PIECE)); at += PIECE; if (at >= bytes.length) { over(); c.close(); } },
    cancel: over,
  }, { highWaterMark: 0 });
}

export async function GET(req: NextRequest) {
  // Every browser of today says it, and no page can lie about it. Whoever does not say it is not a browser, and has the limits below.
  const site = req.headers.get('sec-fetch-site'), use = req.headers.get('sec-fetch-dest');
  const url = pictureAsked(req.nextUrl.searchParams);
  if (!url || (site && site !== 'same-origin') || (use && use !== 'image')) return none(403);
  const who = (await getVerifiedCaller(req).catch(() => null)) ?? getClientIP(req);
  const rl = await checkRateLimit(who, { max: 90, windowSec: 60, prefix: 'rl:link-picture' });
  if (!rl.allowed) return none(429, retryAfter(rl));
  const free = await place(who, req.signal);
  if (!free) return none(503, { 'Retry-After': '5' });

  const got = await fetchPublicUrl(url, {
    timeoutMs: 6000, maxBytes: MOST, maxRedirects: 3, binary: true, signal: req.signal,
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; LedgerChatBot/1.0; +https://ledgerchat.org)', Accept: 'image/webp,image/png,image/jpeg,image/gif' },
  }).catch(() => null);
  const bytes = got && got.status >= 200 && got.status < 300 && !got.truncated ? got.bytes : undefined;
  const type = bytes && bitmap(bytes);
  // The same silence for a site that does not answer, one that is not public and a file that is not a picture: the card is drawn without it.
  if (!bytes || !type) { free(); return none(404, { 'Cache-Control': 'private, max-age=600' }); }

  return new NextResponse(slowly(bytes, free), {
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
