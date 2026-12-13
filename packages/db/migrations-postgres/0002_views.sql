-- Penny v3.0 PostgreSQL views
-- Handwritten from the frozen v2.2 views; keep the columns and filters identical.
-- Applied after 0001_baseline.sql and before 0003_rls.sql.

BEGIN;

CREATE OR REPLACE VIEW "category_transactions" WITH (security_invoker = true) AS
SELECT
  t.id,
  t.workspace_id,
  t.account_number,
  t.date,
  t.processed_date,
  t.original_amount,
  t.original_currency,
  CASE WHEN a.transaction_id IS NULL THEN t.charged_amount ELSE -a.amount_cents / 100.0 END AS charged_amount,
  CASE
    WHEN a.transaction_id IS NULL THEN t.personal_amount
    WHEN t.business_share_pct > 0 THEN ROUND((-a.amount_cents / 100.0) * (100 - t.business_share_pct) / 100.0, 2)
    ELSE -a.amount_cents / 100.0
  END AS personal_amount,
  t.charged_currency,
  t.description,
  t.memo,
  t.type,
  t.status,
  t.identifier,
  t.installment_number,
  t.installment_total,
  CASE WHEN a.transaction_id IS NULL THEN t.category_id ELSE a.category_id END AS category_id,
  t.category_source,
  t.provider,
  t.sync_run_id,
  t.dedup_hash,
  t.dedup_sequence,
  t.kind,
  t.needs_review,
  t.created_at,
  t.updated_at,
  t.ai_confidence,
  t.is_excluded,
  t.credential_id,
  t.owner
FROM transactions t
LEFT JOIN transaction_allocations a
  ON a.transaction_id = t.id AND t.kind = 'expense';

CREATE OR REPLACE VIEW "v_cash_rows" WITH (security_invoker = true) AS
SELECT
  id AS transaction_id,
  workspace_id,
  account_number,
  date,
  provider,
  kind,
  flow_type,
  charged_amount,
  CASE WHEN flow_type IN ('transfer_internal', 'loan_drawdown') THEN 0 ELSE charged_amount END AS cash_amount
FROM transactions
WHERE status = 'completed'
  AND NOT is_excluded
  AND deleted_at IS NULL
  AND UPPER(COALESCE(charged_currency, original_currency, 'ILS')) = 'ILS';

CREATE OR REPLACE VIEW "v_income_rows" WITH (security_invoker = true) AS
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
  AND NOT ct.is_excluded
  AND t.deleted_at IS NULL
  AND t.flow_type = 'income'
  AND ct.charged_amount <> 0
  AND UPPER(COALESCE(ct.charged_currency, ct.original_currency, 'ILS')) = 'ILS';

CREATE OR REPLACE VIEW "v_spend_rows" WITH (security_invoker = true) AS
SELECT
  ct.workspace_id AS workspace_id,
  ct.id AS transaction_id,
  ct.account_number AS account_number,
  ct.date AS date,
  ct.provider AS provider,
  CASE
    WHEN t.flow_type = 'refund' THEN COALESCE(
      (
        SELECT a.category_id
        FROM transaction_allocations a
        WHERE a.transaction_id = p.id
        ORDER BY a.amount_cents DESC
        LIMIT 1
      ),
      p.category_id,
      ct.category_id
    )
    ELSE ct.category_id
  END AS category_id,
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
  AND NOT ct.is_excluded
  AND t.deleted_at IS NULL
  AND p.deleted_at IS NULL
  AND t.flow_type IN ('expense', 'refund', 'loan_repayment', 'fee')
  AND ct.charged_amount <> 0
  AND UPPER(COALESCE(ct.charged_currency, ct.original_currency, 'ILS')) = 'ILS';

COMMIT;
