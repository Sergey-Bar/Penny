-- Credentials belong to a household profile and carry an explicit share setting.
-- Existing rows keep a NULL owner and 'shared' visibility, so no account becomes visible or hidden
-- by the migration; the review prompt asks the household to assign an owner when access control is on.
ALTER TABLE bank_credentials ADD COLUMN credential_owner_profile_id TEXT;
ALTER TABLE bank_credentials ADD COLUMN credential_visibility TEXT NOT NULL DEFAULT 'shared'
  CHECK (credential_visibility IN ('private', 'shared'));
CREATE INDEX IF NOT EXISTS idx_bank_credentials_owner
  ON bank_credentials(workspace_id, credential_owner_profile_id);
