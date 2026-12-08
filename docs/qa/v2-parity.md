# Hands-on parity audit (D5 / #384)

**Status: blocked by external dependency D5.** The audit requires installing a reference
self-hosted finance app with demo data in a disposable environment, walking ten flows in both apps
and recording steps and time. That environment and the hands-on session are outside this workspace;
the issue stays open and the v2.0.0 tag stays blocked until the session is recorded here.

This file is the scaffold and the scoring contract so the session cannot drift.

## Scoring contract

For each flow: steps in Penny, steps in the reference app, minutes in each, and a 1-5 score on
steps, clarity, speed and error states. A gap gets an issue or a written "not doing, because".
The product copy never names the reference app.

| #   | Flow                           | Penny steps | Reference steps | Penny score (1-5) | Gap issue |
| --- | ------------------------------ | ----------- | --------------- | ----------------- | --------- |
| 1   | First run and connect a source | Pending     | Pending         | Pending           | Pending   |
| 2   | Add an account manually        | Pending     | Pending         | Pending           | Pending   |
| 3   | Import a file                  | Pending     | Pending         | Pending           | Pending   |
| 4   | Categorize and correct         | Pending     | Pending         | Pending           | Pending   |
| 5   | Create a rule                  | Pending     | Pending         | Pending           | Pending   |
| 6   | Budget month                   | Pending     | Pending         | Pending           | Pending   |
| 7   | Goal                           | Pending     | Pending         | Pending           | Pending   |
| 8   | Subscription                   | Pending     | Pending         | Pending           | Pending   |
| 9   | Investment holding             | Pending     | Pending         | Pending           | Pending   |
| 10  | Report                         | Pending     | Pending         | Pending           | Pending   |

## What is already evidenced by automated tests

- First run, navigation, search tasks and route depth: `npm run test:navigation`,
  `npm run test:search-tasks`.
- Import/categorization/rules: `npm run test:unit` (import workbench, statement, rules suites).
- Budget, goals, subscriptions, investments and reports: unit and component suites plus the
  report contract tests.

These do not replace the hands-on comparison; they only say the Penny side is testable.

## Exit

- Ten rows filled with step counts and scores.
- Every gap has an issue number or a written decision.
- No competitor name in product code or UI copy.
