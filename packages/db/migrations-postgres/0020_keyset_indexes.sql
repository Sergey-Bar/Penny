-- @penny:non-transactional
-- @penny:lock-timeout 1000
-- Keyset pagination index for the transactions list (ORDER BY date DESC, id DESC). Built
-- concurrently so deploying it does not block household writes; IF NOT EXISTS keeps a rerun after
-- a failed concurrent build from failing on an already-created (possibly INVALID) index — readiness
-- reports invalid indexes and an operator drops and reruns the migration if needed.
CREATE INDEX CONCURRENTLY IF NOT EXISTS "transactions_workspace_date_id_idx"
  ON "transactions" ("workspace_id", "date" DESC, "id" DESC)
  WHERE "deleted_at" IS NULL;
