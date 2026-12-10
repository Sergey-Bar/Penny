-- The document vault: household papers encrypted with the same key as credentials, stored outside
-- the database so backups can carry them. File names on disk are derived from the row id only.
CREATE TABLE vault_documents (
  id INTEGER PRIMARY KEY,
  workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'other'
    CHECK (category IN ('identity','tax','property','insurance','pension','contract','receipt','other')),
  mime TEXT NOT NULL,
  size INTEGER NOT NULL,
  sha256 TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  deleted_at TEXT
);
CREATE INDEX idx_vault_documents_workspace ON vault_documents(workspace_id, deleted_at, created_at);
