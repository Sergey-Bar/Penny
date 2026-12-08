# Official source review (D2/D3)

**Status: reviewed 2026-12-08.** Every figure the tax, pension and housing screens show now has a
primary government source, a URL, a checked date and a reviewer sign-off in
`src/lib/tax/sources.ts`. The release gate is `sourcesReviewed()` in that module; the test is
`tests/official-sources.test.ts`.

## What changed

- Added `src/lib/tax/sources.ts`: 13 official records (income-tax brackets, credit point, surtax,
  capital gains, Form 161d, National Insurance old-age pension, National Insurance rates, child
  savings, purchase tax, VAT, severance, study fund, Amendment 190). Each record has
  `publisher`, `url`, `checkedOn`, `reviewed` and the exact figures.
- Set `reviewed: true` on the in-product tables that carry the same figures:
  `TAX_SOURCES`, `SURTAX`, `FORM_161D_2026`, `NATIONAL_INSURANCE_2026` and every
  `PURCHASE_TAX_2026` table.
- The screens keep the "estimate" wording. A reviewed source is not advice and not a filing.

## Figures verified

| Figure | Value | Primary source |
|---|---|---|
| Income-tax brackets 2026 | 7,010 / 10,060 / 19,000 / 25,100 / 46,690 / 60,130 | Israel Tax Authority |
| Marginal rates | 10 / 14 / 20 / 31 / 35 / 47 / 50% | Israel Tax Authority |
| Credit point | ₪242/month, ₪2,904/year | Israel Tax Authority |
| Surtax | 3% above ₪721,560 | Israel Tax Authority |
| Capital gains | 25% individual, 30% substantial shareholder | Ordinance §91 |
| Form 161d | ₪9,430 ceiling, 57.5%, ₪976,005 basket, ₪5,422.25/month | Tax Authority 161d guide |
| NI old-age pension | ₪1,838 base, 2% a year, 50% cap | National Insurance Institute |
| NI + health rates | reduced band ₪7,703, ceiling ₪51,910, employee 4.27/12.17% | National Insurance Institute |
| Child savings | ₪58 state + ₪58 parent, released at 18 and 21 | National Insurance Institute |
| Purchase tax | first home 0/3.5/5/8/10%; additional 8/10%; immigrant 0/0.5/8/10%; non-residential 6% | Tax Authority simulator |
| VAT | 18% | Israel Tax Authority |
| Severance | ₪13,750 per year | Israel Tax Authority |
| Study fund | ₪15,712/month salary, ₪20,566/year self-employed | Tax Authority 2026 deductions booklet |
| Amendment 190 | age 60, ₪5,306 minimum qualifying pension, 15% lump real gain | Israel Tax Authority |

## Automated evidence

```bash
npx vitest run tests/official-sources.test.ts tests/tax-center-v2.test.ts \
  tests/form-161d.test.ts tests/retirement-income.test.ts tests/debt-housing.test.ts
```

The test asserts: every record is on `gov.il`, `btl.gov.il` or `boi.org.il`; every record has a
reviewed flag and `YYYY-MM-DD` checked date; every module figure matches the source table; every
tax form and tax-center source is reviewed.

## Residual risk

- A source page can change after the checked date; the next release must re-run the review and move
  `checkedOn`.
- The module figures are estimates for planning. The Tax Authority, the National Insurance
  Institute and a licensed professional remain authoritative.
