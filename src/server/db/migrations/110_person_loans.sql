-- Private loans with family and friends: principal, direction and dated repayments/forgiveness.
-- This is a ledger only; no money moves and no interest is calculated.
CREATE TABLE person_loans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  person TEXT NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('lent', 'borrowed')),
  principal REAL NOT NULL CHECK (principal > 0),
  currency TEXT NOT NULL DEFAULT 'ILS',
  start_date TEXT NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_person_loans_workspace ON person_loans (workspace_id);

CREATE TABLE person_loan_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  loan_id INTEGER NOT NULL REFERENCES person_loans(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  amount REAL NOT NULL CHECK (amount > 0),
  kind TEXT NOT NULL CHECK (kind IN ('repayment', 'forgiveness')),
  transaction_id INTEGER REFERENCES transactions(id) ON DELETE SET NULL,
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_person_loan_events_workspace ON person_loan_events (workspace_id);
CREATE INDEX idx_person_loan_events_loan ON person_loan_events (loan_id);
CREATE INDEX idx_person_loan_events_transaction ON person_loan_events (transaction_id);
