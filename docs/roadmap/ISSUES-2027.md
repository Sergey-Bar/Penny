# Penny 2027 issue register

Generated from `docs/roadmap/PLAN-2027.md` by `node scripts/roadmap/issues.mjs --build --render`.
The JSON register `docs/roadmap/issues-2027.json` is the local source of truth; GitHub is the public mirror.

## Summary

- Gap issues: 269
- Active: 249 · Duplicate register rows: 20
- P0: 62 · P1: 163 · P2: 44 · P3: 0
- Out of scope records: 2 (A11Y-07 Arabic, PLAT-07 native app)

## Phase epics

| Phase | Milestone | Epic | Issues |
|---|---|---|---|
| 0 | v2.0 | [#426](https://github.com/Sergey-Bar/Penny/issues/426) | 32 |
| 1 | v2.1 | [#427](https://github.com/Sergey-Bar/Penny/issues/427) | 69 |
| 2 | v2.2 | [#428](https://github.com/Sergey-Bar/Penny/issues/428) | 32 |
| 3 | v2.3 | [#429](https://github.com/Sergey-Bar/Penny/issues/429) | 55 |
| 4 | v2.4 | [#430](https://github.com/Sergey-Bar/Penny/issues/430) | 47 |
| 5 | v3.0 | [#431](https://github.com/Sergey-Bar/Penny/issues/431) | 25 |
| 6 | v3.1 | [#432](https://github.com/Sergey-Bar/Penny/issues/432) | 9 |

## Issues

### Phase 0 - Trusted baseline (v2.0)

| ID | Priority | Size | Issue | Area |
|---|---|---|---|---|
| AI-03 | P0 | S | [#433](https://github.com/Sergey-Bar/Penny/issues/433) Verify: Read-only default and write drafts | area:ai |
| CF-28 | P0 | S | [#434](https://github.com/Sergey-Bar/Penny/issues/434) Operability (duplicate of OPS-12) | area:coverage |
| CF-29 | P0 | S | [#435](https://github.com/Sergey-Bar/Penny/issues/435) Release and code review (duplicate of REL-01) | area:coverage |
| DB-01 | P0 | S | [#436](https://github.com/Sergey-Bar/Penny/issues/436) Verify: SQLCipher at rest | area:database |
| DOC-06 | P0 | S | [#437](https://github.com/Sergey-Bar/Penny/issues/437) Single source of truth | documentation |
| HH-03 | P0 | S | [#438](https://github.com/Sergey-Bar/Penny/issues/438) Verify: Workspace split, revoke and "my share" export | area:household |
| HK-07 | P0 | S | [#439](https://github.com/Sergey-Bar/Penny/issues/439) Release hygiene | area:housekeeping |
| HK-10 | P0 | S | [#440](https://github.com/Sergey-Bar/Penny/issues/440) Generated junk and secrets | area:housekeeping |
| IN-11 | P0 | S | [#441](https://github.com/Sergey-Bar/Penny/issues/441) Verify: Provider health, retry, dead-letter and staleness | area:import |
| MC-10 | P0 | S | [#442](https://github.com/Sergey-Bar/Penny/issues/442) Verify: Money and date formatting drift | area:money |
| OPS-06 | P0 | S | [#443](https://github.com/Sergey-Bar/Penny/issues/443) Install and upgrade matrix | area:operations |
| OPS-07 | P0 | S | [#444](https://github.com/Sergey-Bar/Penny/issues/444) Release signing and approval | area:operations |
| OPS-10 | P0 | S | [#445](https://github.com/Sergey-Bar/Penny/issues/445) Issue ledger and zero-open release | area:operations |
| OPS-11 | P0 | S | [#446](https://github.com/Sergey-Bar/Penny/issues/446) Verify: One-command QA | area:operations |
| OPS-12 | P0 | S | [#447](https://github.com/Sergey-Bar/Penny/issues/447) Install/config/update/recovery is not zero-touch | area:operations |
| P-33 | P0 | S | [#448](https://github.com/Sergey-Bar/Penny/issues/448) Verify: Self-host Docker Compose (duplicate of PLAT-06) | area:parity |
| P-35 | P0 | S | [#449](https://github.com/Sergey-Bar/Penny/issues/449) Verify: AI assistant read and write scopes (duplicate of AI-03) | area:parity |
| PLAT-06 | P0 | S | [#450](https://github.com/Sergey-Bar/Penny/issues/450) Install matrix | area:platform |
| REL-01 | P0 | S | [#451](https://github.com/Sergey-Bar/Penny/issues/451) Release and code review is not a formal playbook | area:release |
| SEC-09 | P0 | S | [#452](https://github.com/Sergey-Bar/Penny/issues/452) Supply chain | area:security |
| UX-01 | P0 | S | [#453](https://github.com/Sergey-Bar/Penny/issues/453) Verify: One Home and one nav graph | area:ux |
| AI-04 | P1 | S | [#495](https://github.com/Sergey-Bar/Penny/issues/495) Verify: Provider breadth and timeouts | area:ai |
| CF-30 | P1 | S | [#496](https://github.com/Sergey-Bar/Penny/issues/496) UI and UX parity (duplicate of P-36) | area:coverage |
| COMP-01 | P1 | S | [#497](https://github.com/Sergey-Bar/Penny/issues/497) Competitive parity is not a maintained register | area:competitive |
| DB-05 | P1 | S | [#498](https://github.com/Sergey-Bar/Penny/issues/498) Verify: Migration tests use the real migrator | area:database |
| DOC-04 | P1 | S | [#499](https://github.com/Sergey-Bar/Penny/issues/499) Contributor path and good-first issues | documentation |
| DOC-05 | P1 | S | [#500](https://github.com/Sergey-Bar/Penny/issues/500) Code owners and review SLA | documentation |
| HH-02 | P1 | S | [#501](https://github.com/Sergey-Bar/Penny/issues/501) Verify: Ownership shares and origin | area:household |
| HH-05 | P1 | S | [#502](https://github.com/Sergey-Bar/Penny/issues/502) Verify: Guardian and managed person | area:household |
| HH-07 | P1 | S | [#503](https://github.com/Sergey-Bar/Penny/issues/503) Verify: Estate, LTC and document vault | area:household |
| P-36 | P1 | S | [#504](https://github.com/Sergey-Bar/Penny/issues/504) UI parity audit | area:parity |
| PLAT-04 | P1 | S | [#505](https://github.com/Sergey-Bar/Penny/issues/505) Desktop update and rollback | area:platform |

### Phase 1 - No wrong numbers (v2.1)

| ID | Priority | Size | Issue | Area |
|---|---|---|---|---|
| AI-02 | P0 | S | [#454](https://github.com/Sergey-Bar/Penny/issues/454) Evidence and numeric grounding | area:ai |
| BE-04 | P0 | S | [#455](https://github.com/Sergey-Bar/Penny/issues/455) Authz and rate limits on every route | area:backend |
| CF-21 | P0 | S | [#456](https://github.com/Sergey-Bar/Penny/issues/456) Multi-currency and FX (duplicate of MC-01) | area:coverage |
| CF-27 | P0 | S | [#457](https://github.com/Sergey-Bar/Penny/issues/457) Data integrity (duplicate of DI-01) | area:coverage |
| DB-02 | P0 | S | [#458](https://github.com/Sergey-Bar/Penny/issues/458) OS keychain on all platforms | area:database |
| DB-09 | P0 | S | [#459](https://github.com/Sergey-Bar/Penny/issues/459) Export and wipe for every table | area:database |
| DI-01 | P0 | L | [#460](https://github.com/Sergey-Bar/Penny/issues/460) Build the data-integrity scenario matrix | area:data-integrity |
| DOM-11 | P0 | S | [#461](https://github.com/Sergey-Bar/Penny/issues/461) Data completeness score | area:domain |
| HK-05 | P0 | S | [#462](https://github.com/Sergey-Bar/Penny/issues/462) Docs drift and duplicate roadmaps | area:housekeeping |
| MC-01 | P0 | M | [#463](https://github.com/Sergey-Bar/Penny/issues/463) FX normalization not uniform across all ingestion and balance paths | area:money |
| MC-02 | P0 | S | [#464](https://github.com/Sergey-Bar/Penny/issues/464) Screen totals can bypass normalized views | area:money |
| MC-03 | P0 | S | [#465](https://github.com/Sergey-Bar/Penny/issues/465) Refunds can become income in documents, inbox or legacy card files | area:money |
| MC-04 | P0 | S | [#466](https://github.com/Sergey-Bar/Penny/issues/466) Transfer and loan pairing can pair unrelated equal amounts | area:money |
| MC-05 | P0 | M | [#467](https://github.com/Sergey-Bar/Penny/issues/467) Legacy import engine remains a second truth | area:money |
| MC-09 | P0 | S | [#468](https://github.com/Sergey-Bar/Penny/issues/468) Balance `as_of` guard not on every path | area:money |
| MKT-03 | P0 | S | [#469](https://github.com/Sergey-Bar/Penny/issues/469) Penetration test | area:market |
| P-23 | P0 | S | [#470](https://github.com/Sergey-Bar/Penny/issues/470) Reconciliation merge and remove | area:parity |
| P-24 | P0 | S | [#471](https://github.com/Sergey-Bar/Penny/issues/471) Synced row metadata lock | area:parity |
| P-31 | P0 | S | [#472](https://github.com/Sergey-Bar/Penny/issues/472) Verify: Transfer and refund linking | area:parity |
| P-32 | P0 | S | [#473](https://github.com/Sergey-Bar/Penny/issues/473) Verify: Multi-currency at transaction-date rate | area:parity |
| SEC-01 | P0 | S | [#474](https://github.com/Sergey-Bar/Penny/issues/474) Authz matrix missing on some routes | area:security |
| SEC-04 | P0 | S | [#475](https://github.com/Sergey-Bar/Penny/issues/475) External penetration test | area:security |
| SEC-06 | P0 | S | [#476](https://github.com/Sergey-Bar/Penny/issues/476) Remote access boundaries | area:security |
| UX-03 | P0 | S | [#477](https://github.com/Sergey-Bar/Penny/issues/477) One insight inbox and evidence card | area:ux |
| AI-01 | P1 | S | [#506](https://github.com/Sergey-Bar/Penny/issues/506) Golden suite at 30 tasks, 100% selection | area:ai |
| AI-07 | P1 | S | [#507](https://github.com/Sergey-Bar/Penny/issues/507) Prompt injection and red team | area:ai |
| API-01 | P1 | S | [#508](https://github.com/Sergey-Bar/Penny/issues/508) One validation and error envelope | area:api |
| API-02 | P1 | S | [#509](https://github.com/Sergey-Bar/Penny/issues/509) OpenAPI completeness and drift | area:api |
| API-03 | P1 | S | [#510](https://github.com/Sergey-Bar/Penny/issues/510) Contract test per route | area:api |
| API-05 | P1 | S | [#511](https://github.com/Sergey-Bar/Penny/issues/511) Rate, body and timeout budgets | area:api |
| API-08 | P1 | S | [#512](https://github.com/Sergey-Bar/Penny/issues/512) Idempotency on retryable mutations | area:api |
| ARCH-01 | P1 | S | [#513](https://github.com/Sergey-Bar/Penny/issues/513) Module boundaries and dependency direction | area:architecture |
| ARCH-03 | P1 | S | [#514](https://github.com/Sergey-Bar/Penny/issues/514) Contract at the edge | area:architecture |
| ARCH-04 | P1 | S | [#515](https://github.com/Sergey-Bar/Penny/issues/515) Failure isolation | area:architecture |
| ARCH-05 | P1 | S | [#516](https://github.com/Sergey-Bar/Penny/issues/516) Code health scorecard | area:architecture |
| BE-01 | P1 | S | [#517](https://github.com/Sergey-Bar/Penny/issues/517) Backend validation and idempotency | area:backend |
| BE-03 | P1 | S | [#518](https://github.com/Sergey-Bar/Penny/issues/518) Migration rollback and rehearsal | area:backend |
| DB-03 | P1 | S | [#519](https://github.com/Sergey-Bar/Penny/issues/519) Key rotation and backup re-wrap | area:database |
| DB-04 | P1 | S | [#520](https://github.com/Sergey-Bar/Penny/issues/520) Migration rollback or forward-fix | area:database |
| DB-07 | P1 | S | [#521](https://github.com/Sergey-Bar/Penny/issues/521) Timezone and date boundaries | area:database |
| DB-08 | P1 | S | [#522](https://github.com/Sergey-Bar/Penny/issues/522) Soft delete, retention and purge | area:database |
| DOC-01 | P1 | S | [#523](https://github.com/Sergey-Bar/Penny/issues/523) ADRs and architecture map | documentation |
| DOC-03 | P1 | S | [#524](https://github.com/Sergey-Bar/Penny/issues/524) Runbooks and debugging guide | documentation |
| HK-01 | P1 | S | [#525](https://github.com/Sergey-Bar/Penny/issues/525) No formal file and folder convention | area:housekeeping |
| HK-02 | P1 | S | [#526](https://github.com/Sergey-Bar/Penny/issues/526) Duplicate pages, components and dead code | area:housekeeping |
| HK-03 | P1 | S | [#527](https://github.com/Sergey-Bar/Penny/issues/527) Unused dependencies and assets | area:housekeeping |
| HK-04 | P1 | S | [#528](https://github.com/Sergey-Bar/Penny/issues/528) Dependency upgrade cadence | area:housekeeping |
| HK-06 | P1 | S | [#529](https://github.com/Sergey-Bar/Penny/issues/529) Test hygiene | area:housekeeping |
| MC-06 | P1 | S | [#530](https://github.com/Sergey-Bar/Penny/issues/530) Possible duplicates can be silently dropped | area:money |
| MC-07 | P1 | S | [#531](https://github.com/Sergey-Bar/Penny/issues/531) Rules can match everything and retroactive undo lacks a user path | area:money |
| MC-11 | P1 | S | [#532](https://github.com/Sergey-Bar/Penny/issues/532) Reconciliation not on every new view or table | area:money |
| MC-12 | P1 | S | [#533](https://github.com/Sergey-Bar/Penny/issues/533) Audit log missing for some sensitive actions | area:money |
| OPS-01 | P1 | S | [#534](https://github.com/Sergey-Bar/Penny/issues/534) Coverage and mutation at target | area:operations |
| OPS-02 | P1 | S | [#535](https://github.com/Sergey-Bar/Penny/issues/535) Nightly E2E and flake history | area:operations |
| OPS-05 | P1 | S | [#536](https://github.com/Sergey-Bar/Penny/issues/536) Chaos, soak and restore | area:operations |
| OPS-08 | P1 | S | [#537](https://github.com/Sergey-Bar/Penny/issues/537) Observability and diagnostics | area:operations |
| OPS-09 | P1 | S | [#538](https://github.com/Sergey-Bar/Penny/issues/538) Incident runbook | area:operations |
| P-19 | P1 | S | [#539](https://github.com/Sergey-Bar/Penny/issues/539) Export CSV, Excel, JSON and full backup | area:parity |
| P-34 | P1 | S | [#540](https://github.com/Sergey-Bar/Penny/issues/540) Session control and revoke (duplicate of SEC-02) | area:parity |
| SEC-02 | P1 | S | [#541](https://github.com/Sergey-Bar/Penny/issues/541) Session revocation and suspicious login | area:security |
| SEC-03 | P1 | S | [#542](https://github.com/Sergey-Bar/Penny/issues/542) Scraper process isolation | area:security |
| SEC-05 | P1 | S | [#543](https://github.com/Sergey-Bar/Penny/issues/543) ZAP and ASVS L2 evidence | area:security |
| SEC-07 | P1 | S | [#544](https://github.com/Sergey-Bar/Penny/issues/544) Incident response and disclosure | area:security |
| SEC-08 | P1 | S | [#545](https://github.com/Sergey-Bar/Penny/issues/545) Privacy lifecycle and DSR | area:security |
| SEC-10 | P1 | S | [#546](https://github.com/Sergey-Bar/Penny/issues/546) Exceptions with owner and expiry | area:security |
| API-06 | P2 | S | [#657](https://github.com/Sergey-Bar/Penny/issues/657) Graceful shutdown and task drain | area:api |
| HK-08 | P2 | S | [#658](https://github.com/Sergey-Bar/Penny/issues/658) Repo and branch hygiene | area:housekeeping |
| HK-09 | P2 | S | [#659](https://github.com/Sergey-Bar/Penny/issues/659) CI hygiene | area:housekeeping |
| PLAT-05 | P2 | S | [#660](https://github.com/Sergey-Bar/Penny/issues/660) Crash and diagnostics opt-in | area:platform |

### Phase 2 - Every source, every shekel (v2.2)

| ID | Priority | Size | Issue | Area |
|---|---|---|---|---|
| CF-01 | P0 | M | [#478](https://github.com/Sergey-Bar/Penny/issues/478) Bank and card coverage | area:coverage |
| CF-02 | P0 | M | [#479](https://github.com/Sergey-Bar/Penny/issues/479) Wallets and P2P | area:coverage |
| IN-01 | P0 | S | [#480](https://github.com/Sergey-Bar/Penny/issues/480) No single source registry with mode, health, fixture and fallback | area:import |
| P-22 | P0 | S | [#481](https://github.com/Sergey-Bar/Penny/issues/481) Manual-to-bank linking | area:parity |
| P-27 | P0 | S | [#482](https://github.com/Sergey-Bar/Penny/issues/482) Sync revocation leaves data | area:parity |
| API-09 | P1 | S | [#547](https://github.com/Sergey-Bar/Penny/issues/547) Background jobs owner, retry and visible state | area:api |
| BE-02 | P1 | S | [#548](https://github.com/Sergey-Bar/Penny/issues/548) Jobs, retries, dead-letter and observability | area:backend |
| CF-03 | P1 | S | [#549](https://github.com/Sergey-Bar/Penny/issues/549) Foreign payments | area:coverage |
| CF-04 | P1 | M | [#550](https://github.com/Sergey-Bar/Penny/issues/550) International bank sync (duplicate of P-01) | area:coverage |
| CF-05 | P1 | S | [#551](https://github.com/Sergey-Bar/Penny/issues/551) Cash, vouchers and prepaid | area:coverage |
| IN-02 | P1 | S | [#552](https://github.com/Sergey-Bar/Penny/issues/552) Scraper coverage lacks a uniform beta exit | area:import |
| IN-03 | P1 | S | [#553](https://github.com/Sergey-Bar/Penny/issues/553) Site-change and OTP failure states uneven | area:import |
| IN-04 | P1 | S | [#554](https://github.com/Sergey-Bar/Penny/issues/554) File variants and issuer fixtures incomplete | area:import |
| IN-05 | P1 | M | [#555](https://github.com/Sergey-Bar/Penny/issues/555) Email ingestion missing | area:import |
| IN-06 | P1 | S | [#556](https://github.com/Sergey-Bar/Penny/issues/556) SMS/Wallet/Shortcuts are documented but not a first-class pending source | area:import |
| IN-07 | P1 | S | [#557](https://github.com/Sergey-Bar/Penny/issues/557) Pension clearing-house and Har HaBituach need real samples | area:import |
| IN-08 | P1 | S | [#558](https://github.com/Sergey-Bar/Penny/issues/558) Broker and foreign-account coverage uneven | area:import |
| IN-13 | P1 | M | [#776](https://github.com/Sergey-Bar/Penny/issues/776) MAX card sync fails on a new transaction type and page selector | area:import |
| P-01 | P1 | M | [#559](https://github.com/Sergey-Bar/Penny/issues/559) International bank sync providers | area:parity |
| P-02 | P1 | S | [#560](https://github.com/Sergey-Bar/Penny/issues/560) PDF statement AI parsing | area:parity |
| P-20 | P1 | S | [#561](https://github.com/Sergey-Bar/Penny/issues/561) Bank connection UI states | area:parity |
| P-21 | P1 | S | [#562](https://github.com/Sergey-Bar/Penny/issues/562) User-chosen sync hours | area:parity |
| P-25 | P1 | S | [#563](https://github.com/Sergey-Bar/Penny/issues/563) Multi-provider and multi-country connections | area:parity |
| API-04 | P2 | S | [#661](https://github.com/Sergey-Bar/Penny/issues/661) Pagination, sort and filter | area:api |
| API-07 | P2 | S | [#662](https://github.com/Sergey-Bar/Penny/issues/662) API versioning and deprecation | area:api |
| BE-05 | P2 | S | [#663](https://github.com/Sergey-Bar/Penny/issues/663) Graceful shutdown and task drain (duplicate of API-06) | area:backend |
| DB-10 | P2 | S | [#664](https://github.com/Sergey-Bar/Penny/issues/664) Schema docs and ERD | area:database |
| DOC-02 | P2 | S | [#665](https://github.com/Sergey-Bar/Penny/issues/665) API and component docs | documentation |
| IN-09 | P2 | S | [#666](https://github.com/Sergey-Bar/Penny/issues/666) Local connector SDK has a contract but no community path | area:import |
| IN-10 | P2 | M | [#667](https://github.com/Sergey-Bar/Penny/issues/667) AISP/consent flow not available to a normal user | area:import |
| P-03 | P2 | S | [#668](https://github.com/Sergey-Bar/Penny/issues/668) Microsoft Money import | area:parity |
| P-26 | P2 | S | [#669](https://github.com/Sergey-Bar/Penny/issues/669) First-sync history window | area:parity |

### Phase 3 - Ten seconds (v2.3)

| ID | Priority | Size | Issue | Area |
|---|---|---|---|---|
| A11Y-01 | P0 | S | [#483](https://github.com/Sergey-Bar/Penny/issues/483) 0 serious/critical axe on main routes | area:a11y |
| A11Y-02 | P0 | S | [#484](https://github.com/Sergey-Bar/Penny/issues/484) Keyboard core loop | area:a11y |
| A11Y-03 | P1 | S | [#564](https://github.com/Sergey-Bar/Penny/issues/564) Screen reader and live regions | area:a11y |
| A11Y-04 | P1 | S | [#565](https://github.com/Sergey-Bar/Penny/issues/565) 200% zoom, contrast, reduced motion | area:a11y |
| A11Y-05 | P1 | S | [#566](https://github.com/Sergey-Bar/Penny/issues/566) RTL and mixed content | area:a11y |
| A11Y-06 | P1 | S | [#567](https://github.com/Sergey-Bar/Penny/issues/567) he/en/ru parity and no hardcoded copy | area:a11y |
| A11Y-09 | P1 | S | [#568](https://github.com/Sergey-Bar/Penny/issues/568) Accessibility statement and IS 5568 | area:a11y |
| AI-06 | P1 | S | [#569](https://github.com/Sergey-Bar/Penny/issues/569) Memory UI | area:ai |
| AI-09 | P1 | S | [#570](https://github.com/Sergey-Bar/Penny/issues/570) AI provider registry is not exhaustive | area:ai |
| CF-26 | P1 | S | [#571](https://github.com/Sergey-Bar/Penny/issues/571) AI and MCP (duplicate of AI-09, MCP-01) | area:coverage |
| DOC-09 | P1 | S | [#572](https://github.com/Sergey-Bar/Penny/issues/572) Knowledge center is not a sourced, versioned product | documentation |
| FE-01 | P1 | S | [#573](https://github.com/Sergey-Bar/Penny/issues/573) One data-fetching and state pattern | area:frontend |
| FE-02 | P1 | S | [#574](https://github.com/Sergey-Bar/Penny/issues/574) Component and state discipline | area:frontend |
| FE-03 | P1 | S | [#575](https://github.com/Sergey-Bar/Penny/issues/575) Performance and bundle budgets | area:frontend |
| FE-04 | P1 | S | [#576](https://github.com/Sergey-Bar/Penny/issues/576) Accessibility by default | area:frontend |
| FE-05 | P1 | S | [#577](https://github.com/Sergey-Bar/Penny/issues/577) Design system adoption | area:frontend |
| MCP-01 | P1 | S | [#578](https://github.com/Sergey-Bar/Penny/issues/578) External read-only MCP connector and Penny MCP server | area:mcp |
| OPS-03 | P1 | S | [#579](https://github.com/Sergey-Bar/Penny/issues/579) Visual matrix | area:operations |
| OPS-04 | P1 | S | [#580](https://github.com/Sergey-Bar/Penny/issues/580) Performance budgets | area:operations |
| P-04 | P1 | S | [#581](https://github.com/Sergey-Bar/Penny/issues/581) Receipt attachments | area:parity |
| P-05 | P1 | S | [#582](https://github.com/Sergey-Bar/Penny/issues/582) Payee merge and merchant logos | area:parity |
| P-06 | P1 | S | [#583](https://github.com/Sergey-Bar/Penny/issues/583) Budget by pay schedule | area:parity |
| P-07 | P1 | S | [#584](https://github.com/Sergey-Bar/Penny/issues/584) Savings goal split across an account | area:parity |
| P-10 | P1 | S | [#585](https://github.com/Sergey-Bar/Penny/issues/585) Dashboard widgets | area:parity |
| P-11 | P1 | S | [#586](https://github.com/Sergey-Bar/Penny/issues/586) Net worth history stacked | area:parity |
| P-16 | P1 | S | [#587](https://github.com/Sergey-Bar/Penny/issues/587) MCP access levels and revocable apps | area:parity |
| P-17 | P1 | S | [#588](https://github.com/Sergey-Bar/Penny/issues/588) AI categorization with own model | area:parity |
| P-28 | P1 | S | [#589](https://github.com/Sergey-Bar/Penny/issues/589) Bulk edit, split, search, filter, receipts | area:parity |
| P-29 | P1 | S | [#590](https://github.com/Sergey-Bar/Penny/issues/590) Verify: Budget rollover and goals | area:parity |
| P-30 | P1 | S | [#591](https://github.com/Sergey-Bar/Penny/issues/591) Verify: Subscription detection and reminders | area:parity |
| PLAT-01 | P1 | S | [#592](https://github.com/Sergey-Bar/Penny/issues/592) Verify: PWA install and offline read | area:platform |
| PLAT-02 | P1 | S | [#593](https://github.com/Sergey-Bar/Penny/issues/593) Real-device matrix | area:platform |
| UX-02 | P1 | S | [#594](https://github.com/Sergey-Bar/Penny/issues/594) Loading, empty, error and stale states | area:ux |
| UX-04 | P1 | S | [#595](https://github.com/Sergey-Bar/Penny/issues/595) Free-to-spend breakdown | area:ux |
| UX-05 | P1 | S | [#596](https://github.com/Sergey-Bar/Penny/issues/596) Mobile first row and touch targets | area:ux |
| UX-06 | P1 | S | [#597](https://github.com/Sergey-Bar/Penny/issues/597) Search, filter, bulk and undo | area:ux |
| UX-07 | P1 | S | [#598](https://github.com/Sergey-Bar/Penny/issues/598) Onboarding and first run | area:ux |
| UX-08 | P1 | S | [#599](https://github.com/Sergey-Bar/Penny/issues/599) Notifications and quiet hours | area:ux |
| UX-12 | P1 | M | [#600](https://github.com/Sergey-Bar/Penny/issues/600) Budget and goals are not at the decision level | area:ux |
| UX-13 | P1 | S | [#601](https://github.com/Sergey-Bar/Penny/issues/601) Calendar, planned and recurring are separate surfaces | area:ux |
| UX-14 | P1 | S | [#602](https://github.com/Sergey-Bar/Penny/issues/602) Design and state discipline drifts | area:ux |
| A11Y-08 | P2 | S | [#670](https://github.com/Sergey-Bar/Penny/issues/670) Glossary and terminology | area:a11y |
| AI-05 | P2 | S | [#671](https://github.com/Sergey-Bar/Penny/issues/671) Cost visibility | area:ai |
| AI-08 | P2 | S | [#672](https://github.com/Sergey-Bar/Penny/issues/672) MCP community tools | area:ai |
| ARCH-02 | P2 | S | [#673](https://github.com/Sergey-Bar/Penny/issues/673) God files and high complexity | area:architecture |
| DB-06 | P2 | S | [#674](https://github.com/Sergey-Bar/Penny/issues/674) Index and query plan at 100k rows | area:database |
| DB-11 | P2 | S | [#675](https://github.com/Sergey-Bar/Penny/issues/675) Database size and vacuum | area:database |
| DOC-07 | P2 | S | [#676](https://github.com/Sergey-Bar/Penny/issues/676) Bilingual docs | documentation |
| FE-06 | P2 | S | [#677](https://github.com/Sergey-Bar/Penny/issues/677) No duplicate surfaces | area:frontend |
| P-08 | P2 | S | [#678](https://github.com/Sergey-Bar/Penny/issues/678) Project, trip and renovation trackers | area:parity |
| P-09 | P2 | S | [#679](https://github.com/Sergey-Bar/Penny/issues/679) Pivot tables and saved views | area:parity |
| PLAT-03 | P2 | S | [#680](https://github.com/Sergey-Bar/Penny/issues/680) Safari and iOS storage limits | area:platform |
| UX-09 | P2 | S | [#681](https://github.com/Sergey-Bar/Penny/issues/681) Product sprawl and duplicate pages | area:ux |
| UX-10 | P2 | S | [#682](https://github.com/Sergey-Bar/Penny/issues/682) God components | area:ux |
| UX-11 | P2 | S | [#683](https://github.com/Sergey-Bar/Penny/issues/683) Print and export views | area:ux |

### Phase 4 - The Israeli brain (v2.4)

| ID | Priority | Size | Issue | Area |
|---|---|---|---|---|
| DOM-01 | P0 | S | [#485](https://github.com/Sergey-Bar/Penny/issues/485) Verify: Tax center parameters and forms | area:domain |
| BOOK-01 | P1 | L | [#603](https://github.com/Sergey-Bar/Penny/issues/603) Salaried and self-employed bookkeeping is partial | area:bookkeeping |
| CALC-01 | P1 | L | [#604](https://github.com/Sergey-Bar/Penny/issues/604) Calculator catalogue is partial and app-only | area:calculators |
| CF-06 | P1 | S | [#605](https://github.com/Sergey-Bar/Penny/issues/605) Real estate | area:coverage |
| CF-07 | P1 | S | [#606](https://github.com/Sergey-Bar/Penny/issues/606) Mortgage | area:coverage |
| CF-08 | P1 | M | [#607](https://github.com/Sergey-Bar/Penny/issues/607) Insurance | area:coverage |
| CF-09 | P1 | S | [#608](https://github.com/Sergey-Bar/Penny/issues/608) Car | area:coverage |
| CF-10 | P1 | S | [#609](https://github.com/Sergey-Bar/Penny/issues/609) Pension and study fund | area:coverage |
| CF-11 | P1 | M | [#610](https://github.com/Sergey-Bar/Penny/issues/610) Investments, RSU and crypto | area:coverage |
| CF-12 | P1 | S | [#611](https://github.com/Sergey-Bar/Penny/issues/611) Debt, BNPL and overdraft | area:coverage |
| CF-13 | P1 | S | [#612](https://github.com/Sergey-Bar/Penny/issues/612) Tax refunds (duplicate of DOM-13, RIGHTS-02) | area:coverage |
| CF-14 | P1 | M | [#613](https://github.com/Sergey-Bar/Penny/issues/613) National Insurance (duplicate of DOM-13) | area:coverage |
| CF-15 | P1 | M | [#614](https://github.com/Sergey-Bar/Penny/issues/614) Financial rights (duplicate of RIGHTS-01, RIGHTS-14) | area:coverage |
| CF-16 | P1 | M | [#615](https://github.com/Sergey-Bar/Penny/issues/615) Bookkeeping (duplicate of BOOK-01) | area:coverage |
| CF-18 | P1 | M | [#616](https://github.com/Sergey-Bar/Penny/issues/616) Reserve duty financial (duplicate of RES-01, RIGHTS-10) | area:coverage |
| CF-22 | P1 | S | [#617](https://github.com/Sergey-Bar/Penny/issues/617) Business and self-employed (duplicate of DOM-06, BOOK-01) | area:coverage |
| CF-25 | P1 | S | [#618](https://github.com/Sergey-Bar/Penny/issues/618) Calculators and public website (duplicate of CALC-01, WEB-01) | area:coverage |
| DOM-02 | P1 | S | [#619](https://github.com/Sergey-Bar/Penny/issues/619) Verify: Pension liquidity, decumulation, bridge | area:domain |
| DOM-03 | P1 | S | [#620](https://github.com/Sergey-Bar/Penny/issues/620) Verify: Portfolio analytics and corporate actions | area:domain |
| DOM-04 | P1 | S | [#621](https://github.com/Sergey-Bar/Penny/issues/621) Verify: Housing and debt cockpits | area:domain |
| DOM-06 | P1 | S | [#622](https://github.com/Sergey-Bar/Penny/issues/622) Self-employed P&L, VAT, reserve, accountant export | area:domain |
| DOM-07 | P1 | S | [#623](https://github.com/Sergey-Bar/Penny/issues/623) Rights and benefits eligibility engine | area:domain |
| DOM-08 | P1 | S | [#624](https://github.com/Sergey-Bar/Penny/issues/624) Decision journal and outcome tracking | area:domain |
| DOM-13 | P1 | L | [#625](https://github.com/Sergey-Bar/Penny/issues/625) National Insurance and tax-refund center | area:domain |
| MC-08 | P1 | M | [#626](https://github.com/Sergey-Bar/Penny/issues/626) VAT, business share and deleted/foreign rows residual | area:money |
| P-14 | P1 | S | [#627](https://github.com/Sergey-Bar/Penny/issues/627) Vehicles and ventures | area:parity |
| RES-01 | P1 | L | [#628](https://github.com/Sergey-Bar/Penny/issues/628) Reserve duty financial module is missing | area:reserve |
| RIGHTS-01 | P1 | S | [#629](https://github.com/Sergey-Bar/Penny/issues/629) No structured rights catalogue with monetary value | area:rights |
| RIGHTS-02 | P1 | S | [#630](https://github.com/Sergey-Bar/Penny/issues/630) Tax refunds and National Insurance rights are scattered | area:rights |
| RIGHTS-03 | P1 | S | [#631](https://github.com/Sergey-Bar/Penny/issues/631) Work and pension rights are partial | area:rights |
| RIGHTS-04 | P1 | S | [#632](https://github.com/Sergey-Bar/Penny/issues/632) Family and housing rights are partial | area:rights |
| RIGHTS-05 | P1 | S | [#633](https://github.com/Sergey-Bar/Penny/issues/633) Insurance and consumer rights are partial | area:rights |
| RIGHTS-08 | P1 | S | [#634](https://github.com/Sergey-Bar/Penny/issues/634) Employment rights are partial | area:rights |
| RIGHTS-10 | P1 | S | [#635](https://github.com/Sergey-Bar/Penny/issues/635) Reserve duty financial entitlements are missing | area:rights |
| RIGHTS-14 | P1 | M | [#636](https://github.com/Sergey-Bar/Penny/issues/636) Rights engine has no eligibility signal or deadline | area:rights |
| CF-24 | P2 | M | [#684](https://github.com/Sergey-Bar/Penny/issues/684) Government obligations | area:coverage |
| DOM-05 | P2 | S | [#685](https://github.com/Sergey-Bar/Penny/issues/685) Insurance coverage map and duplicates | area:domain |
| DOM-09 | P2 | S | [#686](https://github.com/Sergey-Bar/Penny/issues/686) Subscription review workflow | area:domain |
| DOM-10 | P2 | S | [#687](https://github.com/Sergey-Bar/Penny/issues/687) Goal conflict and opportunity cost | area:domain |
| IN-12 | P2 | S | [#688](https://github.com/Sergey-Bar/Penny/issues/688) Insurance OCR and claims tracking missing | area:import |
| P-12 | P2 | S | [#689](https://github.com/Sergey-Bar/Penny/issues/689) Investment benchmarks | area:parity |
| P-13 | P2 | S | [#690](https://github.com/Sergey-Bar/Penny/issues/690) Price alerts | area:parity |
| P-15 | P2 | S | [#691](https://github.com/Sergey-Bar/Penny/issues/691) FIRE planner | area:parity |
| RIGHTS-06 | P2 | S | [#692](https://github.com/Sergey-Bar/Penny/issues/692) Health and care rights are missing | area:rights |
| RIGHTS-07 | P2 | S | [#693](https://github.com/Sergey-Bar/Penny/issues/693) Education rights are missing | area:rights |
| RIGHTS-12 | P2 | S | [#694](https://github.com/Sergey-Bar/Penny/issues/694) Property, vehicle, savings and credit rights are partial | area:rights |
| RIGHTS-13 | P2 | S | [#695](https://github.com/Sergey-Bar/Penny/issues/695) Digital and consumer refunds are missing | area:rights |

### Phase 5 - Whole household (v3.0)

| ID | Priority | Size | Issue | Area |
|---|---|---|---|---|
| CF-19 | P0 | M | [#486](https://github.com/Sergey-Bar/Penny/issues/486) Partner and per-profile finance (duplicate of HH-11, HH-12, HH-13, HH-14, HH-15, HH-16, HH-17, HH-18, HH-19, HH-20) | area:coverage |
| HH-10 | P0 | S | [#487](https://github.com/Sergey-Bar/Penny/issues/487) Household privacy invariant | area:household |
| HH-11 | P0 | S | [#488](https://github.com/Sergey-Bar/Penny/issues/488) Credentials belong to the workspace, not a profile | area:household |
| HH-12 | P0 | S | [#489](https://github.com/Sergey-Bar/Penny/issues/489) Accounts and cards have no owner profile or visibility | area:household |
| HH-14 | P0 | S | [#490](https://github.com/Sergey-Bar/Penny/issues/490) Per-profile privacy is not enforced on every route | area:household |
| HH-19 | P0 | S | [#491](https://github.com/Sergey-Bar/Penny/issues/491) Migration of existing credentials to owner profile | area:household |
| HH-20 | P0 | S | [#492](https://github.com/Sergey-Bar/Penny/issues/492) A member can see another profile's private account | area:household |
| CF-17 | P1 | S | [#637](https://github.com/Sergey-Bar/Penny/issues/637) New immigrants and returning residents (duplicate of RIGHTS-09) | area:coverage |
| CF-20 | P1 | M | [#638](https://github.com/Sergey-Bar/Penny/issues/638) Estate and documents | area:coverage |
| HH-01 | P1 | S | [#639](https://github.com/Sergey-Bar/Penny/issues/639) Profiles, roles and permissions | area:household |
| HH-04 | P1 | S | [#640](https://github.com/Sergey-Bar/Penny/issues/640) Support and custody obligations | area:household |
| HH-06 | P1 | S | [#641](https://github.com/Sergey-Bar/Penny/issues/641) Life-stage checklists and modes | area:household |
| HH-08 | P1 | S | [#642](https://github.com/Sergey-Bar/Penny/issues/642) Beneficiary review across products | area:household |
| HH-13 | P1 | S | [#643](https://github.com/Sergey-Bar/Penny/issues/643) Partner onboarding is not a first-class flow | area:household |
| HH-15 | P1 | S | [#644](https://github.com/Sergey-Bar/Penny/issues/644) Revoke, split and "my share" export are partial | area:household |
| HH-16 | P1 | S | [#645](https://github.com/Sergey-Bar/Penny/issues/645) Joint card and authorized-user card are not modeled | area:household |
| HH-18 | P1 | S | [#646](https://github.com/Sergey-Bar/Penny/issues/646) Credential share consent and audit are missing | area:household |
| P-18 | P1 | S | [#647](https://github.com/Sergey-Bar/Penny/issues/647) Family sharing granularity | area:parity |
| PS-01 | P1 | L | [#648](https://github.com/Sergey-Bar/Penny/issues/648) Person statuses are not a coverage matrix | area:person-status |
| RIGHTS-09 | P1 | S | [#649](https://github.com/Sergey-Bar/Penny/issues/649) New immigrant and returning resident rights are missing | area:rights |
| CF-23 | P2 | S | [#696](https://github.com/Sergey-Bar/Penny/issues/696) Person loans and receivables | area:coverage |
| DOM-12 | P2 | S | [#697](https://github.com/Sergey-Bar/Penny/issues/697) Multi-domain scenario engine | area:domain |
| HH-09 | P2 | S | [#698](https://github.com/Sergey-Bar/Penny/issues/698) Divorce, single parent, roommate, blended | area:household |
| HH-17 | P2 | S | [#699](https://github.com/Sergey-Bar/Penny/issues/699) Per-member budget and goal are partial | area:household |
| RIGHTS-11 | P2 | S | [#700](https://github.com/Sergey-Bar/Penny/issues/700) Bereavement, widowhood and estate rights are partial | area:rights |

### Phase 6 - Trusted by households (v3.1)

| ID | Priority | Size | Issue | Area |
|---|---|---|---|---|
| MKT-01 | P0 | S | [#493](https://github.com/Sergey-Bar/Penny/issues/493) Usability study | area:market |
| MKT-02 | P0 | S | [#494](https://github.com/Sergey-Bar/Penny/issues/494) Beta cohort | area:market |
| DOC-08 | P1 | S | [#650](https://github.com/Sergey-Bar/Penny/issues/650) Bus factor | documentation |
| MKT-04 | P1 | S | [#651](https://github.com/Sergey-Bar/Penny/issues/651) Native review | area:market |
| MKT-05 | P1 | S | [#652](https://github.com/Sergey-Bar/Penny/issues/652) Support SLA and feedback loop | area:market |
| MKT-06 | P1 | S | [#653](https://github.com/Sergey-Bar/Penny/issues/653) Public trust page and transparency | area:market |
| MKT-07 | P1 | S | [#654](https://github.com/Sergey-Bar/Penny/issues/654) Market 10/10 claim | area:market |
| MKT-08 | P1 | S | [#655](https://github.com/Sergey-Bar/Penny/issues/655) Sustainability | area:market |
| WEB-01 | P1 | L | [#656](https://github.com/Sergey-Bar/Penny/issues/656) Public calculator surface is thin | area:web |

