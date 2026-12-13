# Penny v3.0 reference review register

**Status:** Phase 0 register, 2026-12-13. **Owner:** product architecture.
**Scope:** the last 50 pull requests and 60 issues (including the roadmap) of the reference product,
reviewed in the planning session. No source file, asset, copy deck or data file was copied.

## 1. Licence and clean-room statement

- The reference product is AGPL-licensed. Penny is not.
- The review read public issue and pull-request descriptions, screenshots and product behavior. It
  did not copy code, components, styles, strings, fixtures, schema files or data.
- Every adopted item below is reimplemented in Penny with its own data model, tests and UX. A pattern
  is not a licence to copy an implementation.
- The reference product name does not appear in the v3.0 plan, UI, marketing or user documentation.
  This register uses numbers only.
- A dependency or asset from the reference repository is not added. A future reuse would need a
  written licence review before it enters the tree.

## 2. Adopted patterns

| Ref       | Pattern                                       | Penny decision                                                  | Phase |
| --------- | --------------------------------------------- | --------------------------------------------------------------- | ----- |
| PR 1000   | Performance: indexes, N+1 removal, pagination | Adopt with query budgets and EXPLAIN evidence                   | 1-2   |
| PR 973    | Resizable dashboard grid                      | Adopt for the Today/Control Tower surfaces, with saved layouts  | 2     |
| PR 975    | Personal onboarding questions                 | Adopt into Penny's setup steps, no forced account               | 2     |
| PR 966    | Nightly backup + restore preview              | Adopt: backup schedule, verify, preview and restore drill       | 1     |
| PR 960    | Real estate and valuables as assets           | Adopt and unify under one Asset model with ownership and source | 4     |
| PR 985    | Loan tracking and payoff forecast             | Adopt: schedule, rate, index, prepay and stress view            | 4     |
| PR 999    | Semi-monthly frequency and weekend shift      | Adopt in the recurring/forecast engine with date tests          | 4     |
| PR 997    | Recurring income forecast and closing balance | Adopt in Money Flow and the cashflow projection                 | 4-5   |
| PR 995    | Split tags                                    | Adopt: tags on splits and allocation-level reporting            | 4     |
| PR 993    | Filter by amount in base currency             | Adopt with the one FX conversion contract                       | 2     |
| PR 992    | Automation/Zapier integration                 | Adopt as a scoped API, not an unbounded webhook                 | 5     |
| PR 989    | Opt-in user feedback                          | Adopt local-first, opt-in, no hidden telemetry                  | 6     |
| PR 979    | Timezone for dates                            | Adopt: profile timezone + UTC instant, DST/leap tests           | 1     |
| PR 946    | iOS app connecting to self-host               | Adopt: pairing and a Core client, not a second data node        | 3     |
| PR 940    | Optional bank provider                        | Adopt as an optional licensed connector, never a dependency     | 4     |
| PR 933    | Push notifications                            | Adopt for bills, sync failure, deadlines and approval           | 3     |
| Issue 896 | External institution URL                      | Adopt: a safe external link with an allowlist/redirect notice   | 4     |
| Issue 879 | Manual account link + backfill                | Adopt: link, backfill, dedupe and an undo path                  | 4     |
| Issue 880 | Default category cannot be deleted            | Adopt as an invariant; deletion is blocked with a reason        | 1-4   |
| Issue 881 | Refund consistency in every report            | Adopt through one money contract and shared test fixtures       | 1     |
| Issue 868 | Leap year in sync                             | Adopt: date-boundary fixtures in the migration and sync suites  | 1     |
| Issue 887 | Sync timeout                                  | Adopt: durable jobs, retry, progress and a visible failure      | 1     |
| Issue 888 | Mortgage as a synced liability account        | Adopt: liability account plus amortization and reconciliation   | 4     |
| Issue 869 | Account grouping                              | Adopt only if it does not duplicate tags/filters                | 2     |
| Issue 850 | Import tags/notes from CSV                    | Adopt in the import workbench with a mapping preview            | 2     |

## 3. Adopted carefully

| Pattern          | Risk                                             | Penny guard                                                       |
| ---------------- | ------------------------------------------------ | ----------------------------------------------------------------- |
| Redis/BullMQ     | Second service, persistence and security surface | Start with pg-boss; add Redis only after a measured benchmark     |
| Managed cloud    | Custody and data-processor questions             | Deferred; v3.0 is embedded/self-hosted only                       |
| Account groups   | Duplicates tags, filters and workspaces          | Adopt only with a documented non-overlap rule                     |
| Multi-currency   | FX face-value and rounding bugs                  | Strengthen the one conversion contract and golden fixtures        |
| MCP remote OAuth | Scope creep and prompt injection                 | Scopes, revoke, audit, read-only default, approval for writes     |
| Dashboard grid   | Layout complexity and accessibility              | One grid contract, keyboard movement, saved views, reduced motion |

## 4. Rejected

- Vue/Express/Sequelize split stack. Penny stays Next.js full-stack.
- Copying AGPL code, styles, assets, copy or fixtures.
- Mandatory cloud, data sale or a hosted data processor.
- Gamification, engagement loops, artificial metrics or aggressive marketing.
- Microservices, Kubernetes or a second task graph for four packages.
- A second database engine for clients; mobile is a client of Core.
- Advice, custody, money movement or regulatory filing.

## 5. Review to phase map

| Phase | Register items                                   |
| ----- | ------------------------------------------------ |
| 1     | 1000, 966, 979, 880, 881, 868, 887               |
| 2     | 1000, 973, 975, 993, 869                         |
| 3     | 946, 933                                         |
| 4     | 960, 985, 999, 997, 995, 940, 896, 879, 888, 850 |
| 5     | 992, 997, MCP patterns                           |
| 6     | 989, feedback and release evidence               |

## 6. Maintenance

A new reference item enters this register only with a public URL or number, the observed behavior,
the Penny decision and the phase. A copied implementation is never accepted, even with a permissive
licence, without a separate legal and architecture review.
