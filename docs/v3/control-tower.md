# Penny v3 Control Tower

**Status:** Phase 2 first slice, 2026-12-13. The page and bulk actions are implemented against the
existing transactions API; the wider hub navigation and the spreadsheet saved-view contract are
next.

## Route

`/control/tower` (linked from `/control` and the `more`/search index). It is additive: the existing
`/control` health, commitments, goals and rules tabs are unchanged.

## What it does

- One table of real transactions: date, description, account, category, owner, amount and flags
  (hidden, review, shared).
- Filters: from/to, text search, kind, category, owner, account and "hidden only".
- Apply/reset is explicit; changing a draft never fires a query until Apply.
- Saved views: named filter sets stored in the existing preference API, per profile/workspace, and
  reapplied in one click.
- Selection and bulk actions: hide, show, assign category, approve. Every action is toast-confirmed
  with a five-second Undo where the previous value is restorable; category undo is skipped for rows
  that had no category.
- Empty, loading and error states; 100-row pagination with a real total.
- Accessibility: labelled inputs, a labelled select-all and row checkboxes, keyboard focus via the
  shared Button/Input primitives, numeric money cells, and an axe component test with no serious or
  critical violations.

## Design tokens

`@penny/design` adds semantic light/dark color tokens, an eight-color chart palette, space, radius,
type scale, motion and breakpoints, plus `contrastRatio`/`meetsWcag`. `tests/design-tokens.test.ts`
pins body, muted and brand-button contrast in both themes and chart-color uniqueness.

## Tests

- `tests/components/control-tower.test.tsx`: renders real rows, selects one, hides it and asserts the
  `POST /api/transactions/1/exclude` body; applies a search filter through the API; axe check.
- `npm run build`: the route compiles and is included in the route list.

## Remaining

- Server-side saved-view storage with a stable schema (today it is the preferences JSON).
- Server-side bulk endpoints to avoid N requests and to make undo atomic.
- Column chooser, density, sticky first column and keyboard row navigation.
- Hubs (Today, Money, Plan, Wealth, Obligations, Household) and redirects for every legacy route;
  the current sidebar still uses its pre-v3 groups.
- A visual regression baseline once the tokens are adopted by the existing components.
