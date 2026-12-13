# ADR 0006: pg-boss on PostgreSQL is the default job queue

- Status: Accepted
- Date: 2026-12-13
- Owners: Penny maintainers
- Depends on: ADR 0004 (PostgreSQL 17)

## Context

Penny already has background work: bank and pension sync, import processing, categorization,
market quotes, backups, integrity checks, notifications and Pip runs. SQLite uses the `jobs`,
`job_attempts` and `runtime_locks` tables plus an in-process scheduler. A multi-device Core and a
desktop cluster need durable work that survives a restart, can be retried and does not require a
second infrastructure service.

The v3.0 plan explicitly starts with `pg-boss` and adds Redis/BullMQ only if a benchmark proves a
need.

## Decision

1. `pg-boss` is the job queue for both distribution profiles. It stores jobs, schedules, retries and
   the dead-letter path in the same PostgreSQL 17 database.
2. A job has an idempotency key, a bounded retry policy with exponential backoff, a timeout, a
   priority and a dead-letter disposition. The worker claims with a lease and records attempts in a
   way that can be audited.
3. Domain schedulers are thin: they enqueue named jobs; they do not run hidden timers in the HTTP
   process. The API remains responsive while the worker handles long imports and syncs.
4. The existing `jobs`/`job_attempts` data is migrated into the new queue model or archived with a
   migration report. A job that cannot be mapped safely fails the ETL verification instead of being
   dropped.
5. Redis, BullMQ or another broker is out of scope until a measured benchmark shows that
   Postgres-backed queues miss a named latency or throughput target. The benchmark and its result
   belong in `docs/qa/v3-jobs.md` before any dependency is added.
6. Queue health is observable: depth, oldest job age, failure rate, retry rate, dead letters and
   worker heartbeat. A stuck worker is visible in `/health` and in the operations runbook.

## Consequences

- One fewer service to install, secure, back up and monitor. The queue inherits Postgres backups,
  RLS and access control.
- Job traffic shares Postgres resources with user queries. The connection pool and worker
  concurrency are bounded; a load test is a release gate.
- The queue schema is a Postgres migration with its own upgrade path. pg-boss upgrades are pinned
  and tested, not floated.
- In-process timers are no longer the source of truth. A process crash no longer loses a scheduled
  job.

## Rejected alternatives

- **Redis/BullMQ now.** Rejected: a second service with its own persistence, memory policy and
  security surface before any measured need.
- **In-memory queue or `setInterval` only.** Rejected: work is lost on restart and cannot be
  observed across devices.
- **A hosted queue service.** Rejected: violates local-first and adds a data processor.
- **One worker per HTTP instance without leases.** Rejected: duplicate imports and double syncs
  under a restart or a second instance.

## Verification

- Queue tests: enqueue, claim, retry, backoff, timeout, dead letter, idempotency, graceful shutdown.
- Crash test: kill the worker mid-job and prove exactly-once effects through the job idempotency key.
- Load test: sustained sync/import jobs while the API keeps its read latency budget.
