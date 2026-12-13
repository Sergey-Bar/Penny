# Penny v3.0 team and ownership plan

**Status:** Phase 0 plan, 2026-12-13. **Owner:** maintainers.

Penny is maintained by a small core plus contributors and AI agents. v3.0 is a multi-phase program,
so ownership is by domain and by gate, not by a full-time headcount that does not exist. A person or
agent may hold more than one role; a role without an owner blocks its phase.

## 1. Roles

| Role         | Accountable for                                                           | Required skills                          |
| ------------ | ------------------------------------------------------------------------- | ---------------------------------------- |
| Database     | Postgres baseline, ETL, verification, RLS, backup/PITR                    | SQL, `pg`, data reconciliation           |
| Core         | `packages/core` money/date/FX/domain rules, calculators, Pip tool schemas | TypeScript, financial correctness        |
| API/Backend  | `SqlClient`, repositories, jobs, sync, device auth, upgrade service       | TypeScript, Postgres, queues             |
| Web/Frontend | 6 hubs, Control Tower, Cockpit, Money Flow, a11y/perf                     | Next.js, React, design systems           |
| Desktop      | Electron shell, embedded Postgres lifecycle, installer signing            | Electron, OS keychains, packaging        |
| Native       | Expo iOS/Android, pairing, offline cache, notifications, store            | React Native, EAS, mobile security       |
| Design       | Tokens, typography (Hebrew/Latin), chart palette, component contracts     | Product design, accessibility            |
| Pip          | Context graph, tools, verifier, memory, MCP, evaluation                   | LLM systems, deterministic finance rules |
| Security     | Threat model, crypto, RLS review, pen-test evidence, supply chain         | AppSec, crypto, privacy                  |
| QA           | Migration matrix, e2e, chaos, load/soak, restore, install/upgrade         | Test engineering, Playwright             |

## 2. Phase ownership

| Phase           | Driver                  | Required reviewers      | Gate owner |
| --------------- | ----------------------- | ----------------------- | ---------- |
| 0 decisions     | Database + architecture | Security, design, QA    | Maintainer |
| 1 Postgres/Core | Database + API/Backend  | Security, Core, QA      | Maintainer |
| 2 Frontend      | Web/Frontend + Design   | QA, accessibility, Core | Maintainer |
| 3 Native        | Native + Desktop        | Security, QA, design    | Maintainer |
| 4 Domain depth  | Core + Backend + Design | QA, tax/domain reviewer | Maintainer |
| 5 Pip OS        | Pip + Security          | Core, QA, privacy       | Maintainer |
| 6 Launch        | QA + Security + release | All                     | Maintainer |

## 3. RACI by workstream

| Workstream           | R                       | A          | C                    | I           |
| -------------------- | ----------------------- | ---------- | -------------------- | ----------- |
| Postgres schema/ETL  | Database                | Maintainer | Security, QA         | Web, Native |
| Money/date contract  | Core                    | Maintainer | QA, tax reviewer     | All         |
| Upgrade wizard       | Backend + Desktop + Web | Maintainer | Design, QA, Security | Support     |
| 6 hubs/Control Tower | Web + Design            | Maintainer | QA, accessibility    | Native      |
| Sync/device auth     | Backend + Security      | Maintainer | Native, QA           | Support     |
| Mobile app           | Native                  | Maintainer | Design, Security, QA | Web         |
| Pip OS               | Pip                     | Maintainer | Security, Core, QA   | Design      |
| Release evidence     | QA + Security           | Maintainer | All                  | Community   |

## 4. Working agreements

- One phase gate at a time. A gate is green only with a command, a result and a committed artifact.
- The database and money contracts merge before the clients consume them. A client may not invent a
  money rule or a date rule.
- A schema change ships with an ETL note, a rollback note, a test and a migration report.
- A UI change ships with loading, empty, error, offline, stale and partial states.
- A release is not tagged until `check:release`, the migration matrix and the restore drill pass.
- An external gate (store review, pen test, legal review, hardware matrix) is recorded as a blocker
  with an owner and an expiry; it is never marked green by a local substitute.

## 5. Decision rights

| Decision                       | Decider        | Consulted                   |
| ------------------------------ | -------------- | --------------------------- |
| Add a dependency or service    | Maintainer     | Security, owning role       |
| Change the money/date contract | Core owner     | Database, QA, tax reviewer  |
| Change RLS or crypto           | Security owner | Database, maintainer        |
| Cut a feature from the gate    | Maintainer     | Driver, QA                  |
| Release/rollback               | Maintainer     | QA, Security, release owner |
| Public claim or marketing      | Maintainer     | Product/security            |

## 6. Escalation and continuity

- A blocked phase names the blocker, the evidence and the smallest next step. A silent "in progress"
  is not a status.
- Every runbook has a second reader. Keys, store accounts and release credentials have an owner and a
  recovery path documented outside the repository.
- AI agents work from the same gates and must leave a test and a readable diff; a generated file is
  regenerated by its script, never hand-edited.
