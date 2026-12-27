<div align="center">

<img src="../website/assets/og-en.png" width="70%" alt="Penny">

</div>

# Penny documentation

Back to the [README](../README.en.md) ([בעברית](../README.md)). The docs are in English, with a Hebrew index at [README.he.md](README.he.md). The README, CONTRIBUTING and ROADMAP also come in Hebrew.

## Using Penny

**Hebrew guides:** [🚀 Install](he/install.md) · [📥 Import](he/importing.md) · [🔒 Privacy](he/privacy.md)

| Page                                       | What is in it                                                                        |
| ------------------------------------------ | ------------------------------------------------------------------------------------ |
| [install.md](install.md)                   | Desktop app, Docker, running from source, backups, uninstalling, troubleshooting     |
| [features.md](features.md)                 | Everything Penny does, in detail                                                     |
| [BENEFITS.md](BENEFITS.md)                 | The Benefits tab, the shared partner catalogue and local matching rules              |
| [importing.md](importing.md)               | Bringing in Excel and CSV files from your bank                                       |
| [pension-report.md](pension-report.md)     | The pension report                                                                   |
| [property-data.md](property-data.md)       | Property data                                                                        |
| [mcp.md](mcp.md)                           | Connecting an AI agent: reads by default, approved drafts opt-in                     |
| [remote-access.md](remote-access.md)       | Reaching Penny from outside your home network (Tailscale Serve or Cloudflare Access) |
| [self-host-remote.md](self-host-remote.md) | Always-on Linux host, LUKS, Tailscale Serve, backups and restore drills              |
| [security.md](security.md)                 | What is stored, what leaves the machine, and how it is protected                     |

## Contributing and operating

| Page                                           | What is in it                                                                       |
| ---------------------------------------------- | ----------------------------------------------------------------------------------- |
| [../CONTRIBUTING.en.md](../CONTRIBUTING.en.md) | How to send a PR and what CI checks ([עברית](../CONTRIBUTING.md))                   |
| [testing.md](testing.md)                       | The five test layers and how to run them                                            |
| [architecture.md](architecture.md)             | Module layers, domain map and the decisions behind them                             |
| [schema.md](schema.md)                         | Table map, core ER diagram and data rules                                           |
| [api/README.md](api/README.md)                 | API contract, error envelope, authz policy and versioning                           |
| [components.md](components.md)                 | Shared component catalogue and UI rules                                             |
| [qa/code-health.md](qa/code-health.md)         | Code health scorecard: size, coverage, duplication, cycles                          |
| [qa/runbooks.md](qa/runbooks.md)               | First checks and runbooks for incidents, migrations, backups, jobs and the frontend |
| [backend-operations.md](backend-operations.md) | Runbook: background jobs, integrity, backups, rollout                               |
| [pip-operations.md](pip-operations.md)         | Runbook for Pip, the household agent                                                |
| [../SECURITY.md](../SECURITY.md)               | Reporting a vulnerability, and the project's security policy                        |
| [../CHANGELOG.md](../CHANGELOG.md)             | What changed in each release                                                        |
| [../ROADMAP.md](../ROADMAP.md)                 | The community roadmap, in English                                                   |
| [../ROADMAP.he.md](../ROADMAP.he.md)           | The Hebrew translation of the roadmap                                               |
| [roadmap/](roadmap/)                           | Issue and Project system, contributor playbook, starter tasks                       |

## v3.0 program

| Page                                             | What is in it                                                                       |
| ------------------------------------------------ | ----------------------------------------------------------------------------------- |
| [v3/status.md](v3/status.md)                     | Implementation status, green gates, open gates and external blockers                |
| [v3/fresh-install.md](v3/fresh-install.md)       | Fresh PostgreSQL install, PWA client and the no-upgrade decision                    |
| [v3/phase-0.md](v3/phase-0.md)                   | Phase 0 gate: decisions, inventory, threat model, upgrade spec and ownership        |
| [v3/phase-1.md](v3/phase-1.md)                   | Phase 1 foundation status and remaining work before the gate                        |
| [v3/inventory.md](v3/inventory.md)               | Frozen v2.2 surface: 130 migrations, every table, API route and page                |
| [v3/threat-model.md](v3/threat-model.md)         | Assets, trust boundaries, STRIDE, migration and sync threats                        |
| [v3/upgrade-wizard.md](v3/upgrade-wizard.md)     | Upgrade state machine, screens, copy, accessibility and acceptance                  |
| [v3/reference-review.md](v3/reference-review.md) | Clean-room register of adopted, careful and rejected patterns                       |
| [v3/team-plan.md](v3/team-plan.md)               | Roles, phase owners, RACI and decision rights                                       |
| [v3/packages.md](v3/packages.md)                 | Shared core money/date/FX/safe-to-spend and API/sync contracts                      |
| [v3/control-tower.md](v3/control-tower.md)       | Control Tower grid, saved views, bulk actions and design tokens                     |
| [v3/postgres.md](v3/postgres.md)                 | PostgreSQL baseline, RLS, ETL, verification and commands                            |
| [v3/core-server.md](v3/core-server.md)           | Core Server compose, secrets, backups and boundaries                                |
| [v3/upgrade-service.md](v3/upgrade-service.md)   | Upgrade state machine, progress UI, token and rollback                              |
| [v3/sync.md](v3/sync.md)                         | Device tokens, server-authoritative sync and conflict policy                        |
| [v3/final-release.md](v3/final-release.md)       | v3.0.0-v3.0.5 scope, gates, upgrade, rollback, patch policy and open external items |

## Design and research

For maintainers and the curious. These are working notes and may lag the code.

| Page                                                 | What is in it                                                  |
| ---------------------------------------------------- | -------------------------------------------------------------- |
| [adr/](adr)                                          | Architecture decision records                                  |
| [strategy/](strategy)                                | Product direction, market research and gap register            |
| [data-sources-research.md](data-sources-research.md) | Options for fresher data without scraping                      |
| [std.md](std.md)                                     | System test documentation (generated)                          |
| [usability-test.en.md](usability-test.en.md)         | Usability test script (English, [עברית](usability-test.he.md)) |
