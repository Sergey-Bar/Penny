-- Audit actor columns and append-only protection. The legacy `actor` text stays for compatibility;
-- new code writes actor_type/actor_id/request_id from the transaction context. UPDATE is always
-- refused; DELETE is allowed only for an explicit wipe or a system-actor retention job.
BEGIN;

ALTER TABLE "audit_log" ADD COLUMN IF NOT EXISTS "actor_type" text NOT NULL DEFAULT 'user';
ALTER TABLE "audit_log" ADD COLUMN IF NOT EXISTS "actor_id" text;

CREATE OR REPLACE FUNCTION "penny_audit_log_append_only"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'audit_log is append-only' USING ERRCODE = '42501';
  END IF;
  IF TG_OP = 'DELETE' THEN
    IF COALESCE(current_setting('app.audit_retention', true), '') <> 'on'
       AND COALESCE(current_setting('app.actor', true), '') <> 'system' THEN
      RAISE EXCEPTION 'audit_log rows can only be deleted by wipe or the retention job'
        USING ERRCODE = '42501';
    END IF;
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS "trg_audit_log_append_only" ON "audit_log";
CREATE TRIGGER "trg_audit_log_append_only"
  BEFORE UPDATE OR DELETE ON "audit_log"
  FOR EACH ROW EXECUTE FUNCTION "penny_audit_log_append_only"();

-- Every write through the workspace transaction carries the principal and request id in the
-- transaction-local settings; fill the actor columns from them so no repository can forget.
CREATE OR REPLACE FUNCTION "penny_audit_log_fill_context"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.actor := COALESCE(NULLIF(current_setting('app.actor', true), ''), NEW.actor);
  NEW.actor_id := COALESCE(NULLIF(current_setting('app.actor', true), ''), NEW.actor_id);
  NEW.actor_type := COALESCE(NULLIF(current_setting('app.actor_type', true), ''), NEW.actor_type);
  NEW.request_id := COALESCE(NULLIF(current_setting('app.request_id', true), ''), NEW.request_id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS "trg_audit_log_fill_context" ON "audit_log";
CREATE TRIGGER "trg_audit_log_fill_context"
  BEFORE INSERT ON "audit_log"
  FOR EACH ROW EXECUTE FUNCTION "penny_audit_log_fill_context"();

COMMIT;
