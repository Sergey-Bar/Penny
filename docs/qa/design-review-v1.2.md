# Internal design review - v1.2.0

Date: 2026-12-06
Reviewer: internal (AI-assisted code and UI audit, not a human participant study)
Scope: six-hub navigation, Settings, Connections, onboarding, reports, mobile and accessibility.

This is the review the release owner can challenge. It is not an external design panel and must
not be presented as one. The human-only gates are listed at the end.

| Criterion                     | Score | Evidence                                                                                              |
| ----------------------------- | ----- | ----------------------------------------------------------------------------------------------------- |
| One primary action per screen | 9/10  | Onboarding has one Next; Connections has one action per provider; Settings rows are navigation only.   |
| Hierarchy and calm density    | 9/10  | Six hubs, at most 32 rows; Settings six groups of five; H1/description/body spacing is consistent.    |
| Typography                    | 9/10  | Shared 12/14/15/17/22/34 scale in `src/app/tokens.css`; 12px floor; display headings balance.         |
| Colour and contrast           | 9/10  | Semantic tokens for ok/warn/alert; axe light+dark 0 serious/critical on 28 route runs.                |
| Navigation clarity            | 9/10  | Home view switch, six hubs, generated `/more`, search and command palette all use one route list.     |
| Loading / empty / error       | 9/10  | `QueryState` distinguishes skeleton, alert and empty; reports and data screens adopted it.             |
| Motion                        | 9/10  | Three motion tokens; press 90ms, open 220ms, reduced-motion respected in animated surfaces.           |
| Mobile                        | 9/10  | Bottom dock, stacked home switch, no horizontal scroll in desktop/mobile e2e route runs.               |
| Trust and safety copy         | 9/10  | Onboarding explains backups, lock and remote access before asking for either; no fake progress.        |
| First-run experience          | 9/10  | Phases First value -> Protect -> Depth -> Ready; skip always visible; resume per workspace.           |
| Perceived finish              | 9/10  | 81/81 visual snapshots after intentional baseline update; all P0 e2e green three consecutive runs.    |

**Internal score: 9.0/10.** The remaining point is deliberately withheld: a real five-person study
can still find comprehension problems that an automated audit cannot.

## Fixed during this review

- Removed the fake onboarding import animation; the Ready screen now reports real sources, budget and
  AI state.
- Removed hidden hub links and hardcoded `analytics` assumptions that crashed production pages.
- Settings search and a Connections attention dot make the larger settings surface findable.
- `/reports/cash-flow` no longer dereferences undefined summary data on a fresh install.

## Human-only gates still outside this document

- five first-run participants observed without coaching;
- twenty task attempts by people who did not build the app;
- an external designer's independent 9+/10 sign-off;
- external penetration test.
