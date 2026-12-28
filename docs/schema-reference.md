# Schema reference

Generated from `src/server/db/migrations/*.sql` by `npm run docs:schema`. Do not edit by hand;
run the command after a migration. The migrations win on any difference.

126 table(s).

## Index

| Table | Columns | Foreign keys |
| --- | --- | --- |
| `_migrations` | 3 | 0 |
| `access_attempts` | 3 | 0 |
| `access_audit` | 5 | 0 |
| `access_ip_attempts` | 3 | 0 |
| `account_aliases` | 4 | 2 |
| `account_balances` | 9 | 2 |
| `account_shares` | 6 | 2 |
| `accounts` | 15 | 1 |
| `api_tokens` | 9 | 1 |
| `app_users` | 11 | 0 |
| `asset_snapshots` | 6 | 1 |
| `assets` | 31 | 1 |
| `audit_log` | 11 | 1 |
| `bank_credentials` | 14 | 1 |
| `budget_lines` | 11 | 2 |
| `budget_periods` | 9 | 1 |
| `budgets` | 10 | 2 |
| `calendar_reminders` | 8 | 1 |
| `care_costs` | 9 | 1 |
| `categories` | 13 | 2 |
| `category_corrections` | 9 | 3 |
| `child_support` | 9 | 1 |
| `child_support_payments` | 6 | 1 |
| `commitments` | 12 | 1 |
| `control_audit` | 7 | 2 |
| `credit_scores` | 7 | 1 |
| `decision_log` | 10 | 1 |
| `device_tokens` | 6 | 1 |
| `dismissed_suggestions` | 3 | 1 |
| `document_inbox` | 19 | 2 |
| `excluded_merchants` | 5 | 1 |
| `expense_shares` | 9 | 1 |
| `external_account_links` | 10 | 2 |
| `external_payments` | 10 | 1 |
| `flow_matches` | 9 | 1 |
| `funds_cache` | 3 | 0 |
| `generic_descriptions` | 3 | 1 |
| `goal_account_links` | 4 | 2 |
| `goal_links` | 4 | 2 |
| `goal_rules` | 10 | 2 |
| `goals` | 8 | 1 |
| `holding_trades` | 10 | 2 |
| `idempotency_keys` | 10 | 1 |
| `import_batch_rows` | 9 | 2 |
| `import_batches` | 27 | 3 |
| `import_pending` | 12 | 1 |
| `import_profiles` | 4 | 1 |
| `insight_snapshots` | 5 | 1 |
| `insight_state` | 5 | 1 |
| `insurance_documents` | 10 | 2 |
| `insurance_policies` | 21 | 1 |
| `job_attempts` | 7 | 1 |
| `jobs` | 22 | 1 |
| `legacy_notes` | 3 | 1 |
| `managed_persons` | 10 | 2 |
| `manual_recurring` | 11 | 1 |
| `manual_recurring_txns` | 2 | 2 |
| `market_watchlist` | 3 | 1 |
| `mcp_drafts` | 10 | 1 |
| `member_budgets` | 7 | 2 |
| `merchant_categories` | 9 | 2 |
| `metrics_daily` | 5 | 0 |
| `net_worth_daily` | 3 | 1 |
| `net_worth_manual` | 3 | 1 |
| `onboarding_events` | 6 | 1 |
| `onboarding_progress` | 9 | 1 |
| `payee_aliases` | 6 | 2 |
| `payees` | 7 | 2 |
| `pending_file_cleanup` | 5 | 0 |
| `pension_connections` | 13 | 1 |
| `pension_reports` | 11 | 1 |
| `pension_sync_logs` | 9 | 1 |
| `periodic_dismissed` | 2 | 1 |
| `periodic_expenses` | 8 | 1 |
| `person_loan_events` | 9 | 3 |
| `person_loans` | 9 | 1 |
| `pip_agent_runs` | 15 | 2 |
| `pip_approvals` | 10 | 2 |
| `pip_briefings` | 10 | 1 |
| `pip_consents` | 5 | 1 |
| `pip_eval_runs` | 8 | 1 |
| `pip_feedback` | 7 | 3 |
| `pip_memory` | 11 | 2 |
| `pip_messages` | 15 | 2 |
| `pip_threads` | 10 | 2 |
| `pip_tool_calls` | 13 | 3 |
| `planned_items` | 17 | 3 |
| `price_alerts` | 9 | 1 |
| `profiles` | 8 | 1 |
| `property_index_cache` | 3 | 0 |
| `provider_health` | 6 | 2 |
| `quotes_cache` | 3 | 0 |
| `reconcile_dismissed` | 4 | 1 |
| `reconcile_undo` | 4 | 1 |
| `resource_snapshots` | 10 | 1 |
| `rules` | 14 | 2 |
| `runtime_locks` | 6 | 0 |
| `savings_done` | 4 | 1 |
| `settings` | 3 | 0 |
| `settle_entries` | 6 | 1 |
| `sheet_import_rows` | 2 | 1 |
| `sheet_imports` | 5 | 1 |
| `sms_proposals` | 5 | 1 |
| `sync_runs` | 15 | 2 |
| `synced_preferences` | 6 | 1 |
| `tax_dividends` | 9 | 2 |
| `tax_lots` | 12 | 2 |
| `tax_sales` | 11 | 2 |
| `transaction_allocations` | 4 | 2 |
| `transaction_edit_history` | 5 | 1 |
| `transaction_links` | 8 | 3 |
| `transaction_receipts` | 8 | 1 |
| `transaction_tags` | 3 | 2 |
| `transaction_tasks` | 4 | 2 |
| `transactions` | 55 | 7 |
| `transfer_destinations` | 9 | 2 |
| `two_factor_challenges` | 6 | 1 |
| `user_sessions` | 7 | 1 |
| `vault_documents` | 14 | 1 |
| `watch_only_wallets` | 10 | 1 |
| `webhook_deliveries` | 11 | 2 |
| `webhook_endpoints` | 7 | 1 |
| `workspace_member_links` | 3 | 2 |
| `workspace_members` | 3 | 2 |
| `workspace_settings` | 4 | 1 |
| `workspaces` | 8 | 0 |

## _migrations

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `name` | TEXT | no | - | - |
| `applied_at` | TEXT | no | `datetime('now')` | - |

## access_attempts

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `username` | TEXT | yes | - | yes |
| `failures` | INTEGER | no | `0` | - |
| `blocked_until` | INTEGER | no | `0` | - |

## access_audit

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `user_id` | INTEGER | yes | - | - |
| `action` | TEXT | no | - | - |
| `workspace_id` | INTEGER | yes | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |

## access_ip_attempts

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `ip` | TEXT | yes | - | yes |
| `failures` | INTEGER | no | `0` | - |
| `blocked_until` | INTEGER | no | `0` | - |

## account_aliases

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `workspace_id` | INTEGER | no | - | yes |
| `account_id` | INTEGER | no | - | - |
| `alias` | TEXT | no | - | - |
| `normalized_alias` | TEXT | no | - | yes |

Foreign keys:

- `account_id` → `accounts.id` (on delete CASCADE, on update NO ACTION)
- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## account_balances

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `workspace_id` | INTEGER | no | - | - |
| `provider` | TEXT | no | - | - |
| `account_number` | TEXT | no | - | - |
| `balance` | REAL | no | - | - |
| `updated_at` | TEXT | no | `datetime('now')` | - |
| `drift` | REAL | yes | - | - |
| `account_id` | INTEGER | yes | - | - |
| `source` | TEXT | no | `'sync'` | - |
| `as_of` | TEXT | yes | - | - |

