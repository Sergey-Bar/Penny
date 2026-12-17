# Legacy port register

**Status:** live · **Re-baselined:** 2026-12-17 · **Register:** `docs/v3/legacy-port.json` · **Gate:** `npm run check:legacy-port`

The v2.2 SQLite layer (`@/server/db` and its submodules) is the rollback runtime, not a v3
dependency. This register is the one allowlist of source files that may still import it. It is
checked into the tree so every port starts by shrinking a known list instead of a remembered count.

## Rules

1. Every `src/**/*.{ts,tsx}` file that imports `@/server/db...` must be listed under exactly one
   domain. A new import fails the gate until it is ported or deliberately registered.
2. The register may only shrink. `check:legacy-port` requires the current file count to equal
   `baselineFiles`; run the gate with `--write` only after a port removes legacy files, and review
   the diff. Growth is refused.
3. Nothing under `src/app/api/v3/` or `src/app/v3/` may import the legacy layer.
4. A domain marked `ported` must name its v3 surfaces (route, page and package files). Those files
   must exist and must not import the legacy layer.
5. A ported domain keeps its legacy files until the v2.2 rollback release is retired. At that point
   the files are deleted, the register is regenerated, and the baseline drops.

## Recording a port

1. Ship the domain repository (`withWorkspace`/RLS), the `/api/v3/<domain>` route, the `/v3` surface,
   audit/undo for mutations, and the SQLite-vs-Postgres parity test.
2. Set the domain's `status` to `ported` in `docs/v3/legacy-port.json` and list the route, page and
   package files under `surfaces`.
3. Only when legacy files are actually deleted, run `node scripts/v3/check-legacy-port.mjs --write`
   and commit the smaller baseline with the port. `npm run check:legacy-port` must pass.

## Domain order

The plan ports the domains in this order: Recap (read-first), Planned (first write), Rules,
Categories/Settings, Summary/Reports, Connections, Import, Documents,
Pension/Insurance/Investments, Household, Tax/Rights, AI/MCP. `platform-support` carries the shared
auth, backup, diagnostics, jobs and legacy data-layer modules that are retired with the runtime
rather than ported screen by screen.

| Domain                        | Legacy files | Status  |
| ----------------------------- | -----------: | ------- |
| recap                         |            1 | ported  |
| planned                       |           17 | pending |
| rules                         |            6 | pending |
| categories-settings           |           19 | pending |
| summary-reports               |           47 | pending |
| connections                   |           23 | pending |
| import                        |           27 | pending |
| documents                     |            4 | pending |
| pension-insurance-investments |           21 | pending |
| household                     |           11 | pending |
| tax-rights                    |            5 | pending |
| ai-mcp                        |           16 | pending |
| platform-support              |           47 | pending |
| **Total**                     |      **244** |         |

The earlier 179 and 210 counts were stale pre-baseline numbers. The gate re-counts the tree on every
run, so the register, not the prose, is authoritative.

## Ported domains

### Recap

- Repository: `packages/db/src/repositories/recap.ts` (`getRecap`, workspace transaction/RLS,
  read-only so no audit entry is written).
- API: `/api/v3/recap` (`src/app/api/v3/recap/route.ts`), route policy and OpenAPI entry included.
- Surface: `/v3/recap` (`src/app/v3/recap/page.tsx`) for month and year modes, linked from the v3
  navigation.
- Shared engine: `@penny/core/recap` and `@penny/core/period`; the legacy route re-exports the same
  engine and month arithmetic, so the v2.2 and v3 numbers cannot diverge.
- Parity evidence: `tests/v3/recap.test.ts` replays the SQLite fixture through the ETL and compares
  `getRecap` on PostgreSQL with the pure engine fed by the legacy SQLite query, for both month and
  year mode.
