-- 111: An in-app demo workspace lives beside the real household in the same database.
-- The flag is the isolation boundary: scheduler, sync and every external action skip these rows.
ALTER TABLE workspaces ADD COLUMN is_demo INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_workspaces_is_demo ON workspaces(is_demo);