Foreign keys:

- `account_id` → `accounts.id` (on delete SET NULL, on update NO ACTION)
- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## account_shares

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `account_id` | INTEGER | no | - | - |
| `owner_member_id` | TEXT | yes | - | - |
| `visibility` | TEXT | no | `'shared'` | - |
| `updated_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `account_id` → `accounts.id` (on delete CASCADE, on update NO ACTION)
- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## accounts

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `provider` | TEXT | no | - | - |
| `kind` | TEXT | no | - | - |
| `number` | TEXT | no | - | - |
| `label` | TEXT | no | - | - |
| `currency` | TEXT | no | `'ILS'` | - |
| `is_manual` | INTEGER | no | `0` | - |
| `archived` | INTEGER | no | `0` | - |
| `created_at` | TEXT | no | `datetime('now')` | - |
| `updated_at` | TEXT | no | `datetime('now')` | - |
| `ownership_share_pct` | REAL | no | `100` | - |
| `origin` | TEXT | no | `'self'` | - |
| `card_charge_day` | INTEGER | yes | - | - |
| `card_posting_days` | INTEGER | no | `0` | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## api_tokens

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `name` | TEXT | no | - | - |
| `token_hash` | TEXT | no | - | - |
| `token_prefix` | TEXT | no | - | - |
| `scopes_json` | TEXT | no | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |
| `last_used_at` | TEXT | yes | - | - |
| `revoked_at` | TEXT | yes | - | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## app_users

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `name` | TEXT | no | - | - |
| `username` | TEXT | no | - | - |
| `password_hash` | TEXT | no | - | - |
| `is_admin` | INTEGER | no | `0` | - |
| `disabled` | INTEGER | no | `0` | - |
| `totp_secret` | TEXT | yes | - | - |
| `totp_enabled` | INTEGER | no | `0` | - |
| `totp_last_step` | INTEGER | yes | - | - |
| `totp_recovery` | TEXT | yes | - | - |
| `totp_enabled_at` | TEXT | yes | - | - |

## asset_snapshots

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `asset_id` | INTEGER | no | - | yes |
| `date` | TEXT | no | - | yes |
| `value_ils` | REAL | no | - | - |
| `cost_basis_ils` | REAL | yes | - | - |
| `value_native` | REAL | yes | - | - |
| `currency` | TEXT | yes | - | - |

Foreign keys:

- `asset_id` → `assets.id` (on delete CASCADE, on update NO ACTION)

## assets

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `name` | TEXT | no | - | - |
| `type` | TEXT | no | - | - |
| `currency` | TEXT | no | `'ILS'` | - |
| `symbol` | TEXT | yes | - | - |
| `quantity` | REAL | yes | - | - |
| `manual_value` | REAL | yes | - | - |
| `cost_basis` | REAL | yes | - | - |
| `liquid` | INTEGER | no | `1` | - |
| `is_liability` | INTEGER | no | `0` | - |
| `note` | TEXT | yes | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |
| `fee_deposit` | REAL | yes | - | - |
| `fee_balance` | REAL | yes | - | - |
| `monthly_deposit` | REAL | yes | - | - |
| `interest_rate` | REAL | yes | - | - |
| `monthly_payment` | REAL | yes | - | - |
| `fund_id` | INTEGER | yes | - | - |
| `fund_source` | TEXT | yes | - | - |
| `city` | TEXT | yes | - | - |
| `street` | TEXT | yes | - | - |
| `rooms` | REAL | yes | - | - |
| `size_m2` | REAL | yes | - | - |
| `purchase_price` | REAL | yes | - | - |
| `purchase_month` | TEXT | yes | - | - |
| `details` | TEXT | yes | - | - |
| `cost_fx` | REAL | yes | - | - |
| `ownership_share_pct` | REAL | no | `100` | - |
| `origin` | TEXT | no | `'self'` | - |
| `expires_on` | TEXT | yes | - | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## audit_log

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | yes | - | - |
| `actor` | TEXT | no | `'system'` | - |
| `action` | TEXT | no | - | - |
| `entity_type` | TEXT | no | - | - |
| `entity_id` | TEXT | yes | - | - |
| `request_id` | TEXT | yes | - | - |
| `before_json` | TEXT | yes | - | - |
| `after_json` | TEXT | yes | - | - |
| `amount_cents` | INTEGER | yes | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## bank_credentials

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `provider` | TEXT | no | - | - |
| `label` | TEXT | no | `''` | - |
| `credentials_encrypted` | BLOB | no | - | - |
| `iv` | BLOB | no | - | - |
| `auth_tag` | BLOB | no | - | - |
| `requires_manual_two_factor` | INTEGER | no | `0` | - |
| `created_at` | TEXT | no | `datetime('now')` | - |
| `updated_at` | TEXT | no | `datetime('now')` | - |
| `consented_at` | TEXT | yes | - | - |
| `consented_by` | TEXT | yes | - | - |
| `credential_owner_profile_id` | TEXT | yes | - | - |
| `credential_visibility` | TEXT | no | `'shared'` | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## budget_lines

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `period` | TEXT | no | - | - |
| `category_id` | INTEGER | no | - | - |
| `base_amount` | REAL | no | `0` | - |
| `carry_in` | REAL | no | `0` | - |
| `moves` | REAL | no | `0` | - |
| `created_at` | TEXT | no | `datetime('now')` | - |
| `updated_at` | TEXT | no | `datetime('now')` | - |
| `goal_amount` | REAL | yes | - | - |
| `goal_due` | TEXT | yes | - | - |

Foreign keys:

- `category_id` → `categories.id` (on delete NO ACTION, on update NO ACTION)
- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## budget_periods

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `period` | TEXT | no | - | - |
| `start_day` | INTEGER | no | - | - |
| `from_date` | TEXT | no | - | - |
| `to_date` | TEXT | no | - | - |
| `status` | TEXT | no | `'open'` | - |
| `closed_at` | TEXT | yes | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## budgets

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `category_id` | INTEGER | no | - | - |
| `monthly_amount` | REAL | no | - | - |
| `is_auto` | INTEGER | no | `1` | - |
| `created_at` | TEXT | no | `datetime('now')` | - |
| `updated_at` | TEXT | no | `datetime('now')` | - |
| `rollover_rule` | TEXT | no | `'none'` | - |
| `group_label` | TEXT | yes | - | - |
| `account_scope` | TEXT | yes | - | - |

Foreign keys:

- `category_id` → `categories.id` (on delete NO ACTION, on update NO ACTION)
- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## calendar_reminders

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `title` | TEXT | no | - | - |
| `date` | TEXT | no | - | - |
| `end_date` | TEXT | yes | - | - |
| `kind` | TEXT | no | `'custom'` | - |
| `notes` | TEXT | yes | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## care_costs

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `person` | TEXT | no | - | - |
| `date` | TEXT | no | - | - |
| `category` | TEXT | no | `'other'` | - |
| `amount` | REAL | no | - | - |
| `benefit` | REAL | no | `0` | - |
| `notes` | TEXT | yes | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## categories

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `parent_id` | INTEGER | yes | - | - |
| `name` | TEXT | no | - | - |
| `color` | TEXT | no | - | - |
| `icon` | TEXT | yes | - | - |
| `kind` | TEXT | no | `'expense'` | - |
| `budget_mode` | TEXT | no | `'budgeted'` | - |
| `description` | TEXT | yes | - | - |
| `need_type` | TEXT | no | `'want'` | - |
| `cost_type` | TEXT | no | `'variable'` | - |
| `key` | TEXT | yes | - | - |
| `vat_deductible` | INTEGER | no | `1` | - |

Foreign keys:

- `parent_id` → `categories.id` (on delete SET NULL, on update NO ACTION)
- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## category_corrections

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `merchant_key` | TEXT | no | - | - |
| `description` | TEXT | no | - | - |
| `ai_category_id` | INTEGER | no | - | - |
| `user_category_id` | INTEGER | no | - | - |
| `kind` | TEXT | no | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |
| `times` | INTEGER | no | `1` | - |

Foreign keys:

- `user_category_id` → `categories.id` (on delete CASCADE, on update NO ACTION)
- `ai_category_id` → `categories.id` (on delete CASCADE, on update NO ACTION)
- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## child_support

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `payer` | TEXT | no | - | - |
| `recipient` | TEXT | no | - | - |
| `start_date` | TEXT | no | - | - |
| `base_monthly` | REAL | no | - | - |
| `annual_index_pct` | REAL | no | `0` | - |
| `notes` | TEXT | yes | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## child_support_payments

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `support_id` | INTEGER | no | - | - |
| `paid_at` | TEXT | no | - | - |
| `amount` | REAL | no | - | - |
| `notes` | TEXT | yes | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `support_id` → `child_support.id` (on delete CASCADE, on update NO ACTION)

## commitments

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `name` | TEXT | no | - | - |
| `amount` | REAL | no | - | - |
| `next_date` | TEXT | no | - | - |
| `cadence` | TEXT | no | - | - |
| `source` | TEXT | no | - | - |
| `status` | TEXT | no | `'active'` | - |
| `trial_end` | TEXT | yes | - | - |
| `series_key` | TEXT | yes | - | - |
| `previous_amount` | REAL | yes | - | - |
| `updated_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## control_audit

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `action` | TEXT | no | - | - |
| `before_json` | TEXT | no | - | - |
| `after_json` | TEXT | no | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |
| `actor_id` | INTEGER | yes | - | - |

