-- Penny v3.0 migration bookkeeping
-- A schema migration is recorded in _migrations; these tables record data migration runs and
-- per-table checkpoints so a failed or interrupted ETL can resume without double counting.

BEGIN;

CREATE TABLE IF NOT EXISTS migration_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source text NOT NULL,
  target text NOT NULL,
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  status text NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'completed', 'failed', 'rolled_back')),
  report jsonb
);

CREATE TABLE IF NOT EXISTS migration_checkpoints (
  run_id uuid NOT NULL REFERENCES migration_runs(id) ON DELETE CASCADE,
  table_name text NOT NULL,
  last_key text,
  rows_copied bigint NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (run_id, table_name)
);

CREATE INDEX IF NOT EXISTS idx_migration_runs_started ON migration_runs (started_at DESC);

COMMIT;
