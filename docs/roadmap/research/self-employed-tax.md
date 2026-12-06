# Self-employed tax reserve

Checked: 2026-12-06 · Year: 2026 · Scope: Israel · No personal data · Not tax advice

## What is due, and when

A VAT-registered dealer charges **18% VAT** on taxable transactions (from 1 January 2025) and reports monthly or every two months. An **exempt dealer** does not charge VAT and must stay under the annual turnover ceiling: **₪122,833 in 2026**.

Income tax is paid through **advance payments (מקדמות)**. The Tax Authority sets the rate from the last assessment, as a share of turnover or as a fixed amount. A dealer with small annual advances may report every two months.

Sources:
- Israel Tax Authority, VAT rate history, updated 26 December 2024: https://www.gov.il/he/pages/vat-history
- Israel Tax Authority, exempt-dealer threshold for 2026: https://www.gov.il/he/service/request-open-exempt-dealer-via-internet
- Israel Tax Authority, advance-payment reporting and payment: https://www.gov.il/he/service/itc-payment-online-incometax
- Israel Tax Authority, income-tax guide 2026 (advance-payment rules): https://www.gov.il/BlobFolder/generalpage/income-tax-guide-knowyourright/he/Guides_IncomeTax_da-2025.pdf

## A simple reserve formula

```
monthly reserve = monthly gross revenue × (VAT rate + advance-tax rate)
```

Inputs:
- `monthly gross revenue`: invoices issued this month, before expenses.
- `VAT rate`: 0.18 for a registered dealer, 0 for an exempt dealer.
- `advance-tax rate`: the rate in the current advance-payment notice from the Tax Authority, expressed as a decimal.

Assumptions:
- Revenue is the turnover base used by the notice.
- Input VAT is ignored, so the reserve is deliberately conservative for a dealer with VAT credits.
- The rate is updated when a new assessment or notice arrives.
- Fixed costs and National Insurance are not part of this formula; keep them in a separate monthly line.

## Checklist (5 lines)

1. Confirm whether the business is an exempt or registered dealer.
2. Enter the current advance-tax rate from the official notice.
3. Put aside the VAT and advance-tax share from each payment received.
4. Reconcile the reserve against the VAT report and the advance notice.
5. Move the reserve to a separate account before spending the revenue.
