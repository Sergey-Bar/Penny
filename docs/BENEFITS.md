# Benefits: partner offers and data-backed matches

The Benefits tab shows a small, approved catalogue of Israeli partner offers and, when the household's own data supports it, why an offer may be relevant. It is not an advice engine, a lead marketplace, or a second recommendation system.

## The promise

- **The catalogue is shared.** `data/benefits.json` is the single source of truth for the app, the website offer pages (`scripts/site/build-offers.py`) and tests. Do not hardcode an offer's value, link, eligibility or dates in a component.
- **Matching is local and deterministic.** No model decides who sees an offer. `src/lib/benefits.ts` reads the existing suggestions, transactions, assets, policies and settings, and returns a match only when the estimated annual impact is at least ₪100.
- **One primary offer per opportunity.** Matches are not summed. Alternatives stay in the full catalogue.
- **Compensation never ranks.** `affiliate` is disclosed; `compensation` is display metadata only and is never read by the matcher. Sorting is saving, then confidence, then fewer steps, then catalogue order.
- **The general catalogue is not personalization.** Turning off personalized matches in Settings leaves the full catalogue available with the same terms, dates and disclosure.

## Route and UI

- `src/app/benefits/page.tsx` renders the server page and passes the validated catalogue and Israel-local date to `BenefitsHub`.
- `src/components/benefits/benefits-hub.tsx` uses the existing `["suggestions"]` query key for matches, and the server-provided catalogue for the general list.
- Filters: For you, All, Banking, Trading, Everyday, Worth checking. Everyday includes the cash-flow category.
- For you shows only data-backed partner offers: no stale offers, no `unlikely` eligibility, no review-only findings, one card per offer.
- Worth checking shows review-only findings (overdraft interest, fund fees, overlapping insurance, price rises, non-grocery leaks, idle cash). These have an internal next step, not an affiliate CTA.
- Every affiliate CTA opens in a new tab with `rel="sponsored noopener noreferrer"`. A referral code is shown for copying, never auto-filled.
- The disclosure is visible next to the CTA and at the top of the page.

## Catalogue shape

`data/benefits.json`:

```json
{
  "version": 1,
  "updatedAt": "2026-12-19",
  "offers": [
    {
      "id": "onezero-bank",
      "category": "bank",
      "partner": "ONE ZERO",
      "eligibility": {
        "newCustomerOnly": true,
        "minDeposit": 500,
        "minMonthlyTransfer": 5000,
        "minActivityDays": 90,
        "requiresCode": "SBRARZA3",
        "earlyClosurePenalty": false
      },
      "ctaUrl": "https://...",
      "termsUrl": "https://...",
      "sourceUrl": "https://...",
      "validFrom": "2026-12-01",
      "validUntil": null,
      "lastVerified": "2026-12-01",
      "affiliate": true,
      "featured": false,
      "compensation": null,
      "disclosure": { "he": "...", "en": "...", "ru": "..." },
      "translations": {
        "he": {
          "title": "...",
          "summary": "...",
          "valueLabel": "...",
          "steps": ["..."],
          "terms": "...",
          "eligibilityNote": "..."
        },
        "en": {},
        "ru": {}
      },
      "match": {
        "opportunityTypes": ["fees", "fx", "fxMarkup"],
        "categories": ["bank"],
        "maxSaving": 600,
        "estimatedValue": 600
      },
      "sortValue": 10
    }
  ]
}
```

Rules enforced by `parseBenefitCatalog`:

- unique id, supported category, HTTPS links, valid ISO dates, `lastVerified` inside the offer window;
- complete Hebrew, English and Russian strings and disclosures for every offer;
- at least one opportunity type and one step;
- `maxSaving` and `estimatedValue` finite and non-negative;
- an expired offer is hidden, not deleted; an offer whose `validFrom` is still in the future is not
  shown yet. An offer not verified for 90 days is stale and is hidden from For you.

The app currently ships seven offers: one bank, three trading accounts, one cash-flow/everyday subscription,
one featured everyday referral offer (COVER) and one everyday money-transfer offer (Wise, not matched into For you). Russian is in the catalogue for the offer copy; the app interface
remains Hebrew and English.

A featured offer (`featured: true`) is shown in a "New offer" block under the disclosure and
above the filters when it is not already part of the current list. It is not matched into For you: its `match`
uses the `referral` opportunity type, which the matcher never emits, so it stays in the general catalogue and the
featured block. The reader signs up through our link and gets the
free service; the ₪100 goes to whoever refers a friend, and the copy and the disclosure say so.

## Matching signals

