# Penny v3.0 Phase 0 gate

**Status: Green** · **Date:** 2026-12-13 · **Next gate:** Phase 1 (PostgreSQL + One Core)

Phase 0 is decisions and facts, not product code. This page records the artifacts and the commands
that prove them. The only code added in this phase is the inventory and gate tooling that keeps the
facts reproducible.

## Gate checklist

| #   | Plan requirement                                                                          | Artifact                                               | Evidence                                              | Status |
| --- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------ | ----------------------------------------------------- | ------ |
| 1   | Approve ADRs: Postgres everywhere, Embedded Postgres, Core Server, pg-boss, monorepo-lite | `docs/adr/0004`-`0008`                                 | `check:v3:phase0` reads status and decision sections  | Green  |
| 2   | Inventory every migration, screen, API and table                                          | `docs/v3/inventory.md`, `qa/reports/v3-inventory.json` | `npm run v3:inventory` + `npm run check:v3:inventory` | Green  |
| 3   | Threat model, privacy and the SQLCipher replacement                                       | `docs/v3/threat-model.md`, ADR 0008                    | STRIDE, migration threats, residual-risk owners       | Green  |
| 4   | Upgrade wizard: wireframes, state machine, copy, accessibility                            | `docs/v3/upgrade-wizard.md`                            | States, entry points, API, copy keys, acceptance      | Green  |
| 5   | Reference review completed; register approved; licence check                              | `docs/v3/reference-review.md`                          | Adopt/careful/reject tables, clean-room statement     | Green  |
| 6   | Team plan: DB, Core, Web, Native, Design, Pip, Security, QA                               | `docs/v3/team-plan.md`                                 | Roles, phase owners, RACI, decision rights            | Green  |

## Inventory result

```
130 SQL migrations
119 tables
4 views
8 triggers
139 indexes
211 API route files (GET 149 · POST 112 · DELETE 49 · PATCH 23 · PUT 20)
115 pages (9 thin redirect pages, 3 dynamic routes)
51 navigation hrefs
```

The planning baseline named 130 migrations, 73 screens and 85 APIs. The repository is the source of
truth and the gap is documented in `docs/v3/inventory.md`: the app has more route files and pages
than the planning shorthand. No route or table is silently omitted.

## Commands run

| Command                      | Result                                                     |
| ---------------------------- | ---------------------------------------------------------- |
| `npm run v3:inventory`       | wrote the JSON report and the Markdown inventory           |
| `npm run check:v3:inventory` | ok — 130 migrations, 119 tables, 211 API routes, 115 pages |
| `npm run check:v3:phase0`    | ok — artifact and content gate                             |
| `npm run check:migrations`   | ok — 130 migrations, prefixes unique                       |
| `npm run check:docs`         | ok — 440 docs, every local link resolves                   |

## Decisions carried into Phase 1

- PostgreSQL 17 is the only primary engine; SQLite is ETL source and rollback only.
- Desktop Embedded and Core Server are the two supported profiles; managed Core is deferred.
- `pg-boss` on Postgres is the queue; Redis needs a measured benchmark.
- npm workspaces with `contracts`, `core`, `db`, `design`; the Next app stays at the root.
- Disk/volume encryption plus envelope-encrypted secret fields replaces SQLCipher as the single
  encryption layer.
- The upgrade wizard is a separate lightweight surface with real progress, resume and rollback.

## What Phase 0 does not claim

- No product runtime code, no schema migration and no Postgres cluster were shipped in this phase.
- No external audit, penetration test or store approval is claimed.
- The inventory is a snapshot of v2.2.0 at `origin/main`; a later source change reopens the baseline
  check and fails `check:v3:inventory` until regenerated.
