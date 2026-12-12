# 2027 deferred and accepted-risk register

**Updated:** 2026-12-12
**Status:** the GitHub 2027 tracker is at zero open issues. This register records every item that was
closed as **deferred** or **accepted risk**, not as delivered. UX-10, ARCH-02, P-17, CALC-01 and
WEB-01 moved to delivered in [v2.2-release.md](v2.2-release.md); only P-01 remains deferred in
engineering.

The release may claim engineering and design quality. It may not claim a passed external
penetration test, a real-device matrix, a measured beta cohort or a market 10/10.

## Deferred engineering

| Issue | Gap | Current state | Owner | Expiry | Re-open trigger |
|---|---|---|---|---|---|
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
