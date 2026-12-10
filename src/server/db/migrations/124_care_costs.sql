-- Care costs for a supported parent: what was paid, what a benefit covered and the gap. It is a
-- ledger, not a benefits determination.
CREATE TABLE care_costs (
  id INTEGER PRIMARY KEY,
  workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  person TEXT NOT NULL,
  date TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'other',
  amount REAL NOT NULL,
  benefit REAL NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (amount >= 0),
  CHECK (benefit >= 0)
);
CREATE INDEX idx_care_costs_workspace ON care_costs(workspace_id, date DESC);
