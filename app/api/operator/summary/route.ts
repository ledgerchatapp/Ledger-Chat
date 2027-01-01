import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireOperator, NO_STORE } from '@/lib/moderation/operator';

/**
 * GET /api/operator/summary → { reports, review, tickets }: how many things wait for the operator, for the tabs of the panel
 * (1 Jan 2027). Three counts on columns with an index. Before, the panel brought the three whole lists to count them.
 * A ticket that was answered waits for the person, and is not counted.
 */
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const gate = await requireOperator(req);
  if ('response' in gate) return gate.response;
  try {
    const [reports, review, tickets] = await Promise.all([
      prisma.moderationReport.groupBy({ by: ['messageHash'], where: { status: { in: ['PENDING', 'ESCALATED'] } }, orderBy: { messageHash: 'asc' }, take: 300 }),
      prisma.community.count({ where: { moderationStatus: 'PENDING_REVIEW' } }),
      prisma.supportTicket.count({ where: { status: { in: ['OPEN', 'IN_PROGRESS'] } } }),
    ]);
    return NextResponse.json({ reports: reports.length, review, tickets }, { headers: NO_STORE });
  } catch (e) {
    console.error('[operator] summary failed:', e);
    return NextResponse.json({ error: 'The counts are unavailable right now.' }, { status: 503, headers: NO_STORE });
  }
}
