/**
 * lib/chat/contact-request-store.ts (server only): what a contact request does in the database,
 * each time in one transaction and one at a time for the same two people (29 Dec 2026).
 *
 * Until today the routes read, decided and wrote in separate steps. Two taps at once ended in an
 * error 500; accepting on two devices told the other person twice; two people who added each other
 * kept two requests waiting for ever; and a chat saved only on your side counted as "already
 * connected", so the other person never got the request.
 */
import { presencePeopleCacheKey } from '@/lib/chat/presencePolicy';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';

const DAY_MS = 24 * 3_600_000;
const TX = { maxWait: 10_000, timeout: 15_000 };
type Tx = Prisma.TransactionClient;

/** One writer at a time for these two accounts, in every instance, whoever of the two asks. */
async function lockPair(tx: Tx, a: string, b: string): Promise<void> {
  const [x, y] = [a, b].sort();
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`contact-pair:${x}:${y}`}, 0))`;
}

/** Each one in the list of the other. */
async function connect(tx: Tx, a: string, b: string): Promise<void> {
  await tx.chatContact.createMany({ data: [{ owner: a, peer: b }, { owner: b, peer: a }], skipDuplicates: true });
  await tx.chatContact.updateMany({ where: { OR: [{ owner: a, peer: b }, { owner: b, peer: a }] }, data: { updatedAt: new Date() } });
  // The request in the other direction, when both added each other: there is nothing left to answer.
  await tx.chatContactRequest.updateMany({
    where: { OR: [{ fromAddress: a, toAddress: b }, { fromAddress: b, toAddress: a }], status: 'PENDING' },
    data: { status: 'ACCEPTED', updatedAt: new Date() },
  });
}

export type SendOutcome =
  | { status: 'SENT' | 'ALREADY_PENDING' | 'ALREADY_CONNECTED' }
  /** They had asked first: adding them back is a yes. */
  | { status: 'ACCEPTED_THEIRS' }
  | { status: 'DECLINED'; retryInMs: number };

export async function sendContactRequest(from: string, to: string, now = Date.now()): Promise<SendOutcome> {
  return prisma.$transaction(async (tx): Promise<SendOutcome> => {
    await lockPair(tx, from, to);
    // Connected means both lists. One list alone is a chat that only one of the two opened.
    const lists = await tx.chatContact.count({ where: { OR: [{ owner: from, peer: to }, { owner: to, peer: from }] } });
    if (lists >= 2) return { status: 'ALREADY_CONNECTED' };
    const rows = await tx.chatContactRequest.findMany({
      where: { OR: [{ fromAddress: from, toAddress: to }, { fromAddress: to, toAddress: from }] },
    });
    const mine = rows.find((r) => r.fromAddress === from);
    const theirs = rows.find((r) => r.fromAddress === to);
    if (theirs?.status === 'PENDING') { await connect(tx, from, to); return { status: 'ACCEPTED_THEIRS' }; }
    if (mine?.status === 'ACCEPTED') { await connect(tx, from, to); return { status: 'ALREADY_CONNECTED' }; }
    if (mine?.status === 'PENDING') return { status: 'ALREADY_PENDING' };
    if (mine) {
      const left = DAY_MS - (now - mine.updatedAt.getTime());
      if (left > 0) return { status: 'DECLINED', retryInMs: left };
      // A new request, with its own date: the panel says how long it has been waiting.
      await tx.chatContactRequest.update({ where: { id: mine.id }, data: { status: 'PENDING', createdAt: new Date(now), updatedAt: new Date(now) } });
      return { status: 'SENT' };
    }
    await tx.chatContactRequest.create({ data: { fromAddress: from, toAddress: to, status: 'PENDING' } });
    return { status: 'SENT' };
  }, TX);
}

/** Answers a request that waits. `changed` is true only for the call that did it; `status` is how it stands now. */
export async function answerContactRequest(
  request: { id: string; fromAddress: string; toAddress: string }, action: 'accept' | 'reject',
): Promise<{ changed: boolean; status: string | null }> {
  return prisma.$transaction(async (tx) => {
    await lockPair(tx, request.fromAddress, request.toAddress);
    const row = await tx.chatContactRequest.findUnique({ where: { id: request.id }, select: { status: true } });
    if (!row || row.status !== 'PENDING') return { changed: false, status: row?.status ?? null };
    const status = action === 'accept' ? 'ACCEPTED' : 'REJECTED';
    await tx.chatContactRequest.update({ where: { id: request.id }, data: { status, updatedAt: new Date() } });
    if (action === 'accept') await connect(tx, request.toAddress, request.fromAddress);
    return { changed: true, status };
  }, TX);
}

/** What other routes keep about the contacts of these people, to read again now. */
export function contactCacheKeys(wallets: readonly string[]): string[] {
  return wallets.map((w) => w.toLowerCase()).flatMap((w) => [
    `stories:authors:v2:${w}`, `contacts:peers:${w}:500`, `updates:contacts:v1:${w}`, `updates:feed:v1:${w}`,
    presencePeopleCacheKey(w),
  ]);
}
