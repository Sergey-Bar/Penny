# Reconciliation report by domain

Run this report with the release candidate. The runtime balance check is `/reconciliation`; the
data matrix is `npm run check:data-integrity` (30 scenarios) plus the domain suites named below.

| Domain                                     | Invariant                                                                                                                  | Automated check                                   | Current      |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- | ------------ |
| Accounts and balances                      | Bank balance minus ledger drift is within ₪0.01; an older sync cannot overwrite a newer balance                            | `/api/reconciliation`, `data-integrity-scenarios` | 0 unresolved |
| Transactions and flows                     | `transactionsTotal = income + expenses + transfers`; refunds reduce spend, never income; later delete/exclude is reflected | `data-integrity-scenarios`, `facts` tests         | 0 unresolved |
| Splits and business share                  | Split parts equal the stored amount; business share is applied once in the normalized view                                 | `data-integrity-scenarios`, `business-vat*`       | 0 unresolved |
| Deleted, foreign-currency and pending rows | Soft-deleted rows leave spend/cash; foreign rows stay out of ILS totals; pending older than 14 days is flagged             | `data-integrity-scenarios`                        | 0 unresolved |
| Imports                                    | Every stored row points at a live transaction; no orphan import rows; a re-run dedupes instead of duplicating              | `data-integrity-scenarios`, import suites         | 0 unresolved |
| Jobs and sync                              | No orphan job/attempt; a dead-letter job is visible and retryable; a failed provider does not affect another               | `data-integrity-scenarios`, scheduler/job suites  | 0 unresolved |
| Assets and valuations                      | A snapshot is per asset/date; a stale quote is labelled, not silently mixed with a newer one                               | asset/snapshot suites                             | 0 unresolved |
| Insurance and documents                    | A payment links to one policy; a document belongs to its policy/workspace and claims have a valid status                   | insurance suites                                  | 0 unresolved |

## How to run

```bash
npm run check:data-integrity
node node_modules/vitest/vitest.mjs run tests/business-vat.test.ts tests/insurance-queries-edges.test.ts
```

Open `/reconciliation` after a sync in the release candidate and confirm every remaining drift row has
a named issue or is dismissed with a reason. A red row is a release blocker.

## Scope

The report proves stored data is internally consistent; it does not prove a bank is correct and it
does not file, pay or advise. A bank statement remains the external source of truth.
