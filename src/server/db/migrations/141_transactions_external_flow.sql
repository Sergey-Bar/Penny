-- Allow the transfer_external flow type in the transactions CHECK constraint.
-- SQLite cannot alter a CHECK constraint, so rebuild the table while keeping every column,
-- row, index, trigger and view.
DROP TRIGGER IF EXISTS clear_allocations_on_category_change;
DROP TRIGGER IF EXISTS clear_allocations_on_kind_change;
DROP TRIGGER IF EXISTS transaction_links_delete;
DROP TRIGGER IF EXISTS transaction_links_share_update;
DROP TRIGGER IF EXISTS trg_transactions_flow_insert;
DROP TRIGGER IF EXISTS trg_transactions_flow_update;
DROP VIEW IF EXISTS category_transactions;
DROP VIEW IF EXISTS v_cash_rows;
DROP VIEW IF EXISTS v_income_rows;
DROP VIEW IF EXISTS v_spend_rows;
CREATE TABLE transactions_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  account_number TEXT NOT NULL,
  date TEXT NOT NULL,
  processed_date TEXT NOT NULL,
  original_amount REAL NOT NULL,
  original_currency TEXT NOT NULL,
  charged_amount REAL NOT NULL,
  charged_currency TEXT,
  description TEXT NOT NULL,
  memo TEXT,
  type TEXT NOT NULL CHECK(type IN ('normal','installments')),
  status TEXT NOT NULL CHECK(status IN ('completed','pending')),
  identifier TEXT,
  installment_number INTEGER,
  installment_total INTEGER,
  category_id INTEGER REFERENCES categories(id),
  category_source TEXT CHECK(category_source IN ('ai','user')),
  provider TEXT NOT NULL,
  sync_run_id INTEGER NOT NULL REFERENCES sync_runs(id),
  dedup_hash TEXT NOT NULL,
  dedup_sequence INTEGER NOT NULL DEFAULT 0,
  kind TEXT NOT NULL DEFAULT 'expense' CHECK(kind IN ('expense','income','transfer')),
  needs_review INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')), ai_confidence INTEGER, is_excluded INTEGER NOT NULL DEFAULT 0, credential_id INTEGER REFERENCES bank_credentials(id) ON DELETE SET NULL, owner TEXT, business_share_pct INTEGER NOT NULL DEFAULT 0
  CHECK (business_share_pct BETWEEN 0 AND 100), personal_amount REAL GENERATED ALWAYS AS (
  CASE WHEN business_share_pct > 0
       THEN ROUND(charged_amount * (100 - business_share_pct) / 100.0, 2)
       ELSE charged_amount END
) VIRTUAL, flow_type TEXT NOT NULL DEFAULT 'expense'
  CHECK (flow_type IN (
    'expense','income','refund','transfer_internal','transfer_external','investment','loan_drawdown','loan_repayment','fee'
  )), linked_txn_id INTEGER, transfer_pair_id INTEGER, linked_planned_id INTEGER, pairing_locked INTEGER NOT NULL DEFAULT 0, account_id INTEGER REFERENCES accounts(id) ON DELETE SET NULL, origin TEXT NOT NULL DEFAULT 'sync', import_batch_id INTEGER REFERENCES import_batches(id) ON DELETE SET NULL, import_row_index INTEGER, kind_source TEXT NOT NULL DEFAULT 'sync', memo_source TEXT NOT NULL DEFAULT 'bank', category_origin TEXT NOT NULL DEFAULT 'none', adopted_at TEXT, merchant_key TEXT, merchant_key_version INTEGER NOT NULL DEFAULT 2, category_confidence REAL, category_reasons_json TEXT, dedup_hash_legacy TEXT, external_source TEXT, external_id TEXT, payee_id INTEGER REFERENCES payees(id) ON DELETE SET NULL, deleted_at TEXT, description_source TEXT NOT NULL DEFAULT 'bank', destination_id INTEGER,
  UNIQUE(workspace_id, dedup_hash, dedup_sequence)
);
INSERT INTO transactions_new ("id", "workspace_id", "account_number", "date", "processed_date", "original_amount", "original_currency", "charged_amount", "charged_currency", "description", "memo", "type", "status", "identifier", "installment_number", "installment_total", "category_id", "category_source", "provider", "sync_run_id", "dedup_hash", "dedup_sequence", "kind", "needs_review", "created_at", "updated_at", "ai_confidence", "is_excluded", "credential_id", "owner", "business_share_pct", "flow_type", "linked_txn_id", "transfer_pair_id", "linked_planned_id", "pairing_locked", "account_id", "origin", "import_batch_id", "import_row_index", "kind_source", "memo_source", "category_origin", "adopted_at", "merchant_key", "merchant_key_version", "category_confidence", "category_reasons_json", "dedup_hash_legacy", "external_source", "external_id", "payee_id", "deleted_at", "description_source", "destination_id") SELECT "id", "workspace_id", "account_number", "date", "processed_date", "original_amount", "original_currency", "charged_amount", "charged_currency", "description", "memo", "type", "status", "identifier", "installment_number", "installment_total", "category_id", "category_source", "provider", "sync_run_id", "dedup_hash", "dedup_sequence", "kind", "needs_review", "created_at", "updated_at", "ai_confidence", "is_excluded", "credential_id", "owner", "business_share_pct", "flow_type", "linked_txn_id", "transfer_pair_id", "linked_planned_id", "pairing_locked", "account_id", "origin", "import_batch_id", "import_row_index", "kind_source", "memo_source", "category_origin", "adopted_at", "merchant_key", "merchant_key_version", "category_confidence", "category_reasons_json", "dedup_hash_legacy", "external_source", "external_id", "payee_id", "deleted_at", "description_source", "destination_id" FROM transactions;
DROP TABLE transactions;
ALTER TABLE transactions_new RENAME TO transactions;
CREATE INDEX idx_transactions_account_amount ON transactions(workspace_id, account_number, charged_amount);
CREATE INDEX idx_transactions_category ON transactions(category_id);
CREATE INDEX idx_transactions_credential ON transactions(credential_id);
CREATE INDEX idx_transactions_date ON transactions(date);
CREATE INDEX idx_transactions_dedup_hash ON transactions(dedup_hash);
CREATE INDEX idx_transactions_dedup_legacy
  ON transactions(workspace_id, dedup_hash_legacy, dedup_sequence);
