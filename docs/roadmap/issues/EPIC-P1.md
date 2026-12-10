<!-- roadmap-key: EPIC-P1 -->
# Phase 1 epic - No wrong numbers (v2.1)

**Roadmap phase:** 1 · **Milestone:** v2.1 · **Issues:** 69

## Goal
Make correctness and evidence non-negotiable.

## Exit gate
0 P0/P1 money defects; the integrity scenario matrix and aggregate consistency are green; the evidence contract is used by every insight; the completeness score ships; export, wipe and restore are proven; security findings are closed or accepted with an owner and expiry; housekeeping and code-health gates are green; no net new junk.

## Entry condition
The Phase 0 exit gate is true. A milestone closes when its gate is true, not when a date arrives.

## Issue index

| ID | Priority | Size | Title |
|---|---|---|---|
| AI-02 | P0 | S | [Evidence and numeric grounding](https://github.com/Sergey-Bar/Penny/issues/454) |
| BE-04 | P0 | S | [Authz and rate limits on every route](https://github.com/Sergey-Bar/Penny/issues/455) |
| CF-21 | P0 | S | [Multi-currency and FX](https://github.com/Sergey-Bar/Penny/issues/456) (duplicate of MC-01) |
| CF-27 | P0 | S | [Data integrity](https://github.com/Sergey-Bar/Penny/issues/457) (duplicate of DI-01) |
| DB-02 | P0 | S | [OS keychain on all platforms](https://github.com/Sergey-Bar/Penny/issues/458) |
| DB-09 | P0 | S | [Export and wipe for every table](https://github.com/Sergey-Bar/Penny/issues/459) |
| DI-01 | P0 | L | [Build the data-integrity scenario matrix](https://github.com/Sergey-Bar/Penny/issues/460) |
| DOM-11 | P0 | S | [Data completeness score](https://github.com/Sergey-Bar/Penny/issues/461) |
| HK-05 | P0 | S | [Docs drift and duplicate roadmaps](https://github.com/Sergey-Bar/Penny/issues/462) |
| MC-01 | P0 | M | [FX normalization not uniform across all ingestion and balance paths](https://github.com/Sergey-Bar/Penny/issues/463) |
| MC-02 | P0 | S | [Screen totals can bypass normalized views](https://github.com/Sergey-Bar/Penny/issues/464) |
| MC-03 | P0 | S | [Refunds can become income in documents, inbox or legacy card files](https://github.com/Sergey-Bar/Penny/issues/465) |
| MC-04 | P0 | S | [Transfer and loan pairing can pair unrelated equal amounts](https://github.com/Sergey-Bar/Penny/issues/466) |
| MC-05 | P0 | M | [Legacy import engine remains a second truth](https://github.com/Sergey-Bar/Penny/issues/467) |
| MC-09 | P0 | S | [Balance `as_of` guard not on every path](https://github.com/Sergey-Bar/Penny/issues/468) |
| MKT-03 | P0 | S | [Penetration test](https://github.com/Sergey-Bar/Penny/issues/469) |
| P-23 | P0 | S | [Reconciliation merge and remove](https://github.com/Sergey-Bar/Penny/issues/470) |
| P-24 | P0 | S | [Synced row metadata lock](https://github.com/Sergey-Bar/Penny/issues/471) |
| P-31 | P0 | S | [Verify: Transfer and refund linking](https://github.com/Sergey-Bar/Penny/issues/472) |
| P-32 | P0 | S | [Verify: Multi-currency at transaction-date rate](https://github.com/Sergey-Bar/Penny/issues/473) |
| SEC-01 | P0 | S | [Authz matrix missing on some routes](https://github.com/Sergey-Bar/Penny/issues/474) |
| SEC-04 | P0 | S | [External penetration test](https://github.com/Sergey-Bar/Penny/issues/475) |
| SEC-06 | P0 | S | [Remote access boundaries](https://github.com/Sergey-Bar/Penny/issues/476) |
| UX-03 | P0 | S | [One insight inbox and evidence card](https://github.com/Sergey-Bar/Penny/issues/477) |
| AI-01 | P1 | S | [Golden suite at 30 tasks, 100% selection](https://github.com/Sergey-Bar/Penny/issues/506) |
| AI-07 | P1 | S | [Prompt injection and red team](https://github.com/Sergey-Bar/Penny/issues/507) |
| API-01 | P1 | S | [One validation and error envelope](https://github.com/Sergey-Bar/Penny/issues/508) |
| API-02 | P1 | S | [OpenAPI completeness and drift](https://github.com/Sergey-Bar/Penny/issues/509) |
| API-03 | P1 | S | [Contract test per route](https://github.com/Sergey-Bar/Penny/issues/510) |
| API-05 | P1 | S | [Rate, body and timeout budgets](https://github.com/Sergey-Bar/Penny/issues/511) |
| API-08 | P1 | S | [Idempotency on retryable mutations](https://github.com/Sergey-Bar/Penny/issues/512) |
| ARCH-01 | P1 | S | [Module boundaries and dependency direction](https://github.com/Sergey-Bar/Penny/issues/513) |
| ARCH-03 | P1 | S | [Contract at the edge](https://github.com/Sergey-Bar/Penny/issues/514) |
| ARCH-04 | P1 | S | [Failure isolation](https://github.com/Sergey-Bar/Penny/issues/515) |
| ARCH-05 | P1 | S | [Code health scorecard](https://github.com/Sergey-Bar/Penny/issues/516) |
| BE-01 | P1 | S | [Backend validation and idempotency](https://github.com/Sergey-Bar/Penny/issues/517) |
| BE-03 | P1 | S | [Migration rollback and rehearsal](https://github.com/Sergey-Bar/Penny/issues/518) |
| DB-03 | P1 | S | [Key rotation and backup re-wrap](https://github.com/Sergey-Bar/Penny/issues/519) |
| DB-04 | P1 | S | [Migration rollback or forward-fix](https://github.com/Sergey-Bar/Penny/issues/520) |
| DB-07 | P1 | S | [Timezone and date boundaries](https://github.com/Sergey-Bar/Penny/issues/521) |
| DB-08 | P1 | S | [Soft delete, retention and purge](https://github.com/Sergey-Bar/Penny/issues/522) |
| DOC-01 | P1 | S | [ADRs and architecture map](https://github.com/Sergey-Bar/Penny/issues/523) |
| DOC-03 | P1 | S | [Runbooks and debugging guide](https://github.com/Sergey-Bar/Penny/issues/524) |
| HK-01 | P1 | S | [No formal file and folder convention](https://github.com/Sergey-Bar/Penny/issues/525) |
| HK-02 | P1 | S | [Duplicate pages, components and dead code](https://github.com/Sergey-Bar/Penny/issues/526) |
| HK-03 | P1 | S | [Unused dependencies and assets](https://github.com/Sergey-Bar/Penny/issues/527) |
| HK-04 | P1 | S | [Dependency upgrade cadence](https://github.com/Sergey-Bar/Penny/issues/528) |
| HK-06 | P1 | S | [Test hygiene](https://github.com/Sergey-Bar/Penny/issues/529) |
| MC-06 | P1 | S | [Possible duplicates can be silently dropped](https://github.com/Sergey-Bar/Penny/issues/530) |
| MC-07 | P1 | S | [Rules can match everything and retroactive undo lacks a user path](https://github.com/Sergey-Bar/Penny/issues/531) |
| MC-11 | P1 | S | [Reconciliation not on every new view or table](https://github.com/Sergey-Bar/Penny/issues/532) |
| MC-12 | P1 | S | [Audit log missing for some sensitive actions](https://github.com/Sergey-Bar/Penny/issues/533) |
| OPS-01 | P1 | S | [Coverage and mutation at target](https://github.com/Sergey-Bar/Penny/issues/534) |
| OPS-02 | P1 | S | [Nightly E2E and flake history](https://github.com/Sergey-Bar/Penny/issues/535) |
| OPS-05 | P1 | S | [Chaos, soak and restore](https://github.com/Sergey-Bar/Penny/issues/536) |
| OPS-08 | P1 | S | [Observability and diagnostics](https://github.com/Sergey-Bar/Penny/issues/537) |
| OPS-09 | P1 | S | [Incident runbook](https://github.com/Sergey-Bar/Penny/issues/538) |
| P-19 | P1 | S | [Export CSV, Excel, JSON and full backup](https://github.com/Sergey-Bar/Penny/issues/539) |
| P-34 | P1 | S | [Session control and revoke](https://github.com/Sergey-Bar/Penny/issues/540) (duplicate of SEC-02) |
| SEC-02 | P1 | S | [Session revocation and suspicious login](https://github.com/Sergey-Bar/Penny/issues/541) |
| SEC-03 | P1 | S | [Scraper process isolation](https://github.com/Sergey-Bar/Penny/issues/542) |
| SEC-05 | P1 | S | [ZAP and ASVS L2 evidence](https://github.com/Sergey-Bar/Penny/issues/543) |
| SEC-07 | P1 | S | [Incident response and disclosure](https://github.com/Sergey-Bar/Penny/issues/544) |
| SEC-08 | P1 | S | [Privacy lifecycle and DSR](https://github.com/Sergey-Bar/Penny/issues/545) |
| SEC-10 | P1 | S | [Exceptions with owner and expiry](https://github.com/Sergey-Bar/Penny/issues/546) |
| API-06 | P2 | S | [Graceful shutdown and task drain](https://github.com/Sergey-Bar/Penny/issues/657) |
| HK-08 | P2 | S | [Repo and branch hygiene](https://github.com/Sergey-Bar/Penny/issues/658) |
| HK-09 | P2 | S | [CI hygiene](https://github.com/Sergey-Bar/Penny/issues/659) |
| PLAT-05 | P2 | S | [Crash and diagnostics opt-in](https://github.com/Sergey-Bar/Penny/issues/660) |

## Rules
- One atomic issue per gap ID and one PR per issue.
- Do not start a P0 issue on top of an unmet P0 gate.
- WIP limit: at most three open tasks per person, one in progress.
- Every issue carries a test plan, evidence and a rollback or flag.
- No competitor names, secrets, real household data or advice language.
- A gap closes with a test, not with prose.

## Exit evidence
The epic closes only when the exit gate above is recorded in the release file with commands, outputs and accepted exceptions that have an owner and an expiry.