| Signal                | Source                                                                            | Result                                                                    |
| --------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Bank fees             | `suggestions.fees`, with trading commissions and FX excluded                      | Bank offer; capped at `maxSaving`                                         |
| FX conversion/markup  | `suggestions.fx`, `suggestions.fxMarkup`                                          | Bank offer with no FX fees; capped                                        |
| Trading commissions   | `suggestions.commissions` (`עמלת קנייה`, `עמלת מכירה`, `עמלת מסחר`, `commission`) | The trading offer with the highest capped saving                          |
| Overdraft interest    | `suggestions.interest`                                                            | Review-only                                                               |
| Fund management fees  | `fundFeeGap()` and the benchmark table                                            | Review-only                                                               |
| Overlapping insurance | `insuranceOverlaps()`                                                             | Review-only                                                               |
| Price rises           | `suggestions.price`                                                               | Review-only; multiple rises are added into one finding                    |
| Grocery leak          | `suggestions.leak` and the transaction category                                   | Everyday offer only for Groceries/Supermarket/Food; otherwise review-only |
| Other leak            | `suggestions.leak`                                                                | Review-only                                                               |
| Idle cash             | `suggestions.idle`                                                                | Review-only                                                               |

Details:

- **Threshold.** No personalized match below ₪100 estimated annual impact.
- **Data sufficiency.** Fewer than three months of data lowers confidence and sets eligibility to `checkTerms`.
- **Eligibility.** New-customer status is never inferred: a `newCustomerOnly` offer always shows `checkTerms`. A minimum deposit/transfer is marked `unlikely` only when it clearly exceeds a known checking/liquid balance or known monthly income, and `unlikely` matches are kept out of For you.
- **Stale/expired.** Stale partner matches are kept out of For you and marked "terms may have changed" in All. Expired offers are not shown.
- **Dismissal.** Removing a match stores `benefit:<benefitId>` through the existing dismissal API. A dismissed benefit is filtered from the feed.
- **No advice copy.** Match strings describe the household's data and the offer's terms; they do not say "recommended" or tell the reader to switch.

## Privacy and settings

Matching runs in the server process on the local SQLite data. Nothing is sent to an AI provider, an analytics service or a partner for matching. The Settings → General → Benefits matching switch stores `benefit_personalization=false`; the feed then returns no personalized matches while the catalogue remains available.

## Adding or updating an offer

1. Edit `data/benefits.json` (all three translations, links, dates, eligibility, disclosure, `maxSaving`).
2. If the offer is new to the website, add its id and editorial blocks in `scripts/site/build-offers.py` and update `SITE_OFFER_IDS`.
3. Run `python scripts/site/build-offers.py website` and review the generated HTML.
4. Update the tests if the number or ids of offers changes.
5. Run:

```bash
npm run typegen && npm run typecheck
npm run lint
npm run test:unit
npm run test:components
```

The catalogue validator fails a missing translation, an HTTP link, an out-of-window date, a duplicate id or an unknown category/opportunity type.

## Tests that own this feature

- `tests/benefits-catalog.test.ts` – schema, dates, links, translations, expiry and stale logic.
- `tests/benefit-match.test.ts` – signals, threshold, capping, eligibility, ranking, dismissal, no double counting, no compensation effect, Russian copy.
- `tests/suggestion-feed-benefits.test.ts` – feed integration, expired offers, dismissals, the privacy switch and empty households.
- `tests/suggestion-feed-catalog-error.test.ts` – an invalid catalogue omits offer matches but keeps suggestions working.
- `tests/suggestions.test.ts` – trading commissions and FX charges stay separate from bank fees.
- `tests/benefits-route.test.ts` – `GET /api/suggestions` contract for `benefitMatches`.
- `tests/benefits-i18n.test.ts` – Hebrew/English key parity.
- `tests/benefits-site-sync.test.ts` – website values, links, the COVER card in the pension tab and checked date match the catalogue in he, en and ru.
- `tests/components/benefits-hub.test.tsx` – filters, disclosure, external-link safety, empty/error states, review-only cards and Russian strings.
- `tests/navigation-routes.test.ts` – seven hubs, `/benefits` reachable, row budget.
- `e2e/benefits.spec.ts` – route, filters, disclosure, responsive layout and no console errors.

## Limitations

- The catalogue is small and manually curated; availability, eligibility and values can change on the partner's site.
- The saving estimate is a conservative local estimate, not a quote or a guarantee.
- The app does not open accounts, prefill forms, transfer money or apply a referral code.
- Russian offer copy is in the catalogue; the app interface is still Hebrew/English only.
