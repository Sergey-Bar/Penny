# Wave 1 exit — trust and data safety

Date: 2026-12-11 · Branch: `feat/code-health-audit`

Wave 1 of the production-parity plan is green. Every item below has code, tests and a document, and
the exit commands were run on the worktree, not only in CI.

| Item | Change | Evidence |
| --- | --- | --- |
| ARCH-01 | AST import graph; `check:architecture`/`check:cycles`; four static cycles removed | `scripts/qa/check-architecture.mjs`, `tests/import-graph.test.ts`, `docs/architecture.md` |
| ARCH-02 | Shrink-only complexity and duplication budgets | `check:complexity` (32,343 decisions, 7 allowlisted files), `check:duplication` (0.54%) |
| DB-02 | OS keychain for the secrets and SQLCipher keys; owner-only file fallback; safe adoption | `src/server/lib/key-store.ts`, `tests/key-store.test.ts`, `docs/security.md` |
| DB-03 | Key rotation with a recovery journal and backup re-wrap | `POST /api/ops/rotate-key`, `tests/rotate-db-key.test.ts` |
| DB-07 | Billing-cycle boundaries tested with the household month and Israel time | `tests/card-month.test.ts`, `date-utils`, `golden-month`, `home-month` |
| SEC-03 | Bank scraper in a separate process with stdin credentials, minimal env, heap/wall/output caps and a process-tree kill | `src/server/scrapers/isolate.ts`, `worker.mjs`, `tests/scraper-isolation.test.ts`, `check:scraper-isolation` |
| HH-11 | Credential owner and explicit share (`private`/`shared`) | migration 131, `src/server/lib/credential-access.ts`, `tests/credential-ownership.test.ts` |
| HH-19 | Legacy credentials stay workspace-owned and shared; Connections asks for an owner; no visibility change from the migration | same as HH-11, `tests/privacy.test.ts` + Connections copy |
| DB-09 | Full export and per-table wipe proof | `check:export-wipe` 6/6 |
| DOM-11 | Per-domain completeness score | `check:data-completeness` 8/8 |

## Exit commands

| Command | Result |
| --- | --- |
| `npm run test:money` | 15 passed |
| `npm run test:integrity` | 15 passed |
| `npm run check:data-integrity` | 30/30 |
| `npm run check:export-wipe` | 6/6 |
| `npm run restore:drill` | ok, 1,000 transactions, 129 migrations, key and files restored, RTO 7 s |
| `npm run check:anonymity` | no source-derived names or credentials |
| `npm run test:coverage` (unit) | 6,314 passed, 1 platform skip |
| `npm run check:architecture` | 0 static cycles, 0 layer violations |

## Wave 6 boundary

The ten external issues stay open with packs in `docs/qa/evidence/external/`; this wave does not
fabricate a participant, a penetration test, a store review or a maintainer. `check:external-evidence`
guards the packs.

## Next

Wave 2 (ingestion and sources) can start: IN-04 fixtures, IN-05 email ingestion, P-01 international
providers, and the remaining per-provider beta exit. SEC-03's process boundary is also the place
where a provider timeout now fails safely instead of holding the server.
