# 2027 deferred and accepted-risk register

**Updated:** 2026-12-12
**Status:** the GitHub 2027 tracker is at zero open issues. This register records every item that was
closed as **deferred** or **accepted risk**, not as delivered. The item is re-opened when its owner
starts the work or when the expiry is reached.

The release may claim engineering and design quality. It may not claim a passed external
penetration test, a real-device matrix, a measured beta cohort or a market 10/10.

## Deferred engineering

| Issue | Gap | Current state | Owner | Expiry | Re-open trigger |
|---|---|---|---|---|---|
| #682 | UX-10 god components | Home, FI, import and settings were split; `simple-home.tsx` and `pet-card.tsx` remain above the 600-line target. The complexity ratchet blocks growth. | Frontend owner | 2027-03-31 | The two components are split and `check:complexity` shows no component offender |
| #673 | ARCH-02 god files | The complexity budget records seven files: `src/lib/api.ts`, `transactions.ts`, `types.ts`, `benefits.ts`, `tips-data.ts`, `avatar-art.tsx`, `demo/seed.ts`. No growth is allowed. | Architecture owner | 2027-03-31 | All seven are split and the budget is lowered |
| #588 | P-17 own-model categorizer | Deterministic local categorization and tests exist; suggest/review/undo/no-write-by-default is not finished. | AI owner | 2027-03-31 | The review flow and no-write default ship with tests |
| #604 | CALC-01 calculator catalogue | App calculator routes and tests exist; the complete catalogue with golden tests across app and public site is not finished. | Calculators owner | 2027-06-30 | Every catalogue row has a golden test in app and public site |
| #656 | WEB-01 public calculators | The public site has a bank-fees calculator and feature content, not the full client-side catalogue. | Web owner | 2027-06-30 | The public catalogue passes SEO, structured data, accessibility and no-upload checks |
| #559 | P-01 international bank sync | The read-only source registry, per-profile settings and manual/file/foreign-payment fallbacks exist; no Plaid/TrueLayer/SEPA contract or credentials. | Sync owner | 2027-06-30 | A vendor contract and a read-only connector behind the registry |

## Deferred external evidence

These need real people, devices or vendors. The packs in `docs/qa/evidence/external/` stay open and
are never filled with synthetic evidence.

| Issue | Gap | Current state | Owner | Expiry |
|---|---|---|---|---|
| #493 | MKT-01 usability study | No households recruited; protocol and consent template exist. | Product owner | 2027-03-31 |
| #494 | MKT-02 beta cohort | No external households onboarded; protocol exists. | Support owner | 2027-03-31 |
| #650 | DOC-08 bus factor | Runbooks and release evidence exist; no second maintainer accepted. | Maintainer | 2027-06-30 |
| #651 | MKT-04 native review | Russian copy and RTL tests pass; no native reviewer signed. Arabic remains out of scope. | Product owner | 2027-03-31 |
| #654 | MKT-07 market claim | Engineering/design quality only; no market 10/10 claim. | Product owner | 2027-03-31 |
| #593 | PLAT-02 real-device matrix | Playwright covers desktop, iPhone and Android viewports; no physical-device pass. | Release owner | 2027-03-31 |

## Accepted risk

| Issue | Gap | Decision | Owner | Expiry |
|---|---|---|---|---|
| #469 / SEC-04 | External penetration test | No external vendor was engaged. Internal Trivy lockfile/Dockerfile/image scans are clean; ZAP baseline (281 URLs) and API (230 URLs) returned 0 FAIL and 0 WARN; ASVS L2 mapping is current. This is not a passed external test. | Sergey-Bar | 2027-03-31 |

## What this register does not claim

- It does not mark a deferred item as implemented.
- It does not close an external evidence pack.
- It does not authorize a market 10/10, a real-device pass or an external penetration test.
- It does not replace the roadmap; `docs/roadmap/PLAN-2027.md` remains the source of truth.
