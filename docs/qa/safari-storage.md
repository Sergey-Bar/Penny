# Safari and iOS storage limits

Penny keeps the household database on the server in SQLite. Safari storage limits affect only
browser-local UI state (theme, density, sidebar, studio choices, a11y classes, the local debt
cockpit draft) and the PWA cache, not transactions or balances.

## Limits that matter

| Storage                        | Safari/iOS behavior                                                                                                           | Penny impact                                                   |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `localStorage`                 | About 5 MB per origin; private browsing may discard it when the tab closes.                                                   | Small UI preferences only.                                     |
| Quota errors                   | `setItem` throws `QuotaExceededError` when the origin is full.                                                                | Every write is wrapped; the screen stays usable for the visit. |
| Cache Storage / service worker | Evicted under storage pressure; iOS may clear site data after 7 days without interaction for a website that is not installed. | The app reloads from the server; no household data is lost.    |
| Home-screen web app            | Installed web apps are treated as persistent and are not subject to the 7-day website-data cap.                               | Recommended for iPhone/iPad use.                               |
| IndexedDB                      | Larger quota, still evictable under pressure.                                                                                 | Not used for household data.                                   |

## Tests

- `e2e/storage-failure.spec.ts` overrides `Storage.prototype.getItem/setItem/removeItem` to throw
  `QuotaExceededError` and asserts Home still renders its H1 and main content (1/1 passed locally).
- `src/app/layout.tsx`, the studio/a11y providers and every screen that reads local state use a
  `try/catch`; a refused read falls back to the default.
- PWA install/update is covered by the manifest, service worker registration and the signed desktop
  updater; a failed cache fetch falls back to the network.

## Recovery

If Safari has evicted site data, the next load signs the household in to the server again and the
data is intact. If a local draft (for example the debt cockpit) is gone, it was never the source of
truth. For a real backup, use Settings → Data → backup/export; restore is documented in
`docs/qa/runbooks.md`.

## What is not supported

A Safari tab cannot be used as a durable database for a household. Do not rely on browser storage as
the only copy of any financial record.
