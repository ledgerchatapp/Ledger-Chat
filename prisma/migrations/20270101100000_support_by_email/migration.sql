-- Migration: 20270101100000_support_by_email (1 January 2027). An email to help@ledgerchat.org becomes a ticket.
-- Additive only: three empty columns and one new table. The version before this one does not see them.
--   email        where the answer goes. Null in the tickets opened inside Ledger Chat, which have no email.
--   emailLang    the language of the letters: en, es, de, ru or zh.
--   emailLastId  the Message-ID of their last email, so that the answer falls in the same conversation.
-- SupportInbound is the list of the emails already read, by the id Resend gives them: a notice that comes twice makes one ticket.
ALTER TABLE "SupportTicket" ADD COLUMN IF NOT EXISTS "email" TEXT;
ALTER TABLE "SupportTicket" ADD COLUMN IF NOT EXISTS "emailLang" TEXT;
ALTER TABLE "SupportTicket" ADD COLUMN IF NOT EXISTS "emailLastId" TEXT;
CREATE TABLE IF NOT EXISTS "SupportInbound" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SupportInbound_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "SupportInbound_createdAt_idx" ON "SupportInbound"("createdAt");
