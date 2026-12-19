-- PostgreSQL idempotency contract for v3 mutations: one row per (workspace, actor, route, key),
-- written in the same transaction as the business write. A crash before commit leaves nothing, so
-- a retry starts clean and there is no stuck in_progress state.
BEGIN;

ALTER TABLE "idempotency_keys" ADD COLUMN IF NOT EXISTS "actor_key" text NOT NULL DEFAULT 'user';
ALTER TABLE "idempotency_keys" ADD COLUMN IF NOT EXISTS "route" text NOT NULL DEFAULT '';
ALTER TABLE "idempotency_keys" ADD COLUMN IF NOT EXISTS "status_code" integer;
ALTER TABLE "idempotency_keys" ADD COLUMN IF NOT EXISTS "response_body" jsonb;
ALTER TABLE "idempotency_keys" ADD COLUMN IF NOT EXISTS "expires_at" timestamptz NOT NULL DEFAULT (now() + interval '24 hours');

DO $$
DECLARE
  pk text;
BEGIN
  SELECT conname INTO pk
    FROM pg_constraint
   WHERE conrelid = 'idempotency_keys'::regclass AND contype = 'p';
  IF pk IS NOT NULL THEN
    EXECUTE format('ALTER TABLE idempotency_keys DROP CONSTRAINT %I', pk);
  END IF;
END
$$;

DROP INDEX IF EXISTS "idempotency_keys_scope_idx";
CREATE UNIQUE INDEX IF NOT EXISTS "idempotency_keys_scope_idx"
  ON "idempotency_keys" ("workspace_id", "actor_key", "route", "key");
CREATE INDEX IF NOT EXISTS "idempotency_keys_expires_idx" ON "idempotency_keys" ("expires_at");

ALTER TABLE "idempotency_keys" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "idempotency_keys" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "workspace_isolation_idempotency_keys" ON "idempotency_keys";
CREATE POLICY "workspace_isolation_idempotency_keys" ON "idempotency_keys"
  USING ("workspace_id" = NULLIF(current_setting('app.current_workspace', true), '')::bigint)
  WITH CHECK ("workspace_id" = NULLIF(current_setting('app.current_workspace', true), '')::bigint);

COMMIT;