Foreign keys:

- `actor_id` → `app_users.id` (on delete NO ACTION, on update NO ACTION)
- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## credit_scores

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `date` | TEXT | no | - | - |
| `bureau` | TEXT | no | `''` | - |
| `score` | INTEGER | no | - | - |
| `note` | TEXT | no | `''` | - |
| `created_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## decision_log

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `insight_key` | TEXT | no | - | - |
| `action` | TEXT | no | - | - |
| `expected_impact` | REAL | yes | - | - |
| `decided_at` | TEXT | no | `datetime('now')` | - |
| `review_at` | TEXT | yes | - | - |
| `outcome` | TEXT | yes | - | - |
| `measured_at` | TEXT | yes | - | - |
| `note` | TEXT | yes | - | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## device_tokens

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `name` | TEXT | no | - | - |
| `token_hash` | TEXT | no | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |
| `last_used_at` | TEXT | yes | - | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## dismissed_suggestions

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `workspace_id` | INTEGER | no | - | yes |
| `key` | TEXT | no | - | yes |
| `dismissed_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## document_inbox

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `profile_id` | INTEGER | yes | - | - |
| `file_name` | TEXT | no | - | - |
| `original_name` | TEXT | no | - | - |
| `mime` | TEXT | no | - | - |
| `size` | INTEGER | no | - | - |
| `sha256` | TEXT | no | - | - |
| `kind` | TEXT | no | `'other'` | - |
| `status` | TEXT | no | `'pending'` | - |
| `confidence` | REAL | yes | - | - |
| `extraction_json` | TEXT | yes | - | - |
| `result_json` | TEXT | yes | - | - |
| `error` | TEXT | yes | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |
| `reviewed_at` | TEXT | yes | - | - |
| `applied_at` | TEXT | yes | - | - |
| `consent` | INTEGER | no | `0` | - |
| `used_ai` | INTEGER | no | `0` | - |

Foreign keys:

- `profile_id` → `profiles.id` (on delete SET NULL, on update NO ACTION)
- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## excluded_merchants

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `provider` | TEXT | no | - | - |
| `merchant_key` | TEXT | no | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## expense_shares

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `transaction_id` | INTEGER | no | - | - |
| `person` | TEXT | no | - | - |
| `amount` | REAL | no | - | - |
| `settled_at` | TEXT | yes | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |
| `description` | TEXT | yes | - | - |
| `date` | TEXT | yes | - | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## external_account_links

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `account_id` | INTEGER | no | - | - |
| `source` | TEXT | no | - | - |
| `connection_id` | TEXT | yes | - | - |
| `external_account_id` | TEXT | no | - | - |
| `institution` | TEXT | yes | - | - |
| `currency` | TEXT | yes | - | - |
| `last_seen_at` | TEXT | yes | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `account_id` → `accounts.id` (on delete CASCADE, on update NO ACTION)
- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## external_payments

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `date` | TEXT | no | - | - |
| `description` | TEXT | no | - | - |
| `category` | TEXT | no | `'other'` | - |
| `amount` | REAL | no | - | - |
| `paid_by` | TEXT | no | - | - |
| `household_share_pct` | REAL | no | `50` | - |
| `notes` | TEXT | yes | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## flow_matches

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `kind` | TEXT | no | - | - |
| `primary_txn_id` | INTEGER | no | - | - |
| `other_txn_id` | INTEGER | yes | - | - |
| `before_json` | TEXT | no | - | - |
| `status` | TEXT | no | `'active'` | - |
| `created_at` | TEXT | no | `datetime('now')` | - |
| `cancelled_at` | TEXT | yes | - | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## funds_cache

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `source` | TEXT | yes | - | yes |
| `payload` | TEXT | no | - | - |
| `fetched_at` | INTEGER | no | - | - |

