-- 081_import_v2.sql and 082_backend_jobs.sql each created the same account/date index,
-- and 013_workspaces.sql's workspace-only index is covered by every workspace-leading index.
-- Keep one copy of each and drop the duplicates. A narrow partial workspace index stays: the
-- transactions COUNT(*) filter (workspace_id, deleted_at IS NULL) is much faster on it than on a
-- wide workspace/date index.
DROP INDEX IF EXISTS idx_transactions_account_date;
DROP INDEX IF EXISTS idx_transactions_workspace;
CREATE INDEX IF NOT EXISTS idx_transactions_workspace_open
  ON transactions(workspace_id) WHERE deleted_at IS NULL;
