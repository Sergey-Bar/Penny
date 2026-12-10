-- Expenses another person paid on the household's behalf (a parent, an ex-partner, a roommate).
-- The row keeps the full amount and the household's share, so the same ledger can show "they paid
-- ₪400, our share is ₪200" without a second transaction in the bank.
CREATE TABLE external_payments (
  id INTEGER PRIMARY KEY,
  workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'other',
  amount REAL NOT NULL,
  paid_by TEXT NOT NULL,
  household_share_pct REAL NOT NULL DEFAULT 50,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (amount >= 0),
  CHECK (household_share_pct >= 0 AND household_share_pct <= 100)
);
CREATE INDEX idx_external_payments_workspace ON external_payments(workspace_id, date DESC);
