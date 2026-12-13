# ADR 0007: Monorepo-lite with npm workspaces

- Status: Accepted
- Date: 2026-12-13
- Owners: Penny maintainers
- Plan: Penny v3.0 master plan section 2.2

## Context

The v2.2 repository is one Next.js app at the root, with 1,483 TypeScript/TSX files and a large
`src/lib` and `src/server` surface. The v3.0 plan needs shared contracts, money/date primitives, a
Postgres data package and design tokens used by web, desktop and mobile. Copying those modules into
each client would create drift; moving the entire Next app into `apps/web` would be a rewrite with no
user value in this release.

## Decision

Use npm workspaces for a small set of new packages while the Next app stays at the root:

```text
penny/
  packages/
    contracts/   Zod schemas, API types, error codes, OpenAPI fragments
    core/        money, dates, FX, calculators, domain rules, Pip tool schemas
    db/          Postgres schema, migrations, repositories, ETL (server-only)
    design/      tokens, chart palette, component contracts
  mobile/        Expo iOS/Android client
  src/           Next.js web and Core API (unchanged location)
  desktop/       Electron shell and embedded Postgres lifecycle
```

Rules:

- `contracts` and `core` are pure TypeScript. They may not import `src/server`, `src/app`,
  `react`, `next` or a database driver.
- `db` is server-only. It may import `contracts` and `core`; it may not import UI code.
- `design` exports tokens and contracts, not application state or server code.
- `mobile` imports `contracts`, `core` and `design`; it never imports `src/server`.
- The Next app may import all four packages. Packages may not import the Next app.
- `check:architecture` is extended to these edges; a violation fails the gate.
- npm workspaces only. No Nx, Turborepo or pnpm migration in v3.0.

## Consequences

- Shared money and date rules become one implementation with one test suite instead of copies.
- The install is still one lockfile and one `npm install`; CI can cache the workspace.
- The package boundaries are enforced rather than documented hopes. A developer who needs a server
  query from a client package gets a failing gate.
- The root app remains where contributors and the release pipeline expect it. No route moves, no
  mass import rewrite, no dual build system.
- Mobile has its own Expo toolchain and lockfile behavior; the workspace keeps dependency versions
  aligned for the shared packages.

## Rejected alternatives

- **Move the Next app to `apps/web`.** Rejected: a large path rewrite and release-pipeline churn
  with no user-facing benefit in this wave.
- **Separate repositories.** Rejected: version skew across contracts, core and clients; the product
  is one release unit.
- **Nx or Turborepo.** Rejected for v3.0: extra configuration and a second task graph for four
  packages and one app.
- **Copy shared code into mobile.** Rejected: two money contracts and two date rule sets are a
  correctness bug waiting to happen.

## Verification

- `npm install` at the root installs and links every workspace.
- `npm run check:architecture` fails on a package that imports a forbidden layer.
- `npm run typecheck`, `npm run lint` and the package tests run from the root.
