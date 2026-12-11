-- A per-member budget is an explicit scope next to the household budget. Shared spending still
-- counts against the household budget; member spending (owner = member_id) counts here.
CREATE TABLE member_budgets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  member_id TEXT NOT NULL,
  category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  monthly_amount REAL NOT NULL CHECK (monthly_amount >= 0),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(workspace_id, member_id, category_id)
);
CREATE INDEX idx_member_budgets_member ON member_budgets(workspace_id, member_id);
