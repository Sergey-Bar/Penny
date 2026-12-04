-- 081_import_v2.sql and 082_backend_jobs.sql each created the same account/date index,
-- and 013_workspaces.sql's workspace-only index is covered by every workspace-leading index.
-- Keep one copy of each and drop the duplicates.
DROP INDEX IF EXISTS idx_transactions_account_date;
DROP INDEX IF EXISTS idx_transactions_workspace;
