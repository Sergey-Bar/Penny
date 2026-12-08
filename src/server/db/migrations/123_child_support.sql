-- Child support arrangements tracked without pretending to be a court order. The base amount and
-- annual indexation are the user's; payments reduce the expected balance and arrears are the gap.
CREATE TABLE child_support (
  id INTEGER PRIMARY KEY,
  workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  payer TEXT NOT NULL,
  recipient TEXT NOT NULL,
  start_date TEXT NOT NULL,
  base_monthly REAL NOT NULL,
  annual_index_pct REAL NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (base_monthly >= 0),
  CHECK (annual_index_pct >= 0)
);
CREATE INDEX idx_child_support_workspace ON child_support(workspace_id, start_date);

CREATE TABLE child_support_payments (
  id INTEGER PRIMARY KEY,
  support_id INTEGER NOT NULL REFERENCES child_support(id) ON DELETE CASCADE,
  paid_at TEXT NOT NULL,
  amount REAL NOT NULL,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (amount >= 0)
);
CREATE INDEX idx_child_support_payments_support ON child_support_payments(support_id, paid_at);
