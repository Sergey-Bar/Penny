-- sms_proposals were added in 0024 after the RLS policy file, so they had no row-level security.
-- The random proposal key is workspace-scoped: the bot knows the workspace when tapping a button.
BEGIN;
ALTER TABLE "sms_proposals" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "sms_proposals" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "workspace_isolation_sms_proposals" ON "sms_proposals";
CREATE POLICY "workspace_isolation_sms_proposals" ON "sms_proposals"
  USING ("workspace_id" = NULLIF(current_setting('app.current_workspace', true), '')::bigint)
  WITH CHECK ("workspace_id" = NULLIF(current_setting('app.current_workspace', true), '')::bigint);
COMMIT;
