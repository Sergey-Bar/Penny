# Code review and hygiene - v1.2.0

Date: 2026-12-06
Branch: `release/v1.2.0-p0` at `ea772510` (`release/v1.1.3-trust`)
Scope: all code changes in the working tree except the pre-existing `website/` and `scripts/site/`
edits, which came from `site/v1.1.3-links` before this work.

Method: four independent read-only review passes (backend, frontend/IA, migrations/tests, hygiene),
manual diff review, `git diff --check`, secret/sink scans, full unit/component/e2e/visual gates and
an in-place upgrade simulation. Every finding below was re-validated after the fix.

## Verdict

The release candidate is **not approved for tagging yet**, but all code-level blocking findings from
this review are fixed and the automated gates are green. The remaining items are external evidence
(human studies, external pentest) and one documented architectural limitation (loopback Host trust).
No commit or tag was created by this review.

## Fixed in this review

| Severity | Finding                                                                 | Fix / evidence                                                                 |
| -------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| High     | Forged `X-Forwarded-Proto` still made `request.url` look HTTPS in Next 16 | `requestIsHttps` trusts the URL scheme only when no forwarded header exists; tests use an `https://` URL plus the forged header (`tests/lock-unlock-trust.test.ts`). |
| High     | A real bank sync never stamped `source/as_of`, bypassing the undo guard   | `saveAccountBalances` now writes `source='sync'` and the day; the undo test uses the production writer (`tests/import-save.test.ts`). |
| High     | Fund-level pension cleanup could delete a sibling connection's assets     | Fund-wide stale rows are filtered by current/sibling scope; added a removed-product sibling test (`tests/pension-sync.test.ts`). |
| High     | Linux visual baselines were stale; the pinned gate would diff              | Regenerated and compared 80 `*-linux.png` in `mcr.microsoft.com/playwright:v1.64.1-noble`; removed Windows baselines. |
| High     | Connections hub lost sync, import links still pointed at Data              | Restored `SyncActions`, mapped every import/connect CTA to `/settings/connections?tab=…`, and added `?sync=1` where sync is intended. |
| High     | Existing pension/investment-house connections were not manageable         | Connected tab now renders `InvestmentHouses mode="connected"`; open banking is not duplicated. |
| High     | Version metadata still said 1.1.3                                         | `package.json`, lock and `sonar-project.properties` are 1.2.0.                  |
| Medium   | `/api/summary` mixed calendar spend with budget-period category rows      | Category spend/previous spend/uncategorized now use the budget range; the dashboard requests `basis=budget` and shows its explicit dates. Test asserts the alignment. |
| Medium   | Old users were marked as having done lock/backup/remote without seeing them | Legacy steps map explicitly; new protective steps are `skipped`, not `done`; tests assert the statuses. |
| Medium   | Migration 110 used the profile backup path, not `data/backups`             | Removed 110 from the profile list; the upgrade test asserts a `*-migration.db` backup. |
| Medium   | Legacy onboarding migration was not atomic                                | Insert + global-key delete now run in one transaction with `ON CONFLICT DO NOTHING`. |
| Medium   | 2027 tax pack was reported as current/checked                             | Extract/apply require `status:"current"`; added 2027 stale tests.                 |
| Medium   | Card statements with debit/credit columns were forced to bank             | Card header is checked before the bank column shortcut; added a card test.        |
| Medium   | A positive-majority bank export was flipped to expenses                   | Positive amounts are flipped only when the header says card; bank positive rows stay income; test asserts both. |
| Medium   | Skipped steps never reached the checklist and labels fell back to keys    | Per-step `onSkip` records `skipped`; checklist includes skipped; missing labels added. |
| Medium   | New-workspace finish dropped the user into first-run onboarding           | Finish always saves `complete`, including a new workspace.                        |
| Medium   | Connections tab ignored Back/Forward and re-synced on remount             | URL is the tab source of truth; `SyncActions` clears `sync=1` after it fires.      |
| Medium   | `/welcome` CTAs dead-ended and guarded preview links bounced              | `/setup?step=…` now re-opens a past step; Review/Investments point at unguarded Connections. |
| Low      | Other findings                                                           | XLSX empty-sheet boundary, previous-period end-of-day, reset-before-read, document undo warning, lock-lost log, tax source provenance, ESLint UTC selector, ZAP regex/register, test isolation, upgrade scope, docs counts. |

## Residual risks (documented, not code-fixable here)

| Risk | Why it remains | Mitigation |
| ---- | -------------- | ---------- |
| Loopback unlock trusts the `Host` header | Next has no socket address on the Request; a LAN client can forge `Host: 127.0.0.1` and reach the unlock route if LAN access is on. It cannot sniff the owner's passphrase, but it can brute-force/poison the local bucket. | Bind to loopback when LAN is off; keep the per-IP lockout; the documented support matrix says plain-HTTP LAN unlock is refused. A custom server socket check is the real fix. |
| Cloudflare quick tunnel / generic cert proxy remote unlock | Those edges send no Tailscale/Cloudflare marker, so `requestIsHttps` deliberately refuses them. | Use Tailscale Serve or Cloudflare Access named; unlock locally otherwise. Documented in `docs/security.md`. |
| `import-workbench` branch floor 89% | V8 platform difference on optional fallbacks; all other named P0 components are ≥90. | Documented in the components coverage config and scorecard; ratchet remains. |
| Human studies and external pentest | Cannot be performed by an AI. | Internal design review and an automated 20-task panel are in `docs/qa/design-review-v1.2.md` and `docs/qa/usability-panel-v1.2.md`; the human gates remain owner-external. |

## Upgrade scenario

`tests/upgrade-v1.2.test.ts` builds a real database with every migration through 109, drops
`onboarding_progress`/`onboarding_events`, seeds money, a plan and a legacy `onboarding_step`, then
runs the current migration set. It asserts:

- 110 applies exactly once and re-running is idempotent;
- transactions and the plan survive; `foreign_key_check` is empty;
- a `*-migration.db` backup exists before the upgrade;
- legacy `connect`, `budgets` and `tour` map to the new journey and protective steps are not marked done;
- a workspace with existing money is never trapped in first-run onboarding;
- a second workspace does not inherit the legacy key.

`scripts/qa/install-matrix.mjs --scope=upgrade` now runs this test with the 105→106 upgrade tests.

## Final evidence

| Gate | Result |
| ---- | ------ |
| `npm run qa:all` | exit 0 (typegen, typecheck, lint, format, encoding, tokens, knip, OpenAPI, test-focus, security, coverage, components) |
| Unit / coverage | 5,757 tests; 96.18 statements / 90.83 branches / 96.61 functions / 97.57 lines |
| Components | 278 passed |
| E2E P0 | 52 passed / 24 skipped, three consecutive runs, 0 failed |
| E2E rest | 74 passed / 267 skipped, 0 failed |
| Nightly routes | 105 desktop routes passed |
| Visual | 81/81 in the pinned Linux Playwright image |
| Upgrade | migration 110 simulation green; install-matrix upgrade scope green |
| Build | `next build` green (132 pages) |

## Recommendation

Commit the working tree on `release/v1.2.0-p0` only after the owner accepts the loopback residual
and the external human/pentest gates. Do not tag from a dirty tree; the current tree contains
pre-existing `site/v1.1.3-links` website edits that should be reviewed separately.
