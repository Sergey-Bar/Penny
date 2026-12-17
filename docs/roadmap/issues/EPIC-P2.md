<!-- roadmap-key: EPIC-P2 -->
# Phase 2 epic - Every source, every shekel (v2.2)

**Roadmap phase:** 2 · **Milestone:** v2.2 · **Issues:** 32

## Goal
A household can get its money in from any realistic source, and a failure is visible before the numbers lie.

## Exit gate
Every supported source has a health state, a fixture, a failure fixture and a fallback; staleness is visible in the product; the import corpus covers every documented format; data can move in without a cloud account.

## Entry condition
The Phase 1 exit gate is true. A milestone closes when its gate is true, not when a date arrives.

## Issue index

| ID | Priority | Size | Title |
|---|---|---|---|
| CF-01 | P0 | M | [Bank and card coverage](https://github.com/Sergey-Bar/Penny/issues/478) |
| CF-02 | P0 | M | [Wallets and P2P](https://github.com/Sergey-Bar/Penny/issues/479) |
| IN-01 | P0 | S | [No single source registry with mode, health, fixture and fallback](https://github.com/Sergey-Bar/Penny/issues/480) |
| P-22 | P0 | S | [Manual-to-bank linking](https://github.com/Sergey-Bar/Penny/issues/481) |
| P-27 | P0 | S | [Sync revocation leaves data](https://github.com/Sergey-Bar/Penny/issues/482) |
| API-09 | P1 | S | [Background jobs owner, retry and visible state](https://github.com/Sergey-Bar/Penny/issues/547) |
| BE-02 | P1 | S | [Jobs, retries, dead-letter and observability](https://github.com/Sergey-Bar/Penny/issues/548) |
| CF-03 | P1 | S | [Foreign payments](https://github.com/Sergey-Bar/Penny/issues/549) |
| CF-04 | P1 | M | [International bank sync](https://github.com/Sergey-Bar/Penny/issues/550) (duplicate of P-01) |
| CF-05 | P1 | S | [Cash, vouchers and prepaid](https://github.com/Sergey-Bar/Penny/issues/551) |
| IN-02 | P1 | S | [Scraper coverage lacks a uniform beta exit](https://github.com/Sergey-Bar/Penny/issues/552) |
| IN-03 | P1 | S | [Site-change and OTP failure states uneven](https://github.com/Sergey-Bar/Penny/issues/553) |
| IN-04 | P1 | S | [File variants and issuer fixtures incomplete](https://github.com/Sergey-Bar/Penny/issues/554) |
| IN-05 | P1 | M | [Email ingestion missing](https://github.com/Sergey-Bar/Penny/issues/555) |
| IN-06 | P1 | S | [SMS/Wallet/Shortcuts are documented but not a first-class pending source](https://github.com/Sergey-Bar/Penny/issues/556) |
| IN-07 | P1 | S | [Pension clearing-house and Har HaBituach need real samples](https://github.com/Sergey-Bar/Penny/issues/557) |
| IN-08 | P1 | S | [Broker and foreign-account coverage uneven](https://github.com/Sergey-Bar/Penny/issues/558) |
| IN-13 | P1 | M | [MAX card sync fails on a new transaction type and page selector](https://github.com/Sergey-Bar/Penny/issues/776) |
| P-01 | P1 | M | [International bank sync providers](https://github.com/Sergey-Bar/Penny/issues/559) |
| P-02 | P1 | S | [PDF statement AI parsing](https://github.com/Sergey-Bar/Penny/issues/560) |
| P-20 | P1 | S | [Bank connection UI states](https://github.com/Sergey-Bar/Penny/issues/561) |
| P-21 | P1 | S | [User-chosen sync hours](https://github.com/Sergey-Bar/Penny/issues/562) |
| P-25 | P1 | S | [Multi-provider and multi-country connections](https://github.com/Sergey-Bar/Penny/issues/563) |
| API-04 | P2 | S | [Pagination, sort and filter](https://github.com/Sergey-Bar/Penny/issues/661) |
| API-07 | P2 | S | [API versioning and deprecation](https://github.com/Sergey-Bar/Penny/issues/662) |
| BE-05 | P2 | S | [Graceful shutdown and task drain](https://github.com/Sergey-Bar/Penny/issues/663) (duplicate of API-06) |
| DB-10 | P2 | S | [Schema docs and ERD](https://github.com/Sergey-Bar/Penny/issues/664) |
| DOC-02 | P2 | S | [API and component docs](https://github.com/Sergey-Bar/Penny/issues/665) |
| IN-09 | P2 | S | [Local connector SDK has a contract but no community path](https://github.com/Sergey-Bar/Penny/issues/666) |
| IN-10 | P2 | M | [AISP/consent flow not available to a normal user](https://github.com/Sergey-Bar/Penny/issues/667) |
| P-03 | P2 | S | [Microsoft Money import](https://github.com/Sergey-Bar/Penny/issues/668) |
| P-26 | P2 | S | [First-sync history window](https://github.com/Sergey-Bar/Penny/issues/669) |

## Rules
- One atomic issue per gap ID and one PR per issue.
- Do not start a P0 issue on top of an unmet P0 gate.
- WIP limit: at most three open tasks per person, one in progress.
- Every issue carries a test plan, evidence and a rollback or flag.
- No competitor names, secrets, real household data or advice language.
- A gap closes with a test, not with prose.

## Exit evidence
The epic closes only when the exit gate above is recorded in the release file with commands, outputs and accepted exceptions that have an owner and an expiry.
