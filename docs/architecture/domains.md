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

Both commands read `docs/qa/architecture-baseline.json`. The baseline is a ratchet:

- A new runtime cycle or a new boundary violation fails the gate.
- A fixed cycle is reported. Run `npm run check:architecture -- --update-baseline` to record the
  improvement and make the ratchet tighter.
- Never add an entry to the baseline to make a new coupling pass. Move the shared code instead.

The code-health report (`npm run health:report`) still lists type-only and self edges. Those are
tracked separately and do not block a build; a runtime cycle does.

## Known runtime cycles

None. The last two were removed by extracting `SEED_CATEGORIES` into
`src/server/db/seed-categories.ts` and by moving the captured-charge merge into
`src/server/db/queries/captured-charges.ts`. The earlier pair used `projectBalance` from
`src/lib/projection.ts` and `getNextRunAt` from `src/server/sync/next-run.ts`.

## Review

- Add a new domain only with an owner, a purpose and an entry in this table.
- A PR that adds a boundary exception or a baseline entry needs a written reason and a removal plan.
- Re-run `check:architecture` after any move or split; the map is part of the build, not a one-time
  document.
