-- The normalized spend view gains the columns every report needs, so screens stop reaching into
-- `transactions` and losing the deleted / foreign-currency / refund / business-share rules.
-- Column order keeps the existing names first; SELECTs by name are unaffected.
DROP VIEW IF EXISTS v_spend_rows;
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

-- Income has the same deleted / foreign-currency / business-share rules as spending. Refunds are
-- deliberately absent: a refund is negative spending, never income.
DROP VIEW IF EXISTS v_income_rows;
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

