-- Penny v3.0 sync entity versions
-- Server-authoritative versions for conflict decisions. The change log is append-only; this table is
-- the current version of each entity per workspace.

BEGIN;

CREATE TABLE IF NOT EXISTS sync_entities (
  workspace_id bigint NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  version bigint NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, entity_type, entity_id)
);

ALTER TABLE sync_changes ADD COLUMN IF NOT EXISTS result text NOT NULL DEFAULT 'applied'
  CHECK (result IN ('applied', 'review', 'rejected'));
ALTER TABLE sync_changes ADD COLUMN IF NOT EXISTS conflict_id uuid;

ALTER TABLE sync_entities ENABLE ROW LEVEL SECURITY;
ALTER TABLE sync_entities FORCE ROW LEVEL SECURITY;
CREATE POLICY workspace_isolation_sync_entities ON sync_entities
  USING (workspace_id = NULLIF(current_setting('app.current_workspace', true), '')::bigint)
  WITH CHECK (workspace_id = NULLIF(current_setting('app.current_workspace', true), '')::bigint);

COMMIT;
