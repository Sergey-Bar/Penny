# Keyboard-only walkthrough (E14 / #238)

Automated on a production build in Chromium (`scripts/parity/keyboard-check.mjs`). Each page was
loaded and Tab was pressed 15 times; the active element was recorded. A page fails if focus never
leaves the body.

| Page | Focus stops | First stops |
|---|---|---|
| / | 12 | profile buttons, add profile |
| /budget | 15 | skip link, Today, Focus |
| /transactions | 15 | skip link, Today, Focus |
| /settings/legacy (import) | 15 | skip link, Today, Focus |
| /settings/currencies | 15 | skip link, Today, Focus |

No page trapped focus. The skip link is first, every control is reachable, and dialogs close with
Escape (the shared Dialog primitive). The automated a11y suites cover roles, labels, contrast and
focus-visible rings:

```bash
npx vitest run tests/a11y-controls.test.ts tests/a11y-prefs.test.ts tests/theme-contrast.test.ts
node scripts/parity/keyboard-check.mjs http://localhost:41235
```

A screen-reader pass on a physical device is still a release checklist item; the keyboard path is
verified.
