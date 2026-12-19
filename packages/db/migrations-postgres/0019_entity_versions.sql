-- Optimistic concurrency for mutable money aggregates. Existing rows start at version 1; every
-- mutation bumps the version and a caller presenting a stale If-Match/version gets 409 with the
-- current version instead of silently overwriting money.
BEGIN;

ALTER TABLE "transactions" ADD COLUMN IF NOT EXISTS "version" integer NOT NULL DEFAULT 1;
ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "version" integer NOT NULL DEFAULT 1;
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "version" integer NOT NULL DEFAULT 1;
ALTER TABLE "goals" ADD COLUMN IF NOT EXISTS "version" integer NOT NULL DEFAULT 1;
ALTER TABLE "budgets" ADD COLUMN IF NOT EXISTS "version" integer NOT NULL DEFAULT 1;
ALTER TABLE "planned_items" ADD COLUMN IF NOT EXISTS "version" integer NOT NULL DEFAULT 1;

COMMIT;
