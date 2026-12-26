-- Keep an explicit transfer_external classification when kind is also updated (destination mark).
DROP TRIGGER IF EXISTS trg_transactions_flow_update;
CREATE TRIGGER trg_transactions_flow_update
AFTER UPDATE OF kind, charged_amount ON transactions
WHEN NEW.flow_type NOT IN ('loan_drawdown','loan_repayment','investment','transfer_external')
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
