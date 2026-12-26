-- Pension connection failures are redacted messages, not timestamps.
BEGIN;

ALTER TABLE "pension_connections"
  ALTER COLUMN "last_error" TYPE text USING "last_error"::text;

COMMIT;
