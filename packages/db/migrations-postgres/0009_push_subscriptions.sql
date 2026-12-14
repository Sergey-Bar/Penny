-- Browser push subscriptions. The endpoint is unique per browser; a workspace owns the row.
BEGIN;

CREATE TABLE IF NOT EXISTS push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id bigint NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  endpoint text NOT NULL UNIQUE,
  p256dh text NOT NULL,
  auth text NOT NULL,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_workspace
  ON push_subscriptions (workspace_id);

ALTER TABLE push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE push_subscriptions FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "workspace_isolation_push_subscriptions" ON push_subscriptions;
CREATE POLICY "workspace_isolation_push_subscriptions" ON push_subscriptions
  USING (workspace_id = NULLIF(current_setting('app.current_workspace', true), '')::bigint)
  WITH CHECK (workspace_id = NULLIF(current_setting('app.current_workspace', true), '')::bigint);

COMMIT;
