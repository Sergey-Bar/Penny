# MKT-04 · Native review

**Owner:** Product owner · **Status:** open · **Closure:** Russian signed; Arabic out of scope

## What this must prove

The Russian interface is reviewed by a native speaker with finance-product experience. It is not a
machine translation. Arabic is explicitly out of scope for this release; the interface falls back to
English and the fallback is documented.

## Reviewer

A native Russian speaker who uses a finance app in Russian, independent of the translator. They sign
the glossary and the sign-off, and may reject a string without giving a replacement.

## Review scope

- `src/i18n/messages/ru.json` and every string it covers: onboarding, settings, errors, empty states,
  money and date labels, the bot and email copy.
- Terminology consistency: budget, goal, category, transaction, account, card, sync, credential.
- Tone: no advice, no blame, no unexplained English. Native plural rules and gender-neutral forms.
- Placeholders and ICU plurals keep the English meaning; no raw key and no English sentence in a
  Russian value.

## Artifacts in `artifacts/mkt-04/`

- `glossary.md` — the agreed Russian terms.
- `issues.csv` — `key,current,proposed,severity,status`.
- `reviewer-signoff.md` — name, date, scope, what was not reviewed.
- `summary.md` — coverage count, open issues, and the decision on Arabic.

## Exit checklist

- [ ] Native reviewer signed the glossary and the interface.
- [ ] No open High terminology or tone issue.
- [ ] `tests/i18n.test.ts` and the Hebrew/Russian checks pass.
- [ ] Arabic explicitly recorded out of scope with the fallback behaviour.
