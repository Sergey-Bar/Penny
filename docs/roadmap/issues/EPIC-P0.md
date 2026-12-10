<!-- roadmap-key: EPIC-P0 -->
# Phase 0 epic - Trusted baseline (v2.0)

**Roadmap phase:** 0 · **Milestone:** v2.0 · **Issues:** 32

## Goal
Stop planning on an unproven base.

## Exit gate
v2.0.0 is tagged, installed on clean Windows, macOS, Linux/Docker and desktop, restored from backup and measured. The baseline scorecard is committed. No open P0/P1 release blocker without an owner and an expiry.

## Entry condition
The baseline is confirmed and release approval is available.

## Issue index

| ID | Priority | Size | Title |
|---|---|---|---|
| AI-03 | P0 | S | [Verify: Read-only default and write drafts](https://github.com/Sergey-Bar/Penny/issues/433) |
| CF-28 | P0 | S | [Operability](https://github.com/Sergey-Bar/Penny/issues/434) (duplicate of OPS-12) |
| CF-29 | P0 | S | [Release and code review](https://github.com/Sergey-Bar/Penny/issues/435) (duplicate of REL-01) |
| DB-01 | P0 | S | [Verify: SQLCipher at rest](https://github.com/Sergey-Bar/Penny/issues/436) |
| DOC-06 | P0 | S | [Single source of truth](https://github.com/Sergey-Bar/Penny/issues/437) |
| HH-03 | P0 | S | [Verify: Workspace split, revoke and "my share" export](https://github.com/Sergey-Bar/Penny/issues/438) |
| HK-07 | P0 | S | [Release hygiene](https://github.com/Sergey-Bar/Penny/issues/439) |
| HK-10 | P0 | S | [Generated junk and secrets](https://github.com/Sergey-Bar/Penny/issues/440) |
| IN-11 | P0 | S | [Verify: Provider health, retry, dead-letter and staleness](https://github.com/Sergey-Bar/Penny/issues/441) |
| MC-10 | P0 | S | [Verify: Money and date formatting drift](https://github.com/Sergey-Bar/Penny/issues/442) |
| OPS-06 | P0 | S | [Install and upgrade matrix](https://github.com/Sergey-Bar/Penny/issues/443) |
| OPS-07 | P0 | S | [Release signing and approval](https://github.com/Sergey-Bar/Penny/issues/444) |
| OPS-10 | P0 | S | [Issue ledger and zero-open release](https://github.com/Sergey-Bar/Penny/issues/445) |
| OPS-11 | P0 | S | [Verify: One-command QA](https://github.com/Sergey-Bar/Penny/issues/446) |
| OPS-12 | P0 | S | [Install/config/update/recovery is not zero-touch](https://github.com/Sergey-Bar/Penny/issues/447) |
| P-33 | P0 | S | [Verify: Self-host Docker Compose](https://github.com/Sergey-Bar/Penny/issues/448) (duplicate of PLAT-06) |
| P-35 | P0 | S | [Verify: AI assistant read and write scopes](https://github.com/Sergey-Bar/Penny/issues/449) (duplicate of AI-03) |
| PLAT-06 | P0 | S | [Install matrix](https://github.com/Sergey-Bar/Penny/issues/450) |
| REL-01 | P0 | S | [Release and code review is not a formal playbook](https://github.com/Sergey-Bar/Penny/issues/451) |
| SEC-09 | P0 | S | [Supply chain](https://github.com/Sergey-Bar/Penny/issues/452) |
| UX-01 | P0 | S | [Verify: One Home and one nav graph](https://github.com/Sergey-Bar/Penny/issues/453) |
| AI-04 | P1 | S | [Verify: Provider breadth and timeouts](https://github.com/Sergey-Bar/Penny/issues/495) |
| CF-30 | P1 | S | [UI and UX parity](https://github.com/Sergey-Bar/Penny/issues/496) (duplicate of P-36) |
| COMP-01 | P1 | S | [Competitive parity is not a maintained register](https://github.com/Sergey-Bar/Penny/issues/497) |
| DB-05 | P1 | S | [Verify: Migration tests use the real migrator](https://github.com/Sergey-Bar/Penny/issues/498) |
| DOC-04 | P1 | S | [Contributor path and good-first issues](https://github.com/Sergey-Bar/Penny/issues/499) |
| DOC-05 | P1 | S | [Code owners and review SLA](https://github.com/Sergey-Bar/Penny/issues/500) |
| HH-02 | P1 | S | [Verify: Ownership shares and origin](https://github.com/Sergey-Bar/Penny/issues/501) |
| HH-05 | P1 | S | [Verify: Guardian and managed person](https://github.com/Sergey-Bar/Penny/issues/502) |
| HH-07 | P1 | S | [Verify: Estate, LTC and document vault](https://github.com/Sergey-Bar/Penny/issues/503) |
| P-36 | P1 | S | [UI parity audit](https://github.com/Sergey-Bar/Penny/issues/504) |
| PLAT-04 | P1 | S | [Desktop update and rollback](https://github.com/Sergey-Bar/Penny/issues/505) |

## Rules
- One atomic issue per gap ID and one PR per issue.
- Do not start a P0 issue on top of an unmet P0 gate.
- WIP limit: at most three open tasks per person, one in progress.
- Every issue carries a test plan, evidence and a rollback or flag.
- No competitor names, secrets, real household data or advice language.
- A gap closes with a test, not with prose.

## Exit evidence
The epic closes only when the exit gate above is recorded in the release file with commands, outputs and accepted exceptions that have an owner and an expiry.
