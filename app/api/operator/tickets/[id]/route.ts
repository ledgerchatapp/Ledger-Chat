import { NextRequest, NextResponse } from 'next/server';
import { requireOperator, NO_STORE } from '@/lib/moderation/operator';
import { validateReply, isStatus, isPriority, type TicketStatus } from '@/lib/support/policy';
import { getTicket, addMessage, setStatus } from '@/lib/support/store';
import { sendAnswer } from '@/lib/support/mail';
import { tellPerson } from '@/lib/support/tell-person';
import { logAction } from '@/lib/moderation/store';
import { readJson } from '@/lib/security/readJson';

/**
 * One ticket for the operator (16 Dec 2026).
 *   GET   → { ticket } with the person's wallet and every message.
 *   POST  { body } → answer as Ledger Chat (the ticket moves to "Ledger Chat answered"). A ticket that came by email is
 *                    answered to that email first: if it does not leave, nothing is saved and the operator can try again.
 *   PATCH { status?, priority? } → change state or priority (logged).
 */
export const dynamic = 'force-dynamic';
const ID_RE = /^[0-9a-f-]{36}$/i;
type Ctx = { params: Promise<{ id: string }> };

async function load(req: NextRequest, ctx: Ctx) {
  const gate = await requireOperator(req);
  if ('response' in gate) return gate;
  const { id } = await ctx.params;
  if (!ID_RE.test(id)) return { response: NextResponse.json({ error: 'Not found' }, { status: 404, headers: NO_STORE }) };
  const ticket = await getTicket(id, null).catch(() => null);
  if (!ticket) return { response: NextResponse.json({ error: 'Not found' }, { status: 404, headers: NO_STORE }) };
  return { operator: gate.operator, ticket };
}

export async function GET(req: NextRequest, ctx: Ctx) {
  const r = await load(req, ctx);
  if ('response' in r) return r.response;
  return NextResponse.json({ ticket: r.ticket }, { headers: NO_STORE });
}

export async function POST(req: NextRequest, ctx: Ctx) {
  const r = await load(req, ctx);
  if ('response' in r) return r.response;
  const read = await readJson(req, { allowEmpty: true, allowNul: true });
  if (read.refused) return read.refused;
  const checked = validateReply(read.body);
  if (!checked.ok) return NextResponse.json({ error: checked.error }, { status: 400, headers: NO_STORE });
  if (r.ticket.email) {
    try {
      await sendAnswer({ ...r.ticket, email: r.ticket.email }, checked.body);
    } catch (e) {
      console.error('[operator] the answer did not leave by email:', (e as Error)?.message);
      return NextResponse.json({ error: 'The email was not sent. Try again.' }, { status: 503, headers: NO_STORE });
    }
  }
  try {
    const status = await addMessage(r.ticket.id, r.ticket.status as TicketStatus, 'operator', r.operator, checked.body);
    if (!r.ticket.email) void tellPerson(r.ticket, 'answer');
    await logAction(r.operator, 'ticket_reply', 'ticket', r.ticket.ref, 'reply', { status });
    return NextResponse.json({ ok: true, status, ...(r.ticket.email ? { emailed: true } : {}) }, { headers: NO_STORE });
  } catch (e) {
    console.error('[operator] reply failed:', e);
    return NextResponse.json({ error: 'Not sent. Try again.' }, { status: 503, headers: NO_STORE });
  }
}

export async function PATCH(req: NextRequest, ctx: Ctx) {
  const r = await load(req, ctx);
  if ('response' in r) return r.response;
  const { body, refused } = await readJson<any>(req, { allowEmpty: true });
  if (refused) return refused;
  const status = isStatus(body?.status) ? body.status : (r.ticket.status as TicketStatus);
  const priority = isPriority(body?.priority) ? body.priority : undefined;
  try {
    const ticket = await setStatus(r.ticket.id, status, priority);
    void tellPerson(r.ticket, 'state');
    await logAction(r.operator, 'ticket_update', 'ticket', r.ticket.ref, `status ${status}${priority ? `, priority ${priority}` : ''}`);
    return NextResponse.json({ ticket }, { headers: NO_STORE });
  } catch (e) {
    console.error('[operator] ticket update failed:', e);
    return NextResponse.json({ error: 'Not saved. Try again.' }, { status: 503, headers: NO_STORE });
  }
}
