-- Goals carry a kind ('general' or 'vacation') and JSON details for custom extras or the trip plan.
-- Added as a separate migration because the SQLite columns are applied in migrate.ts, not a file.
ALTER TABLE "goals" ADD COLUMN IF NOT EXISTS "kind" text NOT NULL DEFAULT 'general';
ALTER TABLE "goals" ADD COLUMN IF NOT EXISTS "details" text;