## generic_descriptions

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `workspace_id` | INTEGER | no | - | yes |
| `pattern` | TEXT | no | - | yes |
| `created_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## goal_account_links

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `goal_id` | INTEGER | no | - | yes |
| `account_id` | INTEGER | no | - | yes |
| `share_pct` | REAL | no | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `account_id` → `accounts.id` (on delete CASCADE, on update NO ACTION)
- `goal_id` → `goals.id` (on delete CASCADE, on update NO ACTION)

## goal_links

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `transaction_id` | INTEGER | yes | - | yes |
| `goal_id` | INTEGER | no | - | - |
| `contribution` | REAL | no | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `goal_id` → `goals.id` (on delete CASCADE, on update NO ACTION)
- `transaction_id` → `transactions.id` (on delete CASCADE, on update NO ACTION)

## goal_rules

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `goal_id` | INTEGER | no | - | - |
| `account` | TEXT | no | - | - |
| `description` | TEXT | no | - | - |
| `direction` | INTEGER | no | - | - |
| `from_date` | TEXT | no | - | - |
| `enabled` | INTEGER | no | `1` | - |
| `automatic` | INTEGER | no | `0` | - |
| `transaction_sign` | INTEGER | no | `-1` | - |

Foreign keys:

- `goal_id` → `goals.id` (on delete CASCADE, on update NO ACTION)
- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## goals

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `name` | TEXT | no | - | - |
| `target_amount` | REAL | no | - | - |
| `target_date` | TEXT | no | - | - |
| `saved_amount` | REAL | no | `0` | - |
| `kind` | TEXT | no | `'general'` | - |
| `details` | TEXT | yes | - | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## holding_trades

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `asset_id` | INTEGER | no | - | - |
| `date` | TEXT | no | - | - |
| `kind` | TEXT | no | - | - |
| `quantity` | REAL | no | - | - |
| `price` | REAL | no | - | - |
| `fee` | REAL | no | `0` | - |
| `note` | TEXT | yes | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `asset_id` → `assets.id` (on delete CASCADE, on update NO ACTION)
- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## idempotency_keys

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `workspace_id` | INTEGER | no | - | yes |
| `key` | TEXT | no | - | yes |
| `method` | TEXT | no | - | - |
| `path` | TEXT | no | - | - |
| `request_hash` | TEXT | no | - | - |
| `status` | TEXT | no | - | - |
| `response_status` | INTEGER | yes | - | - |
| `response_json` | TEXT | yes | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |
| `completed_at` | TEXT | yes | - | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## import_batch_rows

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `batch_id` | INTEGER | no | - | - |
| `transaction_id` | INTEGER | yes | - | - |
| `row_index` | INTEGER | no | - | - |
| `status` | TEXT | no | - | - |
| `reason_code` | TEXT | yes | - | - |
| `reason_detail` | TEXT | yes | - | - |
| `raw_json` | TEXT | yes | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `transaction_id` → `transactions.id` (on delete SET NULL, on update NO ACTION)
- `batch_id` → `import_batches.id` (on delete CASCADE, on update NO ACTION)

## import_batches

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `account_id` | INTEGER | yes | - | - |
| `sync_run_id` | INTEGER | yes | - | - |
| `legacy_sheet_import_id` | INTEGER | yes | - | - |
| `group_id` | TEXT | yes | - | - |
| `chunk_index` | INTEGER | yes | - | - |
| `origin` | TEXT | no | - | - |
| `file_name` | TEXT | yes | - | - |
| `file_sha256` | TEXT | yes | - | - |
| `file_size` | INTEGER | yes | - | - |
| `source_format` | TEXT | yes | - | - |
| `profile_fingerprint` | TEXT | yes | - | - |
| `mapping_json` | TEXT | yes | - | - |
| `header_json` | TEXT | yes | - | - |
| `status` | TEXT | no | - | - |
| `added` | INTEGER | no | `0` | - |
| `duplicates` | INTEGER | no | `0` | - |
| `skipped` | INTEGER | no | `0` | - |
| `errors` | INTEGER | no | `0` | - |
| `balance_as_of` | TEXT | yes | - | - |
| `balance_value` | REAL | yes | - | - |
| `client_token` | TEXT | yes | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |
| `updated_at` | TEXT | no | `datetime('now')` | - |
| `post_commit_status` | TEXT | no | `'completed'` | - |
| `post_commit_error` | TEXT | yes | - | - |

Foreign keys:

- `sync_run_id` → `sync_runs.id` (on delete SET NULL, on update NO ACTION)
- `account_id` → `accounts.id` (on delete SET NULL, on update NO ACTION)
- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## import_pending

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `path` | TEXT | no | - | - |
| `file_name` | TEXT | no | - | - |
| `file_sha256` | TEXT | yes | - | - |
| `size` | INTEGER | no | - | - |
| `mtime_ms` | INTEGER | no | - | - |
| `detected_format` | TEXT | yes | - | - |
| `reason_code` | TEXT | yes | - | - |
| `status` | TEXT | no | `'pending'` | - |
| `created_at` | TEXT | no | `datetime('now')` | - |
| `updated_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## import_profiles

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `workspace_id` | INTEGER | no | - | yes |
| `profile_key` | TEXT | no | - | yes |
| `profile_json` | TEXT | no | - | - |
| `updated_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## insight_snapshots

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `workspace_id` | INTEGER | no | - | yes |
| `kind` | TEXT | no | - | yes |
| `as_of` | TEXT | no | - | yes |
| `payload_json` | TEXT | no | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## insight_state

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `workspace_id` | INTEGER | no | - | yes |
| `key` | TEXT | no | - | yes |
| `status` | TEXT | no | - | - |
| `snoozed_until` | TEXT | yes | - | - |
| `updated_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## insurance_documents

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `policy_id` | INTEGER | no | - | - |
| `file_name` | TEXT | no | - | - |
| `original_name` | TEXT | no | - | - |
| `mime` | TEXT | no | - | - |
| `size` | INTEGER | no | - | - |
| `kind` | TEXT | no | `'policy'` | - |
| `uploaded_at` | TEXT | no | `datetime('now')` | - |
| `claim_status` | TEXT | yes | - | - |

Foreign keys:

- `policy_id` → `insurance_policies.id` (on delete CASCADE, on update NO ACTION)
- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## insurance_policies

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `name` | TEXT | no | - | - |
| `kind` | TEXT | no | - | - |
| `provider` | TEXT | yes | - | - |
| `monthly_premium` | REAL | no | - | - |
| `renewal_month` | TEXT | yes | - | - |
| `insured` | TEXT | yes | - | - |
| `policy_number` | TEXT | yes | - | - |
| `payment_account` | TEXT | yes | - | - |
| `match_pattern` | TEXT | yes | - | - |
| `start_date` | TEXT | yes | - | - |
| `end_date` | TEXT | yes | - | - |
| `coverage` | REAL | yes | - | - |
| `deductible` | REAL | yes | - | - |
| `agent_name` | TEXT | yes | - | - |
| `agent_phone` | TEXT | yes | - | - |
| `notes` | TEXT | yes | - | - |
| `archived` | INTEGER | no | `0` | - |
| `updated_at` | TEXT | yes | - | - |
| `beneficiary` | TEXT | yes | - | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## job_attempts

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `job_id` | INTEGER | no | - | yes |
| `attempt` | INTEGER | no | - | yes |
| `started_at` | TEXT | no | - | - |
| `finished_at` | TEXT | yes | - | - |
| `status` | TEXT | no | - | - |
| `error_code` | TEXT | yes | - | - |
| `duration_ms` | INTEGER | yes | - | - |

Foreign keys:

- `job_id` → `jobs.id` (on delete CASCADE, on update NO ACTION)

