<!-- roadmap-key: EPIC-P5 -->
# Phase 5 epic - Whole household (v3.0)

**Roadmap phase:** 5 · **Milestone:** v3.0 · **Issues:** 25

## Goal
Make Penny the household's memory, not only its dashboard.

## Exit gate
A household can start at any stage, see the full picture, take one safe next step and find the proof; the privacy invariant is tested; every person status has a financial path; every partner can connect their own cards with private/shared/joint visibility; estate and transition flows are recoverable.

## Entry condition
The Phase 4 exit gate is true. A milestone closes when its gate is true, not when a date arrives.

## Issue index

| ID | Priority | Size | Title |
|---|---|---|---|
| CF-19 | P0 | M | [Partner and per-profile finance](https://github.com/Sergey-Bar/Penny/issues/486) (duplicate of HH-11, HH-12, HH-13, HH-14, HH-15, HH-16, HH-17, HH-18, HH-19, HH-20) |
| HH-10 | P0 | S | [Household privacy invariant](https://github.com/Sergey-Bar/Penny/issues/487) |
| HH-11 | P0 | S | [Credentials belong to the workspace, not a profile](https://github.com/Sergey-Bar/Penny/issues/488) |
| HH-12 | P0 | S | [Accounts and cards have no owner profile or visibility](https://github.com/Sergey-Bar/Penny/issues/489) |
| HH-14 | P0 | S | [Per-profile privacy is not enforced on every route](https://github.com/Sergey-Bar/Penny/issues/490) |
| HH-19 | P0 | S | [Migration of existing credentials to owner profile](https://github.com/Sergey-Bar/Penny/issues/491) |
| HH-20 | P0 | S | [A member can see another profile's private account](https://github.com/Sergey-Bar/Penny/issues/492) |
| CF-17 | P1 | S | [New immigrants and returning residents](https://github.com/Sergey-Bar/Penny/issues/637) (duplicate of RIGHTS-09) |
| CF-20 | P1 | M | [Estate and documents](https://github.com/Sergey-Bar/Penny/issues/638) |
| HH-01 | P1 | S | [Profiles, roles and permissions](https://github.com/Sergey-Bar/Penny/issues/639) |
| HH-04 | P1 | S | [Support and custody obligations](https://github.com/Sergey-Bar/Penny/issues/640) |
| HH-06 | P1 | S | [Life-stage checklists and modes](https://github.com/Sergey-Bar/Penny/issues/641) |
| HH-08 | P1 | S | [Beneficiary review across products](https://github.com/Sergey-Bar/Penny/issues/642) |
| HH-13 | P1 | S | [Partner onboarding is not a first-class flow](https://github.com/Sergey-Bar/Penny/issues/643) |
| HH-15 | P1 | S | [Revoke, split and "my share" export are partial](https://github.com/Sergey-Bar/Penny/issues/644) |
| HH-16 | P1 | S | [Joint card and authorized-user card are not modeled](https://github.com/Sergey-Bar/Penny/issues/645) |
| HH-18 | P1 | S | [Credential share consent and audit are missing](https://github.com/Sergey-Bar/Penny/issues/646) |
| P-18 | P1 | S | [Family sharing granularity](https://github.com/Sergey-Bar/Penny/issues/647) |
| PS-01 | P1 | L | [Person statuses are not a coverage matrix](https://github.com/Sergey-Bar/Penny/issues/648) |
| RIGHTS-09 | P1 | S | [New immigrant and returning resident rights are missing](https://github.com/Sergey-Bar/Penny/issues/649) |
| CF-23 | P2 | S | [Person loans and receivables](https://github.com/Sergey-Bar/Penny/issues/696) |
| DOM-12 | P2 | S | [Multi-domain scenario engine](https://github.com/Sergey-Bar/Penny/issues/697) |
| HH-09 | P2 | S | [Divorce, single parent, roommate, blended](https://github.com/Sergey-Bar/Penny/issues/698) |
| HH-17 | P2 | S | [Per-member budget and goal are partial](https://github.com/Sergey-Bar/Penny/issues/699) |
| RIGHTS-11 | P2 | S | [Bereavement, widowhood and estate rights are partial](https://github.com/Sergey-Bar/Penny/issues/700) |

## Rules
- One atomic issue per gap ID and one PR per issue.
- Do not start a P0 issue on top of an unmet P0 gate.
- WIP limit: at most three open tasks per person, one in progress.
- Every issue carries a test plan, evidence and a rollback or flag.
- No competitor names, secrets, real household data or advice language.
- A gap closes with a test, not with prose.

## Exit evidence
The epic closes only when the exit gate above is recorded in the release file with commands, outputs and accepted exceptions that have an owner and an expiry.