CREATE INDEX idx_transactions_deleted ON transactions(workspace_id, deleted_at)
  WHERE deleted_at IS NOT NULL;
CREATE INDEX idx_transactions_destination ON transactions(workspace_id, destination_id);
CREATE UNIQUE INDEX idx_transactions_external_id
  ON transactions(workspace_id, external_source, external_id)
  WHERE external_id IS NOT NULL;
CREATE INDEX idx_transactions_flow_type ON transactions(workspace_id, flow_type);
CREATE INDEX idx_transactions_home_rows
  ON transactions(workspace_id, status, is_excluded, flow_type, date);
CREATE INDEX idx_transactions_import_batch ON transactions(workspace_id, import_batch_id);
CREATE INDEX idx_transactions_kind ON transactions(kind);
CREATE INDEX idx_transactions_linked ON transactions(workspace_id, linked_txn_id);
CREATE INDEX idx_transactions_needs_review ON transactions(needs_review);
CREATE INDEX idx_transactions_origin ON transactions(workspace_id, origin);
CREATE INDEX idx_transactions_payee ON transactions(workspace_id, payee_id);
CREATE INDEX idx_transactions_transfer_pair ON transactions(workspace_id, transfer_pair_id);
CREATE INDEX idx_transactions_workspace_date ON transactions(workspace_id, date);
CREATE INDEX idx_transactions_workspace_excluded
  ON transactions(workspace_id, is_excluded);