## jobs

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | yes | - | - |
| `type` | TEXT | no | - | - |
| `lane` | TEXT | no | - | - |
| `idempotency_key` | TEXT | yes | - | - |
| `payload_version` | INTEGER | no | `1` | - |
| `payload_json` | TEXT | no | `'{}'` | - |
| `state_json` | TEXT | no | `'{}'` | - |
| `status` | TEXT | no | `'queued'` | - |
| `priority` | INTEGER | no | `100` | - |
| `run_after` | TEXT | no | `datetime('now')` | - |
| `attempts` | INTEGER | no | `0` | - |
| `max_attempts` | INTEGER | no | `5` | - |
| `lease_owner` | TEXT | yes | - | - |
| `lease_expires_at` | TEXT | yes | - | - |
| `heartbeat_at` | TEXT | yes | - | - |
| `shadow` | INTEGER | no | `0` | - |
| `last_error_code` | TEXT | yes | - | - |
| `last_error` | TEXT | yes | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |
| `updated_at` | TEXT | no | `datetime('now')` | - |
| `completed_at` | TEXT | yes | - | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## legacy_notes

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `workspace_id` | INTEGER | yes | - | yes |
| `data` | TEXT | no | - | - |
| `updated_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## managed_persons

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `person_name` | TEXT | no | - | - |
| `guardian_user_id` | INTEGER | yes | - | - |
| `guardian_role` | TEXT | no | `'guardian'` | - |
| `poa_date` | TEXT | yes | - | - |
| `poa_status` | TEXT | no | `'pending'` | - |
| `review_date` | TEXT | yes | - | - |
| `notes` | TEXT | yes | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `guardian_user_id` → `app_users.id` (on delete SET NULL, on update NO ACTION)
- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## manual_recurring

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `name` | TEXT | no | - | - |
| `account` | TEXT | no | `''` | - |
| `currency` | TEXT | no | `'ILS'` | - |
| `cadence` | TEXT | no | - | - |
| `amount` | REAL | yes | - | - |
| `day_of_month` | INTEGER | yes | - | - |
| `start_date` | TEXT | no | - | - |
| `deleted_at` | TEXT | yes | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## manual_recurring_txns

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `series_id` | INTEGER | no | - | yes |
| `transaction_id` | INTEGER | no | - | yes |

Foreign keys:

- `transaction_id` → `transactions.id` (on delete CASCADE, on update NO ACTION)
- `series_id` → `manual_recurring.id` (on delete CASCADE, on update NO ACTION)

## market_watchlist

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `workspace_id` | INTEGER | no | - | yes |
| `symbol` | TEXT | no | - | yes |
| `added_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## mcp_drafts

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `tool` | TEXT | no | - | - |
| `args_json` | TEXT | no | - | - |
| `status` | TEXT | no | `'pending'` | - |
| `created_at` | TEXT | no | `datetime('now')` | - |
| `decided_at` | TEXT | yes | - | - |
| `decided_by` | TEXT | yes | - | - |
| `applied_at` | TEXT | yes | - | - |
| `undo_json` | TEXT | yes | - | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## member_budgets

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `member_id` | TEXT | no | - | - |
| `category_id` | INTEGER | no | - | - |
| `monthly_amount` | REAL | no | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |
| `updated_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `category_id` → `categories.id` (on delete CASCADE, on update NO ACTION)
- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## merchant_categories

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `merchant_key` | TEXT | no | - | - |
| `category_id` | INTEGER | no | - | - |
| `kind` | TEXT | no | - | - |
| `source` | TEXT | no | - | - |
| `hit_count` | INTEGER | no | `0` | - |
| `created_at` | TEXT | no | `datetime('now')` | - |
| `updated_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `category_id` → `categories.id` (on delete NO ACTION, on update NO ACTION)
- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## metrics_daily

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `day` | TEXT | no | - | yes |
| `name` | TEXT | no | - | yes |
| `labels_json` | TEXT | no | `'{}'` | yes |
| `count` | INTEGER | no | `0` | - |
| `sum` | REAL | no | `0` | - |

## net_worth_daily

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `workspace_id` | INTEGER | no | - | yes |
| `date` | TEXT | no | - | yes |
| `net_worth` | REAL | no | - | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## net_worth_manual

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `workspace_id` | INTEGER | no | - | yes |
| `date` | TEXT | no | - | yes |
| `net_worth` | REAL | no | - | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## onboarding_events

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `step` | TEXT | no | - | - |
| `event` | TEXT | no | - | - |
| `duration_ms` | INTEGER | yes | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## onboarding_progress

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `workspace_id` | INTEGER | yes | - | yes |
| `version` | INTEGER | no | `2` | - |
| `current_step` | TEXT | no | `'welcome'` | - |
| `step_statuses` | TEXT | no | `'{}'` | - |
| `answers` | TEXT | no | `'{}'` | - |
| `started_at` | TEXT | no | `datetime('now')` | - |
| `updated_at` | TEXT | no | `datetime('now')` | - |
| `completed_at` | TEXT | yes | - | - |
| `skipped_at` | TEXT | yes | - | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## payee_aliases

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `payee_id` | INTEGER | no | - | - |
| `source_key` | TEXT | yes | - | - |
| `raw_pattern` | TEXT | no | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `payee_id` → `payees.id` (on delete CASCADE, on update NO ACTION)
- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## payees

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `name` | TEXT | no | - | - |
| `default_category_id` | INTEGER | yes | - | - |
| `default_kind` | TEXT | yes | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |
| `updated_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `default_category_id` → `categories.id` (on delete SET NULL, on update NO ACTION)
- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## pending_file_cleanup

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `path` | TEXT | no | - | - |
| `attempts` | INTEGER | no | `0` | - |
| `last_error` | TEXT | yes | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |

## pension_connections

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `fund_id` | TEXT | no | - | - |
| `label` | TEXT | no | `''` | - |
| `credentials_encrypted` | BLOB | no | - | - |
| `iv` | BLOB | no | - | - |
| `auth_tag` | BLOB | no | - | - |
| `session_encrypted` | BLOB | yes | - | - |
| `session_iv` | BLOB | yes | - | - |
| `session_auth_tag` | BLOB | yes | - | - |
| `last_sync_at` | TEXT | yes | - | - |
| `last_error` | TEXT | yes | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## pension_reports

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `as_of` | TEXT | no | - | - |
| `member` | TEXT | no | `''` | - |
| `source` | TEXT | no | `''` | - |
| `file_name` | TEXT | yes | - | - |
| `issued_at` | TEXT | yes | - | - |
| `total_savings` | REAL | no | - | - |
| `products` | INTEGER | no | `0` | - |
| `summary` | TEXT | no | `'{}'` | - |
| `imported_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## pension_sync_logs

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `connection_id` | INTEGER | no | - | - |
| `fund_id` | TEXT | no | - | - |
| `status` | TEXT | no | - | - |
| `message` | TEXT | yes | - | - |
| `accounts_count` | INTEGER | yes | - | - |
| `started_at` | TEXT | no | `datetime('now')` | - |
| `completed_at` | TEXT | yes | - | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## periodic_dismissed

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `workspace_id` | INTEGER | no | - | yes |
| `auto_key` | TEXT | no | - | yes |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## periodic_expenses

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `name` | TEXT | no | - | - |
| `amount` | REAL | no | - | - |
| `every_months` | INTEGER | no | - | - |
| `next_due` | TEXT | no | - | - |
| `saved_so_far` | REAL | no | `0` | - |
| `auto_key` | TEXT | yes | - | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## person_loan_events

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `loan_id` | INTEGER | no | - | - |
| `date` | TEXT | no | - | - |
| `amount` | REAL | no | - | - |
| `kind` | TEXT | no | - | - |
| `transaction_id` | INTEGER | yes | - | - |
| `note` | TEXT | yes | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `transaction_id` → `transactions.id` (on delete SET NULL, on update NO ACTION)
- `loan_id` → `person_loans.id` (on delete CASCADE, on update NO ACTION)
- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## person_loans

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `person` | TEXT | no | - | - |
| `direction` | TEXT | no | - | - |
| `principal` | REAL | no | - | - |
| `currency` | TEXT | no | `'ILS'` | - |
| `start_date` | TEXT | no | - | - |
| `note` | TEXT | yes | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## pip_agent_runs

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `thread_id` | INTEGER | yes | - | - |
| `request_id` | TEXT | yes | - | - |
| `provider` | TEXT | yes | - | - |
| `model` | TEXT | yes | - | - |
| `status` | TEXT | no | - | - |
| `steps` | INTEGER | no | `0` | - |
| `tool_call_count` | INTEGER | no | `0` | - |
| `prompt_tokens` | INTEGER | no | `0` | - |
| `completion_tokens` | INTEGER | no | `0` | - |
| `cost_micros` | INTEGER | no | `0` | - |
| `latency_ms` | INTEGER | no | `0` | - |
| `error_code` | TEXT | yes | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `thread_id` → `pip_threads.id` (on delete SET NULL, on update NO ACTION)
- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## pip_approvals

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `thread_id` | INTEGER | yes | - | - |
| `action` | TEXT | no | - | - |
| `risk_tier` | TEXT | no | - | - |
| `status` | TEXT | no | `'pending'` | - |
| `payload_json` | TEXT | no | `'{}'` | - |
| `created_at` | TEXT | no | `datetime('now')` | - |
| `resolved_at` | TEXT | yes | - | - |
| `resolved_by` | TEXT | yes | - | - |

