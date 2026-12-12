# Domain map and dependency direction

`npm run check:architecture` enforces this map. A value import that points the wrong way fails the
gate. A type-only import may cross a boundary because it disappears at build time and does not load
the target module.

## Domains

| Domain | Owns | May import at runtime |
|---|---|---|
| `src/app` | Routes, pages, layouts, route handlers and server actions | app, components, hooks, i18n, lib, server, types |
| `src/components` | React UI, client state, forms and visual primitives | components, hooks, i18n, lib, types |
| `src/hooks` | Reusable client hooks | hooks, i18n, lib, types |
| `src/i18n` | Message catalogues, routing and locale helpers | i18n, lib, types |
| `src/lib` | Pure domain logic, formatters, calculators and shared contracts | lib, types |
| `src/server` | Database, jobs, scrapers, sync, AI, email, files and other server-only work | server, lib, i18n, types |
| `src/types` | Shared type-only contracts | types |

Anything else under `src` is a `root` file and is reported, not silently classified.

## Why these edges

- A client component must never pull a server module into the browser bundle. The type-only imports
  that exist today are erased by TypeScript and are allowed.
- A pure library module must stay free of React, Next.js and server-only code so it can be tested
  and reused by jobs and the public calculator surface.
- The server owns side effects. It may use pure library logic; the library may not import the
  server.
- A missing edge is a design question, not a reason to add a barrel or a second copy of the logic.
  Put the shared contract in `src/lib` or `src/types` and point both sides at it.

## Gates

```text
npm run check:architecture   # domains, runtime cycles, boundary direction
npm run check:cycles         # runtime cycles only
```

`check:architecture` is a hard gate: a new runtime cycle or a boundary violation fails. The size and
duplication ratchets live in `check:complexity` (`scripts/qa/complexity-budget.json`) and
`check:duplication` (`scripts/qa/duplication-budget.json`); a new offender fails and a known file
may not grow.

The code-health report (`npm run health:report`) tracks decision tokens and the largest files. Those
are budgets, not a reason to add a second copy of the logic.

## Known runtime cycles

None. `projectBalance` lives in `src/lib/project-balance.ts`; `SEED_CATEGORIES` in
`src/server/db/seed-categories.ts`; the captured-charge merge in
`src/server/db/queries/captured-charges.ts`; and `getNextRunAt` in
`src/server/sync/next-run.ts`.

## Review

- Add a new domain only with an owner, a purpose and an entry in this table.
- A PR that adds a boundary exception needs a written reason and a removal plan.
- Re-run `check:architecture` after any move or split; the map is part of the build, not a one-time
  document.
