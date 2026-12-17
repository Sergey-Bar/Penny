# v3 money normalization contract

One contract feeds the ledger, the views, the Today summary and the money charts. The golden fixture
matrix in `tests/v3/money-golden.test.ts` pins every rule below against PostgreSQL.

## Sign and flow

| Case                 | Stored shape                                                    | Consumed as                                              |
| -------------------- | --------------------------------------------------------------- | -------------------------------------------------------- |
| Expense              | `charged_amount < 0`, `flow_type = expense`                     | `v_spend_rows.spend = -personal_amount` (positive spend) |
| Income               | `charged_amount > 0`, `flow_type = income`                      | `v_income_rows.personal_amount` (positive income)        |
| Refund               | `charged_amount > 0`, `flow_type = refund`, `linked_txn_id` set | Negative spend; never income                             |
| Internal transfer    | Two rows, `flow_type = transfer_internal`, one of each sign     | `v_cash_rows.cash_amount = 0`; no spend or income        |
| Fee / loan repayment | `charged_amount < 0`, matching `flow_type`                      | Spend                                                    |
| Loan drawdown        | `flow_type = loan_drawdown`                                     | Cash amount 0; not income                                |

The raw `charged_amount` sign is never flipped in an individual screen. `v_spend_rows`, `v_income_rows`
and `v_cash_rows` are the only aggregation inputs. `getTodaySummary` reads those views instead of
re-deriving the flow from `transactions`.

## FX

- `original_amount` / `original_currency` keep the statement value.
- `charged_amount` / `charged_currency` keep the account value. The v3 ILS views include a row only
  when the effective charged currency is ILS; an unconverted USD charge is not silently added to an
  ILS total.
- The pure core converts with an explicit ILS-per-unit rate and rounds once half-to-even. A missing
  rate throws `MissingFxRateError`; it is never treated as zero or as 1.
- The fixture includes one converted USD charge (counted at its ILS charged amount) and one
  unconverted USD charge (excluded from the ILS views).

## Refunds

A refund points at the original charge through `linked_txn_id` and uses `flow_type = refund`. Spend is
negative, so a 100 charge plus a 20 refund nets 80. The refund inherits the parent's category through
the largest allocation, then the parent category, then its own category. A refund is never counted as
income, even when the bank reports a positive amount.

## Splits and business share

- `transaction_allocations.amount_cents` is positive and sums to the absolute charge. The
  `category_transactions` view emits one negative row per allocation, so a 90 split into 60/30
  contributes 60 and 30 to spend, not 90 twice.
- `transactions.personal_amount` is a stored generated column:
  `charged_amount * (100 - business_share_pct) / 100`, rounded once. A 100 business charge with a 20%
  share contributes 80 to personal spend and keeps the raw 100 for the bank balance.
- The allocation view applies the same business-share expression to allocated amounts.

## Joint accounts

`owner` is carried through every view and the Today summary; a joint row keeps the person label
without changing the amount. Joint ownership does not split the transaction a second time. Allocation
is the only split mechanism.

## Rows that must not count

- `status <> 'completed'` (pending/forgotten) is excluded from spend, income and cash views.
- `is_excluded = true` is excluded; the duplicate-merge flow sets this on the losing copy.
- `deleted_at` is not null is excluded, including a deleted parent of a refund.
- `needs_review = true` is **included** until the user excludes or deletes it; review is not a money
  filter.
- Cross-source duplicates are reconciled by the merge/exclusion flow. The views do not silently
  deduplicate two rows with the same merchant or amount; a fixture pair with one excluded copy
  counts once.

## Balances

`account_balances` is authoritative when present, even if it differs from the transaction sum; this is
the stale-balance case and the manual bank figure wins. Without a row, the fallback sums completed,
non-excluded, non-deleted ILS charges for that account (refunds and transfers net, foreign rows stay
out). A manual balance and a transaction sum that disagree are a reconciliation signal, not permission
to add them together.

## Fixture matrix

The golden test covers: normal expense, business share, split, income, refund, transfer pair, converted
FX, unconverted FX, pending, deleted, excluded, cross-source duplicate, two joint owners, needs-review
and a stale manual balance. It asserts the view sums, split rows, refund category inheritance, transfer
cash amount, income and the `getTodaySummary` month totals.
