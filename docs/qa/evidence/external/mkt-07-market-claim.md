# MKT-07 · Market 10/10 claim

**Owner:** Product owner · **Status:** open · **Closure:** Publish method and limits after MKT-01/02/03

## What this must prove

Any published "10/10" or equivalent claim names the method, the sample, the date, the limits and the
conflicts. It is published only after the usability study, the beta cohort and the penetration test
have real results.

## Method

- State the dimensions and the weight of each, before the data is collected.
- Show the raw counts behind each dimension; a reader can recompute the score.
- Name the sample (households, devices, dates) and what was **not** measured.
- State the independence of the reviewer and any conflict of interest.
- The claim never compares against a named competitor; it describes Penny and its own method.

## Limits that must appear next to the claim

- Self-hosted, single-household product; no hosted service, no custody, no advice.
- Coverage depends on the providers with a passed beta exit; list them and the date.
- Security is proven by the scoped test and the accepted-risk register, not by the score.
- The score is a snapshot; it expires when a dimension's evidence expires.

## Artifacts in `artifacts/mkt-07/`

- `method.md` — dimensions, weights and the pre-registered scoring rule.
- `data.csv` — the counts behind each dimension, with sources.
- `limits.md` — what was not measured and the expiry date.
- `signoff.md` — author, reviewer, date, conflicts.

## Exit checklist

- [ ] MKT-01, MKT-02 and MKT-03 are collected.
- [ ] Method was written before the data; the data reproduces the score.
- [ ] Limits and expiry are published with the claim.
- [ ] No competitor name and no advice language.
