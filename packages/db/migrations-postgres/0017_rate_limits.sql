-- Atomic token-bucket rate limits in PostgreSQL. Keys are hashed identifiers (username, IP,
-- device id, route source); no plaintext secret or household value is stored. Global table with no
-- workspace_id: auth and pairing run before a workspace is known.
BEGIN;

CREATE TABLE IF NOT EXISTS "rate_limit_buckets" (
  "scope" text NOT NULL,
  "bucket_key" text NOT NULL,
  "tokens" double precision NOT NULL,
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY ("scope", "bucket_key")
);

CREATE INDEX IF NOT EXISTS "rate_limit_buckets_updated_idx" ON "rate_limit_buckets" ("updated_at");

COMMIT;