CREATE INDEX idx_transactions_workspace_open
  ON transactions(workspace_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_transactions_ws_account_date ON transactions(workspace_id, account_id, date);
CREATE INDEX idx_transactions_ws_category_date ON transactions(workspace_id, category_id, date);
CREATE INDEX idx_transactions_ws_date_excluded ON transactions(workspace_id, date, is_excluded);
CREATE INDEX idx_transactions_ws_flow_date ON transactions(workspace_id, flow_type, date);
CREATE INDEX idx_transactions_ws_merchant ON transactions(workspace_id, merchant_key);
CREATE TRIGGER clear_allocations_on_category_change AFTER UPDATE OF category_id ON transactions
WHEN NEW.category_id IS NOT OLD.category_id BEGIN
  DELETE FROM transaction_allocations WHERE transaction_id=NEW.id;
END;
CREATE TRIGGER clear_allocations_on_kind_change AFTER UPDATE OF kind ON transactions
WHEN NEW.kind IS NOT OLD.kind BEGIN
  DELETE FROM transaction_allocations WHERE transaction_id=NEW.id;
END;
CREATE TRIGGER transaction_links_delete BEFORE DELETE ON transactions
WHEN EXISTS (SELECT 1 FROM transaction_links WHERE credit_id = OLD.id OR expense_id = OLD.id)
BEGIN
  UPDATE transactions SET
    kind = (SELECT prev_kind FROM transaction_links WHERE expense_id = OLD.id),
    category_id = (SELECT prev_category_id FROM transaction_links WHERE expense_id = OLD.id),
    business_share_pct = (SELECT prev_business_share_pct FROM transaction_links WHERE expense_id = OLD.id),
    updated_at = datetime('now')
  WHERE id IN (SELECT credit_id FROM transaction_links WHERE expense_id = OLD.id);
  DELETE FROM transaction_links WHERE credit_id = OLD.id OR expense_id = OLD.id;
END;
CREATE TRIGGER transaction_links_share_update AFTER UPDATE OF business_share_pct ON transactions
WHEN EXISTS (SELECT 1 FROM transaction_links WHERE expense_id = NEW.id)
BEGIN
  UPDATE transactions SET business_share_pct = NEW.business_share_pct
  WHERE id IN (SELECT credit_id FROM transaction_links WHERE expense_id = NEW.id)
    AND business_share_pct != NEW.business_share_pct;
END;
CREATE TRIGGER trg_transactions_flow_insert
AFTER INSERT ON transactions
WHEN NEW.flow_type IN ('expense','income','transfer_internal') AND NEW.pairing_locked = 0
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
CREATE VIEW category_transactions AS
SELECT t.id,t.workspace_id,t.account_number,t.date,t.processed_date,t.original_amount,t.original_currency,
 CASE WHEN a.transaction_id IS NULL THEN t.charged_amount ELSE -a.amount_cents / 100.0 END AS charged_amount,
 CASE WHEN a.transaction_id IS NULL THEN t.personal_amount
      WHEN t.business_share_pct > 0 THEN ROUND((-a.amount_cents / 100.0) * (100 - t.business_share_pct) / 100.0, 2)
      ELSE -a.amount_cents / 100.0 END AS personal_amount,
 t.charged_currency,t.description,t.memo,t.type,t.status,t.identifier,t.installment_number,t.installment_total,
 CASE WHEN a.transaction_id IS NULL THEN t.category_id ELSE a.category_id END AS category_id,t.category_source,t.provider,t.sync_run_id,t.dedup_hash,t.dedup_sequence,
 t.kind,t.needs_review,t.created_at,t.updated_at,t.ai_confidence,t.is_excluded,t.credential_id,t.owner
FROM transactions t LEFT JOIN transaction_allocations a ON a.transaction_id=t.id AND t.kind='expense';
CREATE VIEW v_cash_rows AS
SELECT
  id AS transaction_id,
  workspace_id,
  account_number,
  date,
  provider,
  kind,
  flow_type,
  charged_amount,
  CASE WHEN flow_type IN ('transfer_internal','loan_drawdown') THEN 0 ELSE charged_amount END AS cash_amount
FROM transactions
WHERE status = 'completed'
  AND is_excluded = 0
  AND deleted_at IS NULL
  AND UPPER(COALESCE(charged_currency, original_currency, 'ILS')) = 'ILS';
CREATE VIEW v_income_rows AS
SELECT
  ct.workspace_id AS workspace_id,
  ct.id AS transaction_id,
  ct.account_number AS account_number,
  ct.date AS date,
  ct.provider AS provider,
  ct.category_id AS category_id,
  ct.personal_amount AS personal_amount,
  ct.description AS description,
  ct.owner AS owner,
  ct.charged_amount AS charged_amount,
  ct.credential_id AS credential_id,
  t.merchant_key AS merchant_key
FROM category_transactions ct
JOIN transactions t ON t.id = ct.id
WHERE ct.status = 'completed'
  AND ct.is_excluded = 0
  AND t.deleted_at IS NULL
  AND t.flow_type = 'income'
  AND ct.charged_amount <> 0
  AND UPPER(COALESCE(ct.charged_currency, ct.original_currency, 'ILS')) = 'ILS';
CREATE VIEW v_spend_rows AS
SELECT
  ct.workspace_id AS workspace_id,
  ct.id AS transaction_id,
  ct.account_number AS account_number,
  ct.date AS date,
  ct.provider AS provider,
  CASE WHEN t.flow_type = 'refund'
       THEN COALESCE(
         (SELECT a.category_id FROM transaction_allocations a
          WHERE a.transaction_id = p.id ORDER BY a.amount_cents DESC LIMIT 1),
         p.category_id,
         ct.category_id)
       ELSE ct.category_id END AS category_id,
  ct.personal_amount AS personal_amount,
  -ct.personal_amount AS spend,
  ct.description AS description,
  ct.owner AS owner,
  ct.charged_amount AS charged_amount,
  ct.kind AS kind,
  t.flow_type AS flow_type,
  ct.credential_id AS credential_id,
  t.merchant_key AS merchant_key
FROM category_transactions ct
JOIN transactions t ON t.id = ct.id
LEFT JOIN transactions p ON p.id = t.linked_txn_id
WHERE ct.status = 'completed'
  AND ct.is_excluded = 0
  AND t.deleted_at IS NULL
  AND p.deleted_at IS NULL
  AND t.flow_type IN ('expense','refund','loan_repayment','fee')
  AND ct.charged_amount <> 0
  AND UPPER(COALESCE(ct.charged_currency, ct.original_currency, 'ILS')) = 'ILS';
