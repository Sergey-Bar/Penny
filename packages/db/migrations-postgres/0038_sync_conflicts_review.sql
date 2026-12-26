-- Phase 1 restatement review: extend the existing sync conflict queue with source/precedence
-- metadata and an undo record so a rewritten imported row can be reviewed (Update/Skip) without a
-- silent last-writer-wins overwrite. Existing device-sync conflicts keep kind = 'sync'.
BEGIN;

ALTER TABLE "sync_conflicts"
  ADD COLUMN IF NOT EXISTS "kind" text NOT NULL DEFAULT 'sync',
  ADD COLUMN IF NOT EXISTS "source_a" text,
  ADD COLUMN IF NOT EXISTS "source_b" text,
  ADD COLUMN IF NOT EXISTS "resolution" text,
  ADD COLUMN IF NOT EXISTS "undo_json" jsonb,
  ADD COLUMN IF NOT EXISTS "expires_at" timestamptz;

ALTER TABLE "sync_conflicts" DROP CONSTRAINT IF EXISTS "chk_sync_conflicts_kind";
ALTER TABLE "sync_conflicts"
  ADD CONSTRAINT "chk_sync_conflicts_kind" CHECK (kind IN ('sync','restatement','source_difference'));

CREATE INDEX IF NOT EXISTS "idx_sync_conflicts_ws_kind_status"
  ON "sync_conflicts" ("workspace_id", "kind", "status");

COMMIT;
