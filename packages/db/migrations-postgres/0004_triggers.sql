-- Penny v3.0 PostgreSQL triggers
-- Handwritten from the frozen v2.2 SQLite triggers. Behavior, guards and error text stay identical.

BEGIN;

CREATE OR REPLACE FUNCTION clear_allocations_on_transaction_change() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM transaction_allocations WHERE transaction_id = NEW.id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS clear_allocations_on_category_change ON transactions;
CREATE TRIGGER clear_allocations_on_category_change
AFTER UPDATE OF category_id ON transactions
FOR EACH ROW
WHEN (NEW.category_id IS DISTINCT FROM OLD.category_id)
EXECUTE FUNCTION clear_allocations_on_transaction_change();

DROP TRIGGER IF EXISTS clear_allocations_on_kind_change ON transactions;
CREATE TRIGGER clear_allocations_on_kind_change
AFTER UPDATE OF kind ON transactions
FOR EACH ROW
WHEN (NEW.kind IS DISTINCT FROM OLD.kind)
EXECUTE FUNCTION clear_allocations_on_transaction_change();

CREATE OR REPLACE FUNCTION goal_account_links_share_insert() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF (
    SELECT COALESCE(SUM(share_pct), 0) FROM goal_account_links
    WHERE account_id = NEW.account_id AND goal_id <> NEW.goal_id
  ) + NEW.share_pct > 100.0001 THEN
    RAISE EXCEPTION 'goal_account_share_over_100';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS goal_account_links_share_insert ON goal_account_links;
CREATE TRIGGER goal_account_links_share_insert
BEFORE INSERT ON goal_account_links
FOR EACH ROW
EXECUTE FUNCTION goal_account_links_share_insert();

CREATE OR REPLACE FUNCTION goal_account_links_share_update() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF (
    SELECT COALESCE(SUM(share_pct), 0) FROM goal_account_links
    WHERE account_id = NEW.account_id
      AND NOT (goal_id = OLD.goal_id AND account_id = OLD.account_id)
  ) + NEW.share_pct > 100.0001 THEN
    RAISE EXCEPTION 'goal_account_share_over_100';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS goal_account_links_share_update ON goal_account_links;
CREATE TRIGGER goal_account_links_share_update
BEFORE UPDATE ON goal_account_links
FOR EACH ROW
EXECUTE FUNCTION goal_account_links_share_update();

CREATE OR REPLACE FUNCTION transaction_links_delete() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM transaction_links WHERE credit_id = OLD.id OR expense_id = OLD.id) THEN
    RETURN OLD;
  END IF;
  UPDATE transactions SET
    kind = (SELECT prev_kind FROM transaction_links WHERE expense_id = OLD.id),
    category_id = (SELECT prev_category_id FROM transaction_links WHERE expense_id = OLD.id),
    business_share_pct = (SELECT prev_business_share_pct FROM transaction_links WHERE expense_id = OLD.id),
    updated_at = now()
  WHERE id IN (SELECT credit_id FROM transaction_links WHERE expense_id = OLD.id);
  DELETE FROM transaction_links WHERE credit_id = OLD.id OR expense_id = OLD.id;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS transaction_links_delete ON transactions;
CREATE TRIGGER transaction_links_delete
BEFORE DELETE ON transactions
FOR EACH ROW
EXECUTE FUNCTION transaction_links_delete();

CREATE OR REPLACE FUNCTION transaction_links_share_update() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM transaction_links WHERE expense_id = NEW.id) THEN
    RETURN NEW;
  END IF;
  UPDATE transactions
  SET business_share_pct = NEW.business_share_pct
  WHERE id IN (SELECT credit_id FROM transaction_links WHERE expense_id = NEW.id)
    AND business_share_pct <> NEW.business_share_pct;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS transaction_links_share_update ON transactions;
CREATE TRIGGER transaction_links_share_update
AFTER UPDATE OF business_share_pct ON transactions
FOR EACH ROW
EXECUTE FUNCTION transaction_links_share_update();

CREATE OR REPLACE FUNCTION trg_transactions_flow_insert() RETURNS trigger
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

DROP TRIGGER IF EXISTS trg_transactions_flow_insert ON transactions;
CREATE TRIGGER trg_transactions_flow_insert
AFTER INSERT ON transactions
FOR EACH ROW
WHEN (NEW.flow_type IN ('expense', 'income', 'transfer_internal') AND NOT NEW.pairing_locked)
EXECUTE FUNCTION trg_transactions_flow_insert();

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
WHEN (NEW.flow_type NOT IN ('loan_drawdown', 'loan_repayment', 'investment'))
EXECUTE FUNCTION trg_transactions_flow_update();

COMMIT;