Foreign keys:

- `thread_id` → `pip_threads.id` (on delete SET NULL, on update NO ACTION)
- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## pip_briefings

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `as_of` | TEXT | no | - | - |
| `locale` | TEXT | no | `'he'` | - |
| `payload_json` | TEXT | no | - | - |
| `status` | TEXT | no | `'ready'` | - |
| `channel` | TEXT | no | `'in_app'` | - |
| `delivered_at` | TEXT | yes | - | - |
| `feedback` | TEXT | yes | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## pip_consents

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `workspace_id` | INTEGER | no | - | yes |
| `provider` | TEXT | no | - | yes |
| `scopes_json` | TEXT | no | `'[]'` | - |
| `granted` | INTEGER | no | `0` | - |
| `updated_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## pip_eval_runs

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | yes | - | - |
| `suite` | TEXT | no | - | - |
| `total` | INTEGER | no | - | - |
| `passed` | INTEGER | no | - | - |
| `failed` | INTEGER | no | - | - |
| `payload_json` | TEXT | no | `'{}'` | - |
| `created_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## pip_feedback

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `thread_id` | INTEGER | no | - | - |
| `message_id` | INTEGER | no | - | - |
| `helpful` | INTEGER | no | - | - |
| `reason` | TEXT | yes | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `message_id` → `pip_messages.id` (on delete CASCADE, on update NO ACTION)
- `thread_id` → `pip_threads.id` (on delete CASCADE, on update NO ACTION)
- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## pip_memory

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `profile_id` | INTEGER | yes | - | - |
| `kind` | TEXT | no | - | - |
| `key` | TEXT | no | - | - |
| `value_json` | TEXT | no | - | - |
| `source` | TEXT | no | `'user'` | - |
| `confidence` | REAL | no | `1` | - |
| `expires_at` | TEXT | yes | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |
| `updated_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `profile_id` → `profiles.id` (on delete SET NULL, on update NO ACTION)
- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## pip_messages

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `thread_id` | INTEGER | no | - | - |
| `workspace_id` | INTEGER | no | - | - |
| `role` | TEXT | no | - | - |
| `content` | TEXT | no | - | - |
| `evidence_json` | TEXT | no | `'[]'` | - |
| `status` | TEXT | no | `'complete'` | - |
| `request_id` | TEXT | yes | - | - |
| `provider` | TEXT | yes | - | - |
| `model` | TEXT | yes | - | - |
| `prompt_tokens` | INTEGER | no | `0` | - |
| `completion_tokens` | INTEGER | no | `0` | - |
| `cost_micros` | INTEGER | no | `0` | - |
| `created_at` | TEXT | no | `datetime('now')` | - |
| `expires_at` | TEXT | yes | - | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)
- `thread_id` → `pip_threads.id` (on delete CASCADE, on update NO ACTION)

## pip_threads

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `profile_id` | INTEGER | yes | - | - |
| `title` | TEXT | no | - | - |
| `locale` | TEXT | no | `'he'` | - |
| `autonomy_level` | INTEGER | no | `0` | - |
| `status` | TEXT | no | `'active'` | - |
| `created_at` | TEXT | no | `datetime('now')` | - |
| `updated_at` | TEXT | no | `datetime('now')` | - |
| `last_message_at` | TEXT | yes | - | - |

Foreign keys:

- `profile_id` → `profiles.id` (on delete SET NULL, on update NO ACTION)
- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## pip_tool_calls

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `thread_id` | INTEGER | no | - | - |
| `message_id` | INTEGER | yes | - | - |
| `workspace_id` | INTEGER | no | - | - |
| `tool_name` | TEXT | no | - | - |
| `risk_tier` | TEXT | no | - | - |
| `arguments_json` | TEXT | no | `'{}'` | - |
| `result_json` | TEXT | yes | - | - |
| `evidence_id` | TEXT | yes | - | - |
| `status` | TEXT | no | - | - |
| `duration_ms` | INTEGER | no | `0` | - |
| `error_code` | TEXT | yes | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)
- `message_id` → `pip_messages.id` (on delete SET NULL, on update NO ACTION)
- `thread_id` → `pip_threads.id` (on delete CASCADE, on update NO ACTION)

## planned_items

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `description` | TEXT | no | - | - |
| `amount` | REAL | no | - | - |
| `date` | TEXT | no | - | - |
| `account` | TEXT | yes | - | - |
| `account_kind` | TEXT | no | `'manual'` | - |
| `installments` | INTEGER | no | `1` | - |
| `match_pattern` | TEXT | yes | - | - |
| `category_id` | INTEGER | yes | - | - |
| `owner` | TEXT | yes | - | - |
| `notes` | TEXT | yes | - | - |
| `status` | TEXT | no | `'planned'` | - |
| `matched_txn_id` | INTEGER | yes | - | - |
| `rejected_txn_ids` | TEXT | yes | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |
| `updated_at` | TEXT | yes | - | - |

Foreign keys:

- `matched_txn_id` → `transactions.id` (on delete SET NULL, on update NO ACTION)
- `category_id` → `categories.id` (on delete SET NULL, on update NO ACTION)
- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## price_alerts

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `symbol` | TEXT | no | - | - |
| `direction` | TEXT | no | - | - |
| `price` | REAL | no | - | - |
| `active` | INTEGER | no | `1` | - |
| `triggered_at` | TEXT | yes | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |
| `delivered_at` | TEXT | yes | - | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## profiles

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `name` | TEXT | no | - | - |
| `avatar_emoji` | TEXT | yes | - | - |
| `avatar_color` | TEXT | yes | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |
| `avatar_photo` | TEXT | yes | - | - |
| `avatar_pet` | TEXT | yes | - | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## property_index_cache

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `series` | INTEGER | yes | - | yes |
| `payload` | TEXT | no | - | - |
| `fetched_at` | INTEGER | no | - | - |

## provider_health

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `workspace_id` | INTEGER | no | - | yes |
| `credential_id` | INTEGER | no | - | yes |
| `consecutive_failures` | INTEGER | no | `0` | - |
| `cooldown_until` | TEXT | yes | - | - |
| `last_error_code` | TEXT | yes | - | - |
| `updated_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `credential_id` → `bank_credentials.id` (on delete CASCADE, on update NO ACTION)
- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## quotes_cache

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `symbol` | TEXT | yes | - | yes |
| `payload` | TEXT | no | - | - |
| `fetched_at` | INTEGER | no | - | - |

