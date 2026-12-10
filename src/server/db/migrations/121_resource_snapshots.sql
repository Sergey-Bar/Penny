-- A dated, immutable snapshot for resource balancing, separation and two-household planning. It stores
-- the totals and the per-asset detail at that moment; later edits do not rewrite history.
CREATE TABLE resource_snapshots (
  id INTEGER PRIMARY KEY,
  workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  label TEXT,
  taken_at TEXT NOT NULL DEFAULT (datetime('now')),
  net_worth REAL NOT NULL,
  liquid_value REAL NOT NULL,
  locked_value REAL NOT NULL,
  household_share REAL NOT NULL,
  detail_json TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_resource_snapshots_workspace ON resource_snapshots(workspace_id, taken_at DESC);
