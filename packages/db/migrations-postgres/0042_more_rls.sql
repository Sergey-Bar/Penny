-- Tables added after 0003 (0025 watch-only wallets, 0030 webhooks/destinations) missed the RLS
-- policy file. Same workspace policy as every other workspace_id table.
BEGIN;
ALTER TABLE "transfer_destinations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "transfer_destinations" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "workspace_isolation_transfer_destinations" ON "transfer_destinations";
CREATE POLICY "workspace_isolation_transfer_destinations" ON "transfer_destinations"
  USING ("workspace_id" = NULLIF(current_setting('app.current_workspace', true), '')::bigint)
  WITH CHECK ("workspace_id" = NULLIF(current_setting('app.current_workspace', true), '')::bigint);
ALTER TABLE "watch_only_wallets" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "watch_only_wallets" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "workspace_isolation_watch_only_wallets" ON "watch_only_wallets";
CREATE POLICY "workspace_isolation_watch_only_wallets" ON "watch_only_wallets"
  USING ("workspace_id" = NULLIF(current_setting('app.current_workspace', true), '')::bigint)
  WITH CHECK ("workspace_id" = NULLIF(current_setting('app.current_workspace', true), '')::bigint);
ALTER TABLE "webhook_endpoints" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "webhook_endpoints" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "workspace_isolation_webhook_endpoints" ON "webhook_endpoints";
CREATE POLICY "workspace_isolation_webhook_endpoints" ON "webhook_endpoints"
  USING ("workspace_id" = NULLIF(current_setting('app.current_workspace', true), '')::bigint)
  WITH CHECK ("workspace_id" = NULLIF(current_setting('app.current_workspace', true), '')::bigint);
ALTER TABLE "webhook_deliveries" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "webhook_deliveries" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "workspace_isolation_webhook_deliveries" ON "webhook_deliveries";
CREATE POLICY "workspace_isolation_webhook_deliveries" ON "webhook_deliveries"
  USING ("workspace_id" = NULLIF(current_setting('app.current_workspace', true), '')::bigint)
  WITH CHECK ("workspace_id" = NULLIF(current_setting('app.current_workspace', true), '')::bigint);
COMMIT;
