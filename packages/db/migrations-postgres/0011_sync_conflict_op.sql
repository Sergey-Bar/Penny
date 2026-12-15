-- The conflict queue must remember whether the rejected client change was an upsert or a delete.
-- Without it, "accept local" would resurrect a delete as an upsert (or the reverse).
BEGIN;

ALTER TABLE sync_conflicts ADD COLUMN IF NOT EXISTS op text NOT NULL DEFAULT 'upsert'
  CHECK (op IN ('upsert', 'delete'));

COMMIT;
