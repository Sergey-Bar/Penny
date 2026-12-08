-- Vault metadata: expiry reminders, tags, an owner and a link to the account, policy, property or
-- person the paper belongs to. Files stay encrypted on disk; this table only holds the index.
ALTER TABLE vault_documents ADD COLUMN expires_at TEXT;
ALTER TABLE vault_documents ADD COLUMN tags TEXT NOT NULL DEFAULT '[]';
ALTER TABLE vault_documents ADD COLUMN owner TEXT;
ALTER TABLE vault_documents ADD COLUMN linked_type TEXT
  CHECK (linked_type IS NULL OR linked_type IN ('account','policy','property','person'));
ALTER TABLE vault_documents ADD COLUMN linked_id INTEGER;
CREATE INDEX idx_vault_documents_expiry ON vault_documents(workspace_id, expires_at);
