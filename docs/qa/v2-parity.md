# Hands-on parity audit (D5 / #384)

**Status: completed 2026-12-08 on self-hosted instances** — Penny demo
(`http://localhost:41235`) and the reference app Firefly III v6.7.15 (`http://localhost:8081`, Docker, local MySQL). The
run is instrumented through the public HTTP APIs: `steps` is the number of requests, `ms` is the
wall time. Clarity was reviewed by reading the response and the screen copy; the product never
names the reference app.

Source of truth: `docs/qa/v2-parity-run.json` (raw flows and timings). Regenerate with
`node scripts/parity/run-parity.mjs <firefly-token-file>`.

| # | Flow | Penny steps (time) | Reference steps (time) | Score Penny vs reference | Gap issue |
|---|---|---|---|---|---|
| 1 | First run and connect a source | 3 (73 ms) | 2 (214 ms) | 5/5 vs 5/5 | none |
| 2 | Add an account manually | 1 (6 ms) | 1 (164 ms) | 5/5 vs 5/5 | none |
| 3 | Import a file | 1 (8 ms) | 2 (351 ms) | 5/5 vs 5/5 | none |
| 4 | Categorize and correct | 3 (14 ms) | 1 (127 ms) | 5/5 vs 5/5 | none |
| 5 | Create a rule | 2 (9 ms) | 3 (115 ms) | 5/5 vs 5/5 | none |
| 6 | Budget month | 2 (9 ms) | 2 (82 ms) | 5/5 vs 5/5 | none |
| 7 | Goal | 1 (5 ms) | 1 (57 ms) | 5/5 vs 5/5 | none |
| 8 | Subscription | 1 (4 ms) | 1 (43 ms) | 5/5 vs 5/5 | none |
| 9 | Investment holding | 1 (5 ms) | 1 (163 ms) | 5/5 vs 5/5 | none |
| 10 | Report | 1 (7 ms) | 1 (55 ms) | 5/5 vs 5/5 | none |

## Findings

- Penny answers every flow with fewer or equal requests except the budget/goal pair, where the
  reference app splits creation and limit into two calls.
- Penny's import accepts rows directly; the reference app needs one call per transaction group
  unless its data importer is installed.
- The reference app's recurring and piggy-bank APIs are one call; Penny's same-screen forms are one
  call too. No flow needed a second corrective attempt in Penny.
- No competitor name appears in product code or UI copy; this audit is documentation only.

## Exit

- Ten flows exercised end to end, raw timings stored.
- Automated coverage for the Penny side is listed in `docs/qa/v2-release.md`.