## reconcile_dismissed

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `workspace_id` | INTEGER | no | - | yes |
| `txn_a` | INTEGER | no | - | yes |
| `txn_b` | INTEGER | no | - | yes |
| `created_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## reconcile_undo

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `token` | TEXT | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `before_json` | TEXT | no | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## resource_snapshots

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `label` | TEXT | yes | - | - |
| `taken_at` | TEXT | no | `datetime('now')` | - |
| `net_worth` | REAL | no | - | - |
| `liquid_value` | REAL | no | - | - |
| `locked_value` | REAL | no | - | - |
| `household_share` | REAL | no | - | - |
| `detail_json` | TEXT | no | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## rules

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `field` | TEXT | yes | - | - |
| `op` | TEXT | yes | - | - |
| `value` | TEXT | yes | - | - |
| `category_id` | INTEGER | yes | - | - |
| `kind` | TEXT | yes | - | - |
| `conditions_json` | TEXT | yes | - | - |
| `actions_json` | TEXT | yes | - | - |
| `match_mode` | TEXT | no | `'all'` | - |
| `stop_on_match` | INTEGER | no | `1` | - |
| `priority` | INTEGER | no | `0` | - |
| `enabled` | INTEGER | no | `1` | - |
| `created_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `category_id` → `categories.id` (on delete CASCADE, on update NO ACTION)
- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## runtime_locks

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `name` | TEXT | yes | - | yes |
| `owner` | TEXT | no | - | - |
| `acquired_at` | TEXT | no | - | - |
| `heartbeat_at` | TEXT | no | - | - |
| `expires_at` | TEXT | no | - | - |
| `meta_json` | TEXT | yes | - | - |

## savings_done

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `workspace_id` | INTEGER | no | - | yes |
| `key` | TEXT | no | - | yes |
| `yearly` | REAL | no | `0` | - |
| `done_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## settings

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `key` | TEXT | yes | - | yes |
| `value` | TEXT | no | - | - |
| `updated_at` | TEXT | no | `datetime('now')` | - |

## settle_entries

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `counterpart` | TEXT | no | - | - |
| `date` | TEXT | no | - | - |
| `amount` | REAL | no | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## sheet_import_rows

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `sheet_import_id` | INTEGER | no | - | yes |
| `transaction_id` | INTEGER | no | - | yes |

Foreign keys:

- `sheet_import_id` → `sheet_imports.id` (on delete CASCADE, on update NO ACTION)

## sheet_imports

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |
| `added` | INTEGER | no | `0` | - |
| `skipped` | INTEGER | no | `0` | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## sms_proposals

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `key` | TEXT | no | - | - |
| `workspace_id` | INTEGER | yes | - | - |
| `payload_json` | TEXT | no | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## sync_runs

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `provider` | TEXT | no | - | - |
| `started_at` | TEXT | no | - | - |
| `completed_at` | TEXT | yes | - | - |
| `status` | TEXT | no | - | - |
| `error_message` | TEXT | yes | - | - |
| `transactions_added` | INTEGER | yes | `0` | - |
| `transactions_updated` | INTEGER | yes | `0` | - |
| `scrape_from_date` | TEXT | no | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |
| `credential_id` | INTEGER | yes | - | - |
| `file_name` | TEXT | yes | - | - |
| `post_processing_status` | TEXT | yes | - | - |
| `post_processing_error_code` | TEXT | yes | - | - |

Foreign keys:

- `credential_id` → `bank_credentials.id` (on delete SET NULL, on update NO ACTION)
- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## synced_preferences

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `workspace_id` | INTEGER | no | - | yes |
| `profile` | TEXT | no | `'local'` | yes |
| `key` | TEXT | no | - | yes |
| `value` | TEXT | no | - | - |
| `revision` | INTEGER | no | `1` | - |
| `updated_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## tax_dividends

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `asset_id` | INTEGER | yes | - | - |
| `name` | TEXT | no | - | - |
| `paid_at` | TEXT | no | - | - |
| `gross_ils` | REAL | no | - | - |
| `tax_withheld_ils` | REAL | no | `0` | - |
| `notes` | TEXT | yes | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `asset_id` → `assets.id` (on delete SET NULL, on update NO ACTION)
- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## tax_lots

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `asset_id` | INTEGER | yes | - | - |
| `name` | TEXT | no | - | - |
| `symbol` | TEXT | yes | - | - |
| `acquired_at` | TEXT | no | - | - |
| `quantity` | REAL | no | - | - |
| `cost_ils` | REAL | no | - | - |
| `fees_ils` | REAL | no | `0` | - |
| `cpi_factor` | REAL | no | `1` | - |
| `notes` | TEXT | yes | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `asset_id` → `assets.id` (on delete SET NULL, on update NO ACTION)
- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## tax_sales

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `lot_id` | INTEGER | no | - | - |
| `sold_at` | TEXT | no | - | - |
| `quantity` | REAL | no | - | - |
| `proceeds_ils` | REAL | no | - | - |
| `fees_ils` | REAL | no | `0` | - |
| `cpi_factor` | REAL | no | `1` | - |
| `withholding_pct` | REAL | no | `25` | - |
| `notes` | TEXT | yes | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `lot_id` → `tax_lots.id` (on delete CASCADE, on update NO ACTION)
- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## transaction_allocations

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `transaction_id` | INTEGER | no | - | yes |
| `position` | INTEGER | no | - | yes |
| `category_id` | INTEGER | yes | - | - |
| `amount_cents` | INTEGER | no | - | - |

Foreign keys:

- `category_id` → `categories.id` (on delete SET NULL, on update NO ACTION)
- `transaction_id` → `transactions.id` (on delete CASCADE, on update NO ACTION)

## transaction_edit_history

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `token` | TEXT | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `before_json` | TEXT | no | - | - |
| `after_json` | TEXT | no | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## transaction_links

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `credit_id` | INTEGER | no | - | - |
| `expense_id` | INTEGER | no | - | - |
| `prev_kind` | TEXT | no | - | - |
| `prev_category_id` | INTEGER | yes | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |
| `prev_business_share_pct` | INTEGER | no | `0` | - |

Foreign keys:

- `expense_id` → `transactions.id` (on delete NO ACTION, on update NO ACTION)
- `credit_id` → `transactions.id` (on delete NO ACTION, on update NO ACTION)
- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## transaction_receipts

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `transaction_id` | INTEGER | no | - | - |
| `file_name` | TEXT | no | - | - |
| `original_name` | TEXT | no | - | - |
| `mime` | TEXT | no | - | - |
| `size` | INTEGER | no | - | - |
| `uploaded_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## transaction_tags

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `workspace_id` | INTEGER | no | - | - |
| `transaction_id` | INTEGER | no | - | yes |
| `tag` | TEXT | no | - | yes |

Foreign keys:

- `transaction_id` → `transactions.id` (on delete CASCADE, on update NO ACTION)
- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## transaction_tasks

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `transaction_id` | INTEGER | yes | - | yes |
| `user_id` | INTEGER | no | - | - |
| `done` | INTEGER | no | `0` | - |
| `updated_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `user_id` → `app_users.id` (on delete NO ACTION, on update NO ACTION)
- `transaction_id` → `transactions.id` (on delete CASCADE, on update NO ACTION)

