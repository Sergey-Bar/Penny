# Accessibility manual charter

Run this charter before a release, on the release candidate, with a keyboard and at least one
screen reader. The automated layers are in `tests/components/`, `e2e/a11y.spec.ts` and
`tests/theme-contrast.test.ts`; this file covers what a browser cannot prove alone.

## Keyboard only

1. Start at `/` and press Tab. Every focus stop is visible and reaches the main navigation, the
   primary action and the first data card without a mouse.
2. Open the add-transaction dialog from the keyboard. Tab stays inside it, Escape closes it and
   focus returns to the trigger.
3. Complete onboarding, import a text statement, set a budget and open Ask Pip using only Tab,
   Enter/Space and Escape.
4. Trigger an export and a print preview. The confirmation and the resulting state are reachable
   without a pointer.

Automated cover: `e2e/a11y.spec.ts` (first Tab, dialogs, goal editor), `e2e/onboarding.spec.ts`,
`e2e/import-text.spec.ts`, `tests/components/*`.

## Screen reader

1. On `/`, the H1 is announced once and the money figures read as amounts, not as unlabeled text.
2. Loading uses a busy status, empty uses a named status and failure uses an alert with a retry
   action.
3. A sync failure, a stale card and a validation error are announced without moving focus.
4. The transaction table announces its row and column headers; each row action has a name.

Automated cover: `tests/components/`, `e2e/a11y.spec.ts`, `tests/theme-contrast.test.ts`.

## Zoom and reflow

1. At 200% zoom and a 640px viewport, every core route has no sideways page scroll and no clipped
   amount or button.
2. At 375x812, the first money answer is above the fold.
3. Hebrew (RTL) and English (LTR) keep the same reading order, the same focus order and no mirrored
   icon with the wrong meaning.

Automated cover: `e2e/a11y.spec.ts` (200% and RTL/LTR), `e2e/mobile-overflow.spec.ts`.

## Sign-off

Record the build, OS, browser, screen reader and the date in the release file. A failed item is a
release blocker unless the owner records an accepted risk with an expiry in
`docs/qa/security-findings.md` or `docs/qa/accepted-risks.md`.
