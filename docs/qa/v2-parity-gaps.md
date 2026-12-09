# Parity gaps P1–P9 (roadmap 7.7)

The 2026-12 comparison with the open-source self-hosted reference app listed nine gaps. This is
the delivery map: every row either ships in v2.0.0 or names the child that now carries it.

| #   | Gap                                             | v2.0.0 status            | Where / evidence                                                                                                                                                |
| --- | ----------------------------------------------- | ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P1  | Flexible budget periods: weekly, custom, payday | Shipped                  | `src/server/db/queries/budget-periods.ts`, `src/lib/budget-period.ts`, `/budget` period picker; budget-period tests                                             |
| P2  | Out-of-wallet transfers                         | Shipped                  | `src/components/household/external-payments-card.tsx`, external-payment kind/rule in import; household tests                                                    |
| P3  | Manual FX rate and custom currencies            | Shipped (data model)     | `src/lib/currencies.ts` (ISO + crypto + metals + custom, manual override), `tests/currency-ai-providers.test.ts`; the full settings picker is tracked under I10 |
| P4  | More import formats: YNAB, Wallet, QIF, QFX     | Shipped                  | `src/lib/import/app-presets.ts` (register/Wallet/Actual/Firefly/household), QIF/QFX readers in `src/lib/import`; import tests                                   |
| P5  | Phone capture: Shortcuts/share/Telegram         | Shipped                  | `/quick` quick-add, Telegram capture and LAN quick-add; quick-add and Telegram tests                                                                            |
| P6  | Transaction groups                              | Shipped                  | `group_id` on transactions and the split/group editor; transaction-group tests                                                                                  |
| P7  | Weekly digest, off by default                   | Shipped                  | `src/lib/digest.ts`, notification settings; digest tests                                                                                                        |
| P8  | Goal pace and feasibility                       | Shipped                  | `src/lib/goal-feasibility.ts`, goal card (median pace, required monthly, what-if, status); goal tests                                                           |
| P9  | MCP write scope (draft only)                    | Shipped as a gated model | `src/lib/mcp-write.ts` (flag off by default, scoped token, draft/approve/audit), `tests/mcp-write.test.ts`; the script wiring is I2                             |

## Rules

- A row is "shipped" only with a code path and a test; otherwise it stays a child issue.
- No competitor name in product code or UI copy.
- The reference app is never a dependency: parity is a check, not a runtime.

## Verify

```bash
npm run test:unit
npx vitest run tests/budget-goals-calendar.test.ts tests/currency-ai-providers.test.ts \
  tests/app-import-har-habituach.test.ts tests/mcp-write.test.ts
```
