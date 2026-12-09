-- MCP write drafts. Off by default; a write tool records a draft here and nothing touches the
-- ledger until a person approves it. An approval is undoable through the same audit log.
CREATE TABLE mcp_drafts (
  id INTEGER PRIMARY KEY,
  workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  tool TEXT NOT NULL,
  args_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  decided_at TEXT,
  decided_by TEXT,
  applied_at TEXT,
  undo_json TEXT,
  CHECK (status IN ('pending', 'approved', 'rejected')),
  CHECK (tool IN (
    'penny_set_category',
    'penny_add_transaction',
    'penny_create_rule',
    'penny_add_note',
    'penny_add_tag'
  ))
);
CREATE INDEX idx_mcp_drafts_workspace ON mcp_drafts(workspace_id, status, created_at DESC);