## transactions

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `account_number` | TEXT | no | - | - |
| `date` | TEXT | no | - | - |
| `processed_date` | TEXT | no | - | - |
| `original_amount` | REAL | no | - | - |
| `original_currency` | TEXT | no | - | - |
| `charged_amount` | REAL | no | - | - |
| `charged_currency` | TEXT | yes | - | - |
| `description` | TEXT | no | - | - |
| `memo` | TEXT | yes | - | - |
| `type` | TEXT | no | - | - |
| `status` | TEXT | no | - | - |
| `identifier` | TEXT | yes | - | - |
| `installment_number` | INTEGER | yes | - | - |
| `installment_total` | INTEGER | yes | - | - |
| `category_id` | INTEGER | yes | - | - |
| `category_source` | TEXT | yes | - | - |
| `provider` | TEXT | no | - | - |
| `sync_run_id` | INTEGER | no | - | - |
| `dedup_hash` | TEXT | no | - | - |
| `dedup_sequence` | INTEGER | no | `0` | - |
| `kind` | TEXT | no | `'expense'` | - |
| `needs_review` | INTEGER | no | `0` | - |
| `created_at` | TEXT | no | `datetime('now')` | - |
| `updated_at` | TEXT | no | `datetime('now')` | - |
| `ai_confidence` | INTEGER | yes | - | - |
| `is_excluded` | INTEGER | no | `0` | - |
| `credential_id` | INTEGER | yes | - | - |
| `owner` | TEXT | yes | - | - |
| `business_share_pct` | INTEGER | no | `0` | - |
| `flow_type` | TEXT | no | `'expense'` | - |
| `linked_txn_id` | INTEGER | yes | - | - |
| `transfer_pair_id` | INTEGER | yes | - | - |
| `linked_planned_id` | INTEGER | yes | - | - |
| `pairing_locked` | INTEGER | no | `0` | - |
| `account_id` | INTEGER | yes | - | - |
| `origin` | TEXT | no | `'sync'` | - |
| `import_batch_id` | INTEGER | yes | - | - |
| `import_row_index` | INTEGER | yes | - | - |
| `kind_source` | TEXT | no | `'sync'` | - |
| `memo_source` | TEXT | no | `'bank'` | - |
| `category_origin` | TEXT | no | `'none'` | - |
| `adopted_at` | TEXT | yes | - | - |
| `merchant_key` | TEXT | yes | - | - |
| `merchant_key_version` | INTEGER | no | `2` | - |
| `category_confidence` | REAL | yes | - | - |
| `category_reasons_json` | TEXT | yes | - | - |
| `dedup_hash_legacy` | TEXT | yes | - | - |
| `external_source` | TEXT | yes | - | - |
| `external_id` | TEXT | yes | - | - |
| `payee_id` | INTEGER | yes | - | - |
| `deleted_at` | TEXT | yes | - | - |
| `description_source` | TEXT | no | `'bank'` | - |
| `destination_id` | INTEGER | yes | - | - |

Foreign keys:

- `payee_id` → `payees.id` (on delete SET NULL, on update NO ACTION)
- `import_batch_id` → `import_batches.id` (on delete SET NULL, on update NO ACTION)
- `account_id` → `accounts.id` (on delete SET NULL, on update NO ACTION)
- `credential_id` → `bank_credentials.id` (on delete SET NULL, on update NO ACTION)
- `sync_run_id` → `sync_runs.id` (on delete NO ACTION, on update NO ACTION)
- `category_id` → `categories.id` (on delete NO ACTION, on update NO ACTION)
- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## transfer_destinations

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `name` | TEXT | no | - | - |
| `kind` | TEXT | no | `'person'` | - |
| `tracked` | INTEGER | no | `0` | - |
| `asset_id` | INTEGER | yes | - | - |
| `archived` | INTEGER | no | `0` | - |
| `created_at` | TEXT | no | `datetime('now')` | - |
| `updated_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `asset_id` → `assets.id` (on delete SET NULL, on update NO ACTION)
- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## two_factor_challenges

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `token_hash` | TEXT | yes | - | yes |
| `user_id` | INTEGER | no | - | - |
| `ip` | TEXT | yes | - | - |
| `attempts` | INTEGER | no | `0` | - |
| `expires_at` | TEXT | no | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `user_id` → `app_users.id` (on delete CASCADE, on update NO ACTION)

## user_sessions

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `token_hash` | TEXT | yes | - | yes |
| `user_id` | INTEGER | no | - | - |
| `expires_at` | TEXT | no | - | - |
| `created_at` | TEXT | yes | - | - |
| `last_seen_at` | TEXT | yes | - | - |
| `user_agent` | TEXT | yes | - | - |
| `ip` | TEXT | yes | - | - |

Foreign keys:

- `user_id` → `app_users.id` (on delete CASCADE, on update NO ACTION)

## vault_documents

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `name` | TEXT | no | - | - |
| `category` | TEXT | no | `'other'` | - |
| `mime` | TEXT | no | - | - |
| `size` | INTEGER | no | - | - |
| `sha256` | TEXT | no | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |
| `deleted_at` | TEXT | yes | - | - |
| `expires_at` | TEXT | yes | - | - |
| `tags` | TEXT | no | `'[]'` | - |
| `owner` | TEXT | yes | - | - |
| `linked_type` | TEXT | yes | - | - |
| `linked_id` | INTEGER | yes | - | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## watch_only_wallets

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `label` | TEXT | no | - | - |
| `network` | TEXT | no | - | - |
| `address` | TEXT | no | - | - |
| `balance` | REAL | yes | - | - |
| `price_usd` | REAL | yes | - | - |
| `value_usd` | REAL | yes | - | - |
| `cached_at` | TEXT | yes | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## webhook_deliveries

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `endpoint_id` | INTEGER | no | - | - |
| `event` | TEXT | no | - | - |
| `payload_json` | TEXT | no | - | - |
| `status` | TEXT | no | `'pending'` | - |
| `attempts` | INTEGER | no | `0` | - |
| `next_attempt_at` | TEXT | no | `datetime('now')` | - |
| `last_error` | TEXT | yes | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |
| `delivered_at` | TEXT | yes | - | - |

Foreign keys:

- `endpoint_id` → `webhook_endpoints.id` (on delete CASCADE, on update NO ACTION)
- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## webhook_endpoints

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `workspace_id` | INTEGER | no | - | - |
| `url` | TEXT | no | - | - |
| `secret` | TEXT | no | - | - |
| `events_json` | TEXT | no | - | - |
| `active` | INTEGER | no | `1` | - |
| `created_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## workspace_member_links

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `user_id` | INTEGER | no | - | yes |
| `workspace_id` | INTEGER | no | - | yes |
| `member_id` | TEXT | no | - | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)
- `user_id` → `app_users.id` (on delete CASCADE, on update NO ACTION)

## workspace_members

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `user_id` | INTEGER | no | - | yes |
| `workspace_id` | INTEGER | no | - | yes |
| `role` | TEXT | no | - | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)
- `user_id` → `app_users.id` (on delete CASCADE, on update NO ACTION)

## workspace_settings

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `workspace_id` | INTEGER | no | - | yes |
| `key` | TEXT | no | - | yes |
| `value` | TEXT | no | - | - |
| `updated_at` | TEXT | no | `datetime('now')` | - |

Foreign keys:

- `workspace_id` → `workspaces.id` (on delete CASCADE, on update NO ACTION)

## workspaces

| Column | Type | Null | Default | PK |
| --- | --- | --- | --- | --- |
| `id` | INTEGER | yes | - | yes |
| `name` | TEXT | no | - | - |
| `slug` | TEXT | no | - | - |
| `created_at` | TEXT | no | `datetime('now')` | - |
| `updated_at` | TEXT | no | `datetime('now')` | - |
| `avatar_emoji` | TEXT | yes | - | - |
| `avatar_color` | TEXT | yes | - | - |
| `is_demo` | INTEGER | no | `0` | - |
