-- Per-card billing cycle: charge day (1-28) and posting delay (0-30 days). NULL charge day keeps
-- the learned/global fallback for cards the household has not configured yet.
BEGIN;
ALTER TABLE "accounts"
  ADD COLUMN IF NOT EXISTS "card_charge_day" integer,
  ADD COLUMN IF NOT EXISTS "card_posting_days" integer NOT NULL DEFAULT 0;
ALTER TABLE "accounts"
  DROP CONSTRAINT IF EXISTS "chk_accounts_card_cycle";
ALTER TABLE "accounts"
  ADD CONSTRAINT "chk_accounts_card_cycle"
  CHECK (("card_charge_day" IS NULL OR "card_charge_day" BETWEEN 1 AND 28)
    AND "card_posting_days" BETWEEN 0 AND 30);
COMMIT;
