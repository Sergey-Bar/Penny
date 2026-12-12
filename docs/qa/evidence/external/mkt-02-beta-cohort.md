# MKT-02 · Beta cohort

**Owner:** Support owner · **Status:** open · **Closure:** 20–50 households; support and retention measured

## What this must prove

Real households can run Penny for four weeks with a support channel that answers, and enough of them
stay to make the product worth maintaining.

## Cohort

- 20–50 households invited from the waitlist, not from the maintainer's contacts.
- At least 6 households with two adults and separate profiles; at least 3 on a phone only.
- One onboarding call or written guide per household; no hands-on data entry by the team.

## Measurements

- Activation: first successful sync or import within 48 hours. Target **≥ 70%**.
- Week-4 retention: a session in week 4. Target **≥ 40%**.
- Support: first response under 24h on weekdays, no unresolved P1 at the end.
- Top three reasons for leaving, with a fix or an explicit non-goal.

## Consent and privacy

Participants agree to anonymised metrics (household id, dates, counts, error codes) and to the
support channel. Raw emails and screenshots stay in the support system, never in this repository.

## Artifacts in `artifacts/mkt-02/`

- `cohort.csv` — anonymised `household_id,invited_at,activated_at,week4_at,left_at,reason`.
- `support-log.md` — count, response times, P1 list and resolution.
- `retention.csv` — weekly active counts for the four weeks.
- `exit-survey.md` — questions and aggregated answers.
- `summary.md` — activation, retention, support and the decisions taken.

## Exit checklist

- [ ] 20–50 households invited, 20+ activated.
- [ ] Four weeks of retention recorded.
- [ ] Support SLA met; no open P1.
- [ ] Summary and decisions linked from MKT-02.
