# Schema map

The database is SQLite (SQLCipher) and the source of truth is
`src/server/db/migrations/*.sql`. This page is the readable map; the migrations win on any
difference. The complete column and foreign-key reference is generated from the live migrator in
[schema-reference.md](schema-reference.md) (`npm run docs:schema`; `check:schema-docs` keeps it
current).

## Core money path

```mermaid
erDiagram
  workspaces ||--o{ workspace_members : has
  workspaces ||--o{ profiles : has
  workspaces ||--o{ accounts : has
  workspaces ||--o{ transactions : has
  accounts ||--o{ transactions : posts
  accounts ||--o{ account_balances : has
  transactions ||--o{ transaction_allocations : splits
  transactions ||--o{ transaction_tags : tagged
  transactions ||--o{ transaction_links : links
  categories ||--o{ transactions : classifies
  categories ||--o{ transaction_allocations : classifies
  sync_runs ||--o{ transactions : imports
  bank_credentials ||--o{ sync_runs : drives

  transactions {
    int id PK
    int workspace_id
    text account_number
    int account_id
    text date
    real original_amount
    text original_currency
    real charged_amount
    text charged_currency
    text description
    text kind
    text flow_type
    text status
    int category_id
    int is_excluded
    text deleted_at
    int needs_review
  }
  transaction_allocations {
    int transaction_id FK
    int position
    int category_id
    int amount_cents
  }
  account_balances {
    int workspace_id
    int account_id
    real balance
    real drift
    text source
    text as_of
  }
```

## Tables by area

| Area | Tables |
| ---- | ------ |
| Identity and workspace | `workspaces`, `workspace_members`, `workspace_member_links`, `profiles`, `workspace_settings`, `app_users`, `user_sessions`, `access_audit` |
| Money | `transactions`, `transaction_allocations`, `transaction_tags`, `transaction_links`, `transaction_edit_history`, `reconcile_undo`, `account_balances`, `accounts`, `account_aliases`, `account_shares`, `categories`, `rules`, `category_corrections` |
| Import and sync | `sync_runs`, `provider_health`, `import_batches`, `import_batch_rows`, `import_profiles`, `sheet_imports`, `idempotency_keys`, `import_pending` |
| Planning | `budgets`, `budget_lines`, `budget_periods`, `planned_items`, `periodic_expenses`, `periodic_dismissed`, `manual_recurring`, `goals`, `goal_rules`, `commitments` |
| Assets and cover | `assets`, `asset_snapshots`, `holding_trades`, `tax_lots`, `tax_sales`, `tax_dividends`, `insurance_policies`, `insurance_documents`, `pension_reports`, `pension_sync_logs` |
| Household | `person_loans`, `person_loan_events`, `external_payments`, `external_account_links`, `care_costs`, `child_support`, `managed_persons`, `expense_shares`, `settle_entries` |
| Knowledge and AI | `vault_documents`, `document_inbox`, `decision_log`, `insight_state`, `insight_snapshots`, `dismissed_suggestions`, `pip_threads`, `pip_messages`, `pip_memory`, `pip_briefings` |
| Operations | `jobs`, `job_attempts`, `metrics_daily`, `audit_log`, `control_audit`, `provider_health`, `access_audit` |

## Rules

- Every workspace table carries `workspace_id`; `deleteWorkspace` wipes it by cascade, except
  `access_audit` which is deleted explicitly. `npm run check:export-wipe` proves the coverage.
- Transactions are soft-deleted with `deleted_at`; totals exclude a deleted or `is_excluded` row.
- `charged_currency` defaults to the original currency. A non-ILS row is excluded from ILS totals;
  a missing rate keeps the foreign amount instead of inventing a rate.
- `transaction_allocations.amount_cents` is a positive absolute agorot amount; the sum must equal
  `ABS(ROUND(charged_amount * 100))`. `npm run check:data-integrity` enforces it.
- `account_balances` has one linked row per account and one legacy row per provider + number; the
  write rule is in `src/server/db/queries/balance-upsert.ts`.
- Migrations are forward-only; see `docs/qa/migrations.md`.

## Reading the live schema

See [qa/database-maintenance.md](qa/database-maintenance.md) for the size budget, VACUUM guide and
the 100k-row query benchmark.

```bash
npm run check:migrations
npm run check:export-wipe
sqlite3 data/penny.db ".schema transactions"   # after opening with the app key/SQLCipher
```
