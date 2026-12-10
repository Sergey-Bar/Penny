-- Per-account sharing inside one household. A member can share an account fully, show only its
-- total, or keep it private; the server filters another member's private accounts out of the
-- transactions and summary routes. Every change is audited.
--
-- A signed-in user is linked to a household member through workspace_member_links (the household
-- member ids are the ones in settings.household.members); the workspace owner always sees all.
CREATE TABLE workspace_member_links (
  user_id INTEGER NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  member_id TEXT NOT NULL,
  PRIMARY KEY (user_id, workspace_id)
);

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
