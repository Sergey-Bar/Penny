-- Per-account sharing inside one household. A member can share an account fully, show only its
-- total, or keep it private; the server filters another member's private accounts out of the
-- transactions and summary routes. Every change is audited.
--
-- `member_id` links a signed-in app user to a household member (the household member ids are the
-- ones in settings.household.members); the workspace owner (admin) always sees everything.
ALTER TABLE workspace_members ADD COLUMN member_id TEXT;

CREATE TABLE account_shares (
  id INTEGER PRIMARY KEY,
  workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  owner_member_id TEXT,
  visibility TEXT NOT NULL DEFAULT 'shared' CHECK (visibility IN ('private', 'totals', 'shared')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(workspace_id, account_id)
);
CREATE INDEX idx_account_shares_workspace ON account_shares(workspace_id, visibility);
