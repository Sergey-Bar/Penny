# Competitive parity register

This is the maintained parity register. It is refreshed by the release owner before each minor
release; the scoring contract and raw flows live in [`docs/qa/v2-parity.md`](../qa/v2-parity.md)
and [`docs/qa/v2-parity-run.json`](../qa/v2-parity-run.json). The comparison uses a self-hosted
reference app and demo data only.

Last refreshed: **2026-12-23** against the reference self-hosted instance. The verified capability
gap map and 4.1 closure status live in [COMPETITIVE-GAP-MAP.md](COMPETITIVE-GAP-MAP.md); rows there
are checked against code, not against this flow-score snapshot.

| #   | Flow                           | Penny steps | Reference steps | Score   | Gap issue |
| --- | ------------------------------ | ----------- | --------------- | ------- | --------- |
| 1   | First run and connect a source | 3 (73 ms)   | 2 (214 ms)      | 5/5     | none      |
| 2   | Add an account manually        | 1 (6 ms)    | 1 (164 ms)      | 5/5     | none      |
| 3   | Import a file                  | 1 (8 ms)    | 2 (351 ms)      | 5/5     | none      |
| 4   | Categorize and correct         | 3 (14 ms)   | 1 (127 ms)      | 5/5     | none      |
| 5   | Create a rule                  | 2 (9 ms)    | 3 (115 ms)      | 5/5     | none      |
| 6   | Budget month                   | 2 (9 ms)    | 2 (82 ms)       | 5/5     | none      |
| 7   | Goal                           | 1 (5 ms)    | 1 (57 ms)       | 5/5     | none      |
| 8   | Subscription                   | 1 (4 ms)    | 1 (43 ms)       | 5/5     | none      |
| 9   | Investment holding             | 1 (5 ms)    | 1 (163 ms)      | 5/5     | none      |
| 10  | Report                         | 1 (7 ms)    | 1 (55 ms)       | 5/5     | none      |

No competitor name appears in product code or UI copy; the table says "reference app".
