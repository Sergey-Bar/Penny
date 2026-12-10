# Transactions on mobile (I22 / #405)

Measured with Playwright at 375×812 on a production build (demo data). Before the fix the first
transaction row started at about 660 px (81% of the viewport); after the fix it starts at **241 px
(30%)**.

What changed on a phone (`<sm`):

- The duplicate page title/header is hidden; the app header and the month line are enough.
- The three large totals collapse to one compact net line beside the month.
- The row-count chip and the sticky week header are hidden; each row still shows its date.
- The view tabs and the table's kind switch remain the only two controls, and the table filters
  already fold behind one button.
- The page padding and vertical gaps are reduced.

The desktop layout is unchanged. The source contract is locked by
`tests/transactions-mobile.test.ts`: the header/summary/count/week header carry `max-sm:hidden`,
and the compact net line is present.

Re-measure:

```bash
node scripts/parity/mobile-transactions.mjs http://localhost:41235
```
