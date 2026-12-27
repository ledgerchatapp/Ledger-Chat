-- Design 144 (27 Dec 2026, docs/plan/fichas/144-canal-archivado.md): a channel can be archived. One new
-- nullable column; every existing channel stays as it is (null: not archived). Nothing is copied or rewritten.
ALTER TABLE "CommunityChannel" ADD COLUMN IF NOT EXISTS "archivedAt" TIMESTAMP(3);
