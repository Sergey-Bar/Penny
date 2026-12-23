-- Companion (mobile) device authentication hardening. A pairing challenge may carry a short
-- verification code shown in the desktop QR (stored only as a hash bound to the challenge), and
-- every signed companion request consumes a one-time nonce so a captured request cannot be replayed.
BEGIN;

ALTER TABLE "device_pairing_challenges"
  ADD COLUMN IF NOT EXISTS "code_hash" text,
  ADD COLUMN IF NOT EXISTS "kind" text NOT NULL DEFAULT 'sync';

ALTER TABLE "device_pairing_challenges"
  DROP CONSTRAINT IF EXISTS "chk_device_pairing_challenges_kind";
ALTER TABLE "device_pairing_challenges"
  ADD CONSTRAINT "chk_device_pairing_challenges_kind" CHECK ("kind" IN ('sync', 'companion'));

CREATE TABLE IF NOT EXISTS "device_request_nonces" (
  "workspace_id" bigint NOT NULL,
  "device_id" uuid NOT NULL,
  "nonce" text NOT NULL,
  "expires_at" timestamptz NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY ("device_id", "nonce")
);

CREATE INDEX IF NOT EXISTS "device_request_nonces_expiry_idx"
  ON "device_request_nonces" ("expires_at");

-- Lookup for pairing before a workspace context exists, mirroring device_access_lookup. It holds
-- only a hash of the challenge, the workspace id, kind, code hash and timestamps (no secrets).
CREATE TABLE IF NOT EXISTS "device_pairing_lookup" (
  "challenge_hash" text PRIMARY KEY,
  "workspace_id" bigint NOT NULL,
  "kind" text NOT NULL DEFAULT 'sync',
  "code_hash" text,
  "expires_at" timestamptz NOT NULL,
  "used_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "device_pairing_lookup_expiry_idx"
  ON "device_pairing_lookup" ("expires_at");

ALTER TABLE "device_request_nonces" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "device_request_nonces" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "workspace_isolation_device_request_nonces" ON "device_request_nonces";
CREATE POLICY "workspace_isolation_device_request_nonces" ON "device_request_nonces"
  USING ("workspace_id" = NULLIF(current_setting('app.current_workspace', true), '')::bigint)
  WITH CHECK ("workspace_id" = NULLIF(current_setting('app.current_workspace', true), '')::bigint);

COMMIT;
