# MKT-01 · Usability study

**Owner:** Product owner · **Status:** open · **Closure:** 12–18 households; 80% task success

## What this must prove

A person who has never seen Penny can connect a source, read the month and take one safe next step
without a guided tour. The study measures the product, not the facilitator.

## Participants

- 12–18 households, at least 4 single-person and 4 with children, a mix of iPhone and Android.
- At least 3 participants who are not fluent in English and use the Hebrew interface.
- A household that currently uses a spreadsheet and one that uses another finance app.
- No employee, contractor or family member of the maintainer.

## Consent and privacy

Written consent before the session: purpose, recording, retention (delete raw recordings after 90
days), withdrawal, and that no real bank credentials are entered. Use the demo workspace; if a
participant connects a real source, the recording stops and only the demo data is captured.

## Tasks (pass = completed without a hint)

1. Connect a demo bank and confirm the first sync.
2. Find last month's spending and explain one category.
3. Set a monthly budget for one category.
4. Create one goal and say what the next step is.
5. Find a charge that looks wrong and say what Penny suggests.
6. Install the PWA on the phone and open it once.

Task success is `completed / attempted`; the study passes at **80% or more**. Record time on task,
one quote per participant and any moment the participant says "I don't know what this means".

## Artifacts in `artifacts/mkt-01/`

- `consent-template.md` — signed copies stay outside the repository; this is the template.
- `screener.md` — the recruitment questions and the accepted quotas.
- `task-script.md` — the exact facilitator script, Hebrew and English.
- `results.csv` — `participant,household_type,device,task1..task6,success_count,seconds,notes`.
- `summary.md` — counts, success rate, top five confusions, fixes opened with issue links.

## Exit checklist

- [ ] 12–18 households completed, quotas met.
- [ ] 80% task success, with the denominator stated.
- [ ] Top confusions have an owner and an issue.
- [ ] Raw recordings deleted after the retention window.
- [ ] Summary linked from the MKT-01 issue; the pack is `collected` only then.
