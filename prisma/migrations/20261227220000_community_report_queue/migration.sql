-- Migration: 20261227220000_community_report_queue (27 December 2026, wave 107, designs 123 and 141).
-- docs/plan/fichas/123-moderacion-de-la-comunidad.md and 141-denuncias-resueltas.md: the owner, admins and
-- moderators of a community read and resolve the reports about its members and posts.
-- Additive only: no column or row is removed or rewritten.
--   communityVisible     true only for a report filed by a member of that community after this change, when
--                        the sheet already said the community's moderation sees it. Every older report stays
--                        the operator's alone (default false).
--   communityResolvedAt  when the community's moderation closed it; the operator's copy (status) is untouched.
--   communityResolution  kept, deleted or removed.
ALTER TABLE "ModerationReport" ADD COLUMN IF NOT EXISTS "communityVisible" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "ModerationReport" ADD COLUMN IF NOT EXISTS "communityResolvedAt" TIMESTAMP(3);
ALTER TABLE "ModerationReport" ADD COLUMN IF NOT EXISTS "communityResolution" TEXT;
-- No new index: the queue reads by "communityId", which ModerationReport_communityId_idx already covers, and an index on
-- this table would stop its writes while it is built (test/unit/db/migrations-two-steps.test.ts).
