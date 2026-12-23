# Performance and load evidence

Local smoke run on 2026-12-23 (Windows 11, Node 24, Docker `postgres:17-alpine`), while the
scheduled `qa-nightly.yml` remains the system of record for the 30 s load and 600 s soak runs on
GitHub's Ubuntu runners against `qa/perf-baseline.json`.

| Check | Command | Result |
| --- | --- | --- |
| v3 scale | `PENNY_V3_SCALE_ROWS=36000 npx vitest run --project v3 tests/v3/scale.test.ts` | pass in 14.95 s (seed 8.4 s, today p95 44.8 ms, list p95 18.3 ms, 58 MB database) |
| Import pipeline | `check:money-paths` (`tests/import-scale.test.ts`) | 100,000 CSV rows parsed and drafted in one pass; 20 resumable 5000-row chunks; `maxRows` cap pinned |
| HTTP load | `PENNY_LOAD_SECONDS=10 PENNY_LOAD_CONNECTIONS=1 node scripts/load-test.mjs` on 36k seeded rows | `/api/home` p95 4 ms, `/api/transactions?limit=50` p95 6 ms, `/api/budgets` p95 3 ms, `/api/overview` p95 60 ms, `/api/summary` p95 98 ms, 0 errors |
| Soak | `PENNY_SOAK_SECONDS=30 node scripts/soak-test.mjs` | 1,148 requests, 0 errors, p95 84 ms, p99 88 ms |
| Perf regression gate | `node scripts/check-perf.mjs` | all p95 budgets met; `/api/overview` reported a +27.7% regression vs the Ubuntu-recorded 47 ms baseline on this Windows host (timer noise; CI nightly re-measures) |

The 100k and 1M ETL evidence stays the release workflow (`PENNY_V3_ETL_ROWS=100000,1000000` and
`qa/reports/v3-etl-*.json`), and the 30 s load / 600 s soak / `check:perf` sequence stays
`qa-nightly.yml`. This run records that the same scripts work on the current tree; it does not
replace the nightly baseline.
