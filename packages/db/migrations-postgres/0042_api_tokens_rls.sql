-- API tokens were added in 0026 after the RLS policy file, so they had no row-level security yet.
-- Same workspace policy as every other workspace_id table; token verification by hash runs as the
-- owner/bootstrap role before a workspace context exists.
BEGIN;
ALTER TABLE "api_tokens" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "api_tokens" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "workspace_isolation_api_tokens" ON "api_tokens";
CREATE POLICY "workspace_isolation_api_tokens" ON "api_tokens"
  USING ("workspace_id" = NULLIF(current_setting('app.current_workspace', true), '')::bigint)
  WITH CHECK ("workspace_id" = NULLIF(current_setting('app.current_workspace', true), '')::bigint);
COMMIT;
