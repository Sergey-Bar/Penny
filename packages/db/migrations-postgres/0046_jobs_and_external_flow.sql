-- Fix two schema/trigger issues found while porting the remaining domains to PostgreSQL:
-- 1) jobs error columns were mistyped as timestamptz and run_after as text during ETL inference.
-- 2) marking a transaction as a tracked external destination must keep flow_type=transfer_external
--    when the same update changes kind to 'transfer'; the update trigger used to overwrite it.

BEGIN;

ALTER TABLE "jobs" ALTER COLUMN "run_after" DROP DEFAULT;
ALTER TABLE "jobs" ALTER COLUMN "run_after" TYPE timestamptz USING NULLIF("run_after", '')::timestamptz;
ALTER TABLE "jobs" ALTER COLUMN "run_after" SET DEFAULT now();
ALTER TABLE "jobs" ALTER COLUMN "last_error_code" TYPE text USING "last_error_code"::text;
ALTER TABLE "jobs" ALTER COLUMN "last_error" TYPE text USING "last_error"::text;

CREATE OR REPLACE FUNCTION trg_transactions_flow_update() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  UPDATE transactions
  SET flow_type = CASE
    WHEN NEW.kind = 'income' THEN 'income'
    WHEN NEW.kind = 'transfer' THEN 'transfer_internal'
    WHEN NEW.charged_amount > 0 THEN 'refund'
    ELSE 'expense'
  END
  WHERE id = NEW.id
    AND flow_type <> CASE
      WHEN NEW.kind = 'income' THEN 'income'
      WHEN NEW.kind = 'transfer' THEN 'transfer_internal'
      WHEN NEW.charged_amount > 0 THEN 'refund'
      ELSE 'expense'
    END;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_transactions_flow_update ON transactions;
CREATE TRIGGER trg_transactions_flow_update
AFTER UPDATE OF kind, charged_amount ON transactions
FOR EACH ROW
WHEN (NEW.flow_type NOT IN ('loan_drawdown', 'loan_repayment', 'investment', 'transfer_external'))
EXECUTE FUNCTION trg_transactions_flow_update();

COMMIT;
