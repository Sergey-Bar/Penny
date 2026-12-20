# ADR 0009: PostgreSQL backend contract for Penny v3

- Status: Accepted
- Date: 2026-12-19
- Owners: Penny maintainers
- Depends on: ADR 0004 (PostgreSQL 17), ADR 0006 (pg-boss), ADR 0008 (encryption and keys)

## Context

Penny v3 runs every household write, sync and background job on PostgreSQL 17. The v2.2 SQLite
layer remains as the rollback runtime and a one-time ETL source, but it is not a v3 dependency.
Without an explicit contract, routes grew local helpers, mixed the two engines and treated database
errors as opaque 500s.

## Decision

1. **PostgreSQL only in v3.** Nothing under `src/app/api/v3/**`, `src/app/v3/**`,
   `src/server/v3/**` or a v3 worker imports the SQLite layer (`@/server/db`, `better-sqlite3`).
   SQLite is limited to the one-time ETL and the v2.2 rollback build.
2. **Layered monolith.** The calling direction is strictly
   `route -> application service -> repository -> PostgreSQL`. A service owns one use case and one
   transaction; a repository receives the transaction client and never opens a connection or its own
   workspace transaction. No ORM and no separate API process are introduced.
3. **One transaction per use-case.** `withWorkspaceTransaction(ctx, fn)` opens the transaction and
   sets `app.current_workspace`, `app.actor`, `app.request_id` and the statement, lock and idle
   timeouts with `SET LOCAL`. RLS is defense in depth on every `workspace_id` table and on child
   tables through their parent; it does not replace route authorization.
4. **Workspace context comes from an authenticated principal.** A request header or body value is
   only a candidate: the server checks membership before accepting it. Single-user and local mode
   keep the configured workspace. No repository reads `workspaceId` from a body or query string.
5. **Money never becomes a JavaScript number on the boundary.** SQL keeps `numeric(18,2)` and the
   API returns decimal strings; JavaScript uses `@penny/core/money` (bigint minor units) for any
   arithmetic. Mixed currencies are never summed without an explicit conversion.
6. **Writing is idempotent.** Every mutation may carry `Idempotency-Key`. The key, request hash,
   response and the business writes share one transaction; a replay returns the stored answer and a
   reused key with another payload answers 409. Side effects outside the database go through
   `outbox_events` written in the same transaction and dispatched with `FOR UPDATE SKIP LOCKED`.
7. **Errors are typed.** Repositories raise `DomainError` (code, status, retryable) or return a
   business result. The HTTP kit maps `DomainError` and classified SQLSTATEs to
   `{ error, code, requestId, retryable?, fields? }`; SQL details never reach the client, logs or
   metrics. The error contract lives in `@penny/contracts`.
8. **Database access has explicit limits.** Connection pool size, connection timeout, statement
   timeout, lock timeout and idle-in-transaction timeout are configured in one place
   (`packages/db/src/runtime`). Requests can cancel their queries with `AbortSignal`. Retries apply
   only to reads and idempotent writes, with jitter and a bounded number of attempts, and never
   after an uncertain timeout.
9. **Jobs and side effects are durable.** `pg-boss` on the same PostgreSQL database is the only
   queue (ADR 0006). Domain code declares typed jobs; a separate worker process owns the scheduler
   and workers, and the HTTP process never runs hidden timers as the source of truth.
10. **Operations are measurable.** Readiness checks PostgreSQL, migrations, role privileges, the
    queue heartbeat and the last verified backup. Metrics and logs carry route, status, queue and
    error class only; they never contain amounts, descriptions, account names or tokens. Backups
    are encrypted, verified and restored in a scheduled drill. PITR remains operator-owned and is
    not claimed as a default.
11. **Schema changes are forward-only and compatible with N-1.** Migrations carry checksums and
    use expand/backfill/switch/contract. Long locks set `lock_timeout`; `CREATE INDEX
    CONCURRENTLY` runs outside a transaction under an advisory lock through a documented directive.

## Consequences

- Two runtimes exist during the migration window, but only one is reachable from v3 surfaces. The
  v2.2 rollback build keeps working from its verified backup.
- Hidden SQLite paths and ad-hoc pool creation fail the backend hygiene gate instead of being
  discovered in production.
- Idempotency rows and outbox events add storage; both have retention and cleanup rules.
- A full pool returns 503 quickly (with `Retry-After`) instead of hanging a request; clients retry
  with the same `Idempotency-Key`.
- The release contract, website and v2.2 ETL are out of scope and unchanged by this decision.

## Verification

- `npm run check:backend` checks hygiene, architecture, OpenAPI and migration history.
- `npm run test:v3` runs against PostgreSQL 17:
  `tests/v3/db-runtime.test.ts`, `tests/v3/idempotency.test.ts`, `tests/v3/concurrency.test.ts`,
  `tests/v3/route-authz.test.ts`, `tests/v3/rls-introspection.test.ts`,
  `tests/v3/jobs.test.ts`, `tests/v3/backup.test.ts` and the existing schema/ETL/restore suites.
- `npm run check:backend-hygiene` enforces the SQLite-free v3 surface and shrink-only baseline.
