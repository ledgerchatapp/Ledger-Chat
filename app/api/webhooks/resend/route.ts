/**
 * POST /api/webhooks/resend: Resend says that an email arrived (1 Jan 2027, docs/ops/support.md).
 *
 * The notice has no text: it is asked for with the id it brings, after the signature is checked (RESEND_WEBHOOK_SECRET). Only
 * what was sent to help@ledgerchat.org, or to security@ (2 Jan 2027: nobody was told of those), is read; lib/support/by-email.ts makes the ticket, tells the operator and answers.
 * 200 whenever there is nothing else to do with it; 503 when it has to come again. Resend keeps every email either way.
 */
import { NextRequest, NextResponse } from 'next/server';
import { Resend } from 'resend';
import { logger } from '@/lib/logger';
import { receiveEmail } from '@/lib/support/by-email';
import { SECURITY_ADDRESS, SUPPORT_ADDRESS } from '@/lib/support/mail';
import { addressOf, type ReceivedEmail } from '@/lib/support/inbound';

export const dynamic = 'force-dynamic';
const NO_STORE = { 'Cache-Control': 'no-store' };
/** A notice is a few hundred bytes, and some more with many recipients. */
const MAX_BYTES = 256_000;
const say = (body: Record<string, unknown>, status = 200) => NextResponse.json(body, { status, headers: NO_STORE });

interface Notice { type?: unknown; data?: { email_id?: unknown; to?: unknown; cc?: unknown; received_for?: unknown } }
const list = (v: unknown): string[] => (Array.isArray(v) ? v.slice(0, 200).map(addressOf).filter((a): a is string => !!a) : []);

export async function POST(req: NextRequest) {
  const secret = process.env.RESEND_WEBHOOK_SECRET, key = process.env.RESEND_API_KEY;
  if (!secret || !key) return say({ error: 'Not configured.' }, 503);
  if (Number(req.headers.get('content-length') || 0) > MAX_BYTES) return say({ error: 'The request is too large.' }, 413);
  const payload = await req.text();
  if (payload.length > MAX_BYTES) return say({ error: 'The request is too large.' }, 413);

  const resend = new Resend(key);
  let notice: Notice;
  try {
    const h = (name: string) => req.headers.get(`svix-${name}`) ?? '';
    notice = resend.webhooks.verify({ payload, headers: { id: h('id'), timestamp: h('timestamp'), signature: h('signature') }, webhookSecret: secret }) as unknown as Notice;
  } catch { return say({ error: 'Invalid signature.' }, 401); }

  const id = notice?.data?.email_id;
  if (notice?.type !== 'email.received' || typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id)) return say({ ok: true, did: 'nothing' });
  const to = [...list(notice.data?.to), ...list(notice.data?.cc), ...list(notice.data?.received_for)], security = to.includes(SECURITY_ADDRESS);
  if (!security && !to.includes(SUPPORT_ADDRESS)) return say({ ok: true, did: 'nothing' });

  try {
    const { data, error } = await resend.emails.receiving.get(id, { html_format: 'cid' });
    if (error || !data) throw new Error(`Resend answered ${String((error as { name?: string } | null)?.name ?? 'nothing').slice(0, 40)}`);
    const done = await receiveEmail({ ...(data as unknown as ReceivedEmail), id }, security ? 'urgent' : 'normal');
    logger.info('support email', done);
    return say({ ok: true, did: done.did });
  } catch (e) {
    logger.error('support email not read, it will come again', { reason: (e as Error)?.message ?? null });
    return say({ error: 'Try again later.' }, 503);
  }
}
