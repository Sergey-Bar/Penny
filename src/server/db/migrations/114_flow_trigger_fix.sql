-- A row restored from a payback link (or edited by hand) can move between refund and income.
-- The old update trigger only fired while flow_type was expense/income/transfer, so a refund
-- unlinked back to income kept flow_type='refund' and stayed inside spending totals. Recompute
-- for every ordinary row; explicit loan/investment classifications are still left alone.
DROP TRIGGER IF EXISTS trg_transactions_flow_update;
CREATE TRIGGER trg_transactions_flow_update
AFTER UPDATE OF kind, charged_amount ON transactions
WHEN NEW.flow_type NOT IN ('loan_drawdown','loan_repayment','investment')
BEGIN
  UPDATE transactions
  SET flow_type = CASE
    WHEN NEW.kind = 'income' THEN 'income'
    WHEN NEW.kind = 'transfer' THEN 'transfer_internal'
    WHEN NEW.charged_amount > 0 THEN 'refund'
    ELSE 'expense' END
  WHERE id = NEW.id
    AND flow_type <> CASE
    WHEN NEW.kind = 'income' THEN 'income'
    WHEN NEW.kind = 'transfer' THEN 'transfer_internal'
    WHEN NEW.charged_amount > 0 THEN 'refund'
    ELSE 'expense' END;
END;
