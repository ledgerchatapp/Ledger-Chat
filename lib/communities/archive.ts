/**
 * lib/communities/archive.ts — archived channels (design 144, 27 Dec 2026, ficha
 * docs/plan/fichas/144-canal-archivado.md, approved by the operator's delegation of 27-12-2026).
 *
 * The owner or an admin archives a channel that is not the main one (PATCH /api/chat/communities,
 * ARCHIVE_CHANNEL and UNARCHIVE_CHANNEL). Then nobody writes, reacts or votes there, whatever their
 * role; to write again, it is unarchived. What was posted stays and can be read.
 *
 * Who enforces it: in an open community our server does (lib/communities/open-posts.ts refuses the
 * post with 403). In an encrypted one only each member's app does, as with the other permissions:
 * our server never sees the posts and XMTP has no «send messages» permission. A modified app, or an
 * old one without this, could still post; those posts are shown as any other (hiding them would be a
 * new kind of moderation).
 */

export const ARCHIVED_REASON = 'This channel is archived. You can read it, but not write.';
export const ARCHIVED_ENFORCEMENT_MLS = 'In an encrypted community each member\'s app keeps it closed. A modified or older app could still post.';

export interface ArchivableChannel { id: string; archivedAt?: string | Date | null; position?: number | null }

/** A channel is archived when it has a valid archivedAt. */
export function isArchived(ch: { archivedAt?: unknown } | null | undefined): boolean {
  const v = ch?.archivedAt;
  if (v === null || v === undefined || v === '') return false;
  const t = v instanceof Date ? v.getTime() : Date.parse(String(v));
  return Number.isFinite(t);
}

/** When it was archived, as a Date, or null. */
export function archivedDate(ch: { archivedAt?: unknown } | null | undefined): Date | null {
  if (!isArchived(ch)) return null;
  const v = ch!.archivedAt;
  return v instanceof Date ? v : new Date(String(v));
}

/** The list as the reader shows it: open channels in their order, then the archived ones in theirs. */
export function channelsInOrder<T extends { archivedAt?: unknown }>(list: readonly T[]): T[] {
  return [...list.filter((c) => !isArchived(c)), ...list.filter((c) => isArchived(c))];
}

/** Whether this channel takes posts, reactions or votes. Nobody writes in an archived channel. */
export function archiveCheck(ch: { archivedAt?: unknown } | null | undefined): { ok: true } | { ok: false; reason: string } {
  return isArchived(ch) ? { ok: false, reason: ARCHIVED_REASON } : { ok: true };
}

export type ArchiveAction = 'ARCHIVE_CHANNEL' | 'UNARCHIVE_CHANNEL';

/**
 * What the route writes. Idempotent: archiving an archived channel keeps its date; unarchiving an open
 * one changes nothing. Null when there is nothing to write.
 */
export function archiveUpdate(action: ArchiveAction, current: { archivedAt?: unknown }, now: Date = new Date()): { archivedAt: Date | null } | null {
  const archived = isArchived(current);
  if (action === 'ARCHIVE_CHANNEL') return archived ? null : { archivedAt: now };
  return archived ? { archivedAt: null } : null;
}
