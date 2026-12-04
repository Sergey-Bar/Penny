# Product structure: one Home, fewer duplicate surfaces

**Status:** decided 2026-12-04 (finding #297): option C for this release. Keep the current
information architecture, ship the safe route consolidations below, and revisit the one-Home merge
after usage telemetry. No page is removed by this document.

## The problem

The audit counted 96 routes, 61 of them product pages. Several of those routes answer the same
question:

- `/` and `/focus` are two homes. `/` redirects to `/focus` unless the `home_view` cookie says
  `detailed`; in practice Focus is the default home and the detailed board is a second front door
  (`src/app/page.tsx`, `src/app/focus/page.tsx`).
- `/today`, `/control`, `/overview`, `/recap` and `/pivot` overlap with the daily/period views
  above them.
- The lifestyle pages (`/car`, `/insurance`, `/life`, `/wellbeing`, `/journey`, `/planned`,
  `/trackers`, ...) are many thin pages, some reachable only from `/more`.

## Proposal

1. **One Home.** Keep `/` as the only home. Fold `/focus` into it as the `focus` view behind the
   existing switch (`?view=focus` / remembered cookie). Deep links still land on Home.
2. **Today and Control become tabs of one daily surface.** Keep `/today` as the route, add a
   `tab=control` view for the autopilot control room, and keep `/control` as a compatibility
   redirect. `/overview` stays the period/analytics surface.
3. **Trim lifestyle pages only after usage data.** Group `/car`, `/insurance`, `/life`,
   `/wellbeing` under one "Life" hub instead of deleting them. Redirect the old URLs to the hub;
   keep each page reachable from the hub until the usage numbers justify removal.
4. **No destructive migrations in this wave.** Navigation ownership belongs to the frontend
   workstream; the routes above are prepared so changing links later is a one-line edit.

## Minimal safe redirects (backward-compatible only)

| Old URL    | New URL              | Safe? | Notes |
| ---------- | -------------------- | ----- | ----- |
| `/focus`   | `/?view=focus`       | Yes   | Same component, same content |
| `/control` | `/today?tab=control` | Yes   | `/control` view becomes a tab |
| `/insights`| `/overview?tab=ahead`| Already shipped | No change |
| `/markets` | `/investments#markets`| Already shipped | No change |
| `/rules`   | `/settings/rules`    | Already shipped | No change |

Deliberately **not** in this wave: deleting `/car`, `/insurance`, `/life`, `/wellbeing`,
`/journey`, `/planned`, `/trackers`, `/recap`, `/pivot`, `/overview` or `/today`. A page is only
removed after a product decision backed by usage data.

## What this workstream changed

- `/subscriptions` now redirects to `/recurring` (finding #298) — the two pages were identical.
- `/budget/goals` is linked from the budget page instead of being orphaned.
- The 14 manual calculator route folders are thin shims over `/calculators/[slug]`; each keeps its
  own view through the dispatcher in `src/app/calculators/[slug]/page.tsx`.
- Home cards were split out of `dashboard-board.tsx` into files with their own `useQuery`
  (finding #299).

## Decision

**C — leave the information architecture unchanged for this release; revisit after usage
telemetry.** Reasons: the two-home switch is already backed by a cookie and splitting it needs a
product/design pass, `/focus` and `/control` are linked from installed clients, and the audit's
higher-priority money and data fixes must not be mixed with a navigation rewrite. The safe
consolidations listed above (subscriptions redirect, goals link, calculator dispatcher) are
shipped; the `/focus` and `/control` redirects are explicitly deferred.
