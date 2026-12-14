-- A push endpoint belongs to one workspace. The original 0009 global unique endpoint let a
-- workspace rewrite another workspace's row by presenting the same endpoint, so scope the
-- uniqueness to (workspace_id, endpoint). 0009 is left untouched because the migration runner
-- treats an edited applied file as changed history; databases that applied it get this fix here.
BEGIN;

ALTER TABLE push_subscriptions DROP CONSTRAINT IF EXISTS push_subscriptions_endpoint_key;
DROP INDEX IF EXISTS push_subscriptions_endpoint_key;
CREATE UNIQUE INDEX IF NOT EXISTS push_subscriptions_workspace_endpoint_key
  ON push_subscriptions (workspace_id, endpoint);

COMMIT;
