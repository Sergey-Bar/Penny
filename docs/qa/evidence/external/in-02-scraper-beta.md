# IN-02 · Scraper beta exit

**Owner:** Ingestion owner · **Status:** open · **Closure:** Sustained cycle, 3 consecutive nightly, 0 P1, 50 syncs per provider

## What this must prove

A provider leaves beta only after a sustained, observed cycle, not after one successful sync. The
evidence is the nightly history, the per-provider counts and the defect list.

## Rule

For each provider:

- Three consecutive nightly runs pass on the release build.
- 0 open P1 (wrong totals, leaked credential, a sync that corrupts data).
- At least 50 successful syncs across at least 10 distinct demo/test credentials or fixtures.
- The failure states are exercised: wrong password, OTP timeout, bot block, site change, timeout,
  rate limit, partial response.
- `npm run check:source-freshness` and `GET /api/ops/status` show the provider healthy.

No real household credential appears in the artifacts; use synthetic/demo credentials and fixture
responses. A provider that cannot meet the rule stays beta; the UI and docs say so.

## Artifacts in `artifacts/in-02/`

- `providers.csv` — `provider,beta_since,nightly_passes,syncs,distinct_credentials,p1_open,status`.
- `nightly-runs.csv` — date, build, provider, result, error code.
- `failure-states.md` — the seven states with the observed copy.
- `defects.csv` — id, severity, provider, status.
- `summary.md` — which providers graduated, which stayed beta and why.

## Exit checklist

- [ ] 3 consecutive nightly passes per graduating provider.
- [ ] 50 syncs / 10 credentials per provider, synthetic only.
- [ ] 0 open P1.
- [ ] Failure states observed and worded.
- [ ] Source freshness and ops status attached.
