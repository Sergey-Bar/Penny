-- A person whose money is managed under a continuing power of attorney. The money lives in its own
-- workspace; this row records the guardian, the POA document and the yearly reporting duty.
CREATE TABLE managed_persons (
  id INTEGER PRIMARY KEY,
  workspace_id INTEGER NOT NULL UNIQUE REFERENCES workspaces(id) ON DELETE CASCADE,
  person_name TEXT NOT NULL,
  guardian_user_id INTEGER REFERENCES app_users(id) ON DELETE SET NULL,
  guardian_role TEXT NOT NULL DEFAULT 'guardian' CHECK (guardian_role IN ('viewer', 'editor', 'guardian')),
  poa_date TEXT,
  poa_status TEXT NOT NULL DEFAULT 'pending' CHECK (poa_status IN ('none', 'pending', 'active', 'expired')),
  review_date TEXT,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
