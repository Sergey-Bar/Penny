# P0 baseline - v1.2.0

Base: `release/v1.1.3-trust` at `ea77251089e8effa1569f697fdd99db98ef4655e`
Captured from the v1.1.3 candidate scorecard on 2026-12-05, before the v1.2.0 IA work.

| Signal                | v1.1.3 baseline                                      | v1.2.0 candidate                                             |
| --------------------- | ---------------------------------------------------- | ------------------------------------------------------------ |
| Unit tests            | 5,687 passed; 589 files                              | 5,757 passed / 1 skipped; 602 files                          |
| Coverage              | 96.30 / 90.96 / 96.71 / 97.68                        | 96.14 / 90.79 / 96.61 / 97.55                                |
| P0 e2e                | 52 passed / 24 skipped                               | 52 passed / 24 skipped, three consecutive runs               |
| Rest e2e              | 74 passed / 265 skipped                              | 74 passed / 265 skipped                                      |
| Nightly routes        | full route tier green on `main`                      | 105 desktop routes passed                                    |
| Visual                | 81/81 pinned Linux                                   | 81/81 pinned Linux after intentional baseline update        |
| Restore drill         | 1,000 transactions, 107 migrations                   | 1,000 transactions, 108 migrations                           |
| ZAP baseline          | 0 FAIL / 0 WARN                                      | 0 FAIL / 2 reviewed WARN (10019, 10031)                      |
| Docker                | build + health + volume persistence                  | 3.19GB build + health + stop/start volume persistence        |
| Install matrix        | 5/5 scopes                                           | 5/5 scopes                                                   |

The only metric that moved backwards is branch coverage (90.96 -> 90.79), still above the 90 floor;
the drop is the new onboarding, navigation and trusted-proxy branches, all covered by new tests.
The visual gate was regenerated and compared in `mcr.microsoft.com/playwright:v1.64.1-noble`; the host is Windows only for unit/e2e runs.
