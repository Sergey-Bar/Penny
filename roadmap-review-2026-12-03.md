# Penny roadmap review (2026-12-03)

Scope: ROADMAP.md / .he.md / .en.md, docs/roadmap/*.md, docs/roadmap/roadmap.json, 80 open + 9 closed issues, GitHub Project #2 "Penny Roadmap", milestones, sub-issues, and the product on `origin/main` (the local branch `fix/strix-findings` is behind main; the closed GF PRs #249/#251-#253 are on main only).

Raw state, checked:
- 59 epics open (#157-185 C, #201-214 L, #225-240 E), 20 GF open, 4 GF closed (#186, #196, #197, #243, all merged PRs, by 2 outside contributors), index #198.
- Sub-issues: **0** on all 59 epics. No GF issue has a parent.
- Project #2: **36 items** (only #157-#192). **45 open roadmap issues are missing**: #193-195, #198, #201-220, #225-242, #244-246.
- Project views: **1** ("View 1", table). Status options: Todo / In Progress / Done. Fields: no `Release`, no `Owner`; `Life stage` exists but is empty on every item. Workflows: no "Auto-add to project" (only "Auto-add sub-issues", which does nothing with 0 sub-issues).
- Milestones: v1.2 (21 open/3 closed), v1.3 (19/1), v1.4 (12), v1.5 (13), v1.6 (7), v2.0 (8). Every roadmap issue has one. No due dates.

---

## 1. Duplicates and overlaps

Each was checked against the issue bodies. "Merge target" is the issue that stays open; the other is closed as a duplicate or cut to the bullets that differ.

| # | Pair | Overlap from the bodies | Merge target / fix |
|---|---|---|---|
| 1.1 | C8.2 #182 vs E9 #233 (+E8 #232) | Both have "safe areas", "mobile navigation", device checks. C8.2 "read-only offline state" = E8 "Offline read and reconnect refresh". C8.2 is v2.0 and E9 is v1.4 for the same work. | Keep **E9 #233** (v1.4). Move C8.2 install/quick-lock/biometric bullets into E9, move offline read into E8 #232, close #182. Drop the C8.2 row from §5.1 or retarget it to E9 -> C8.1/E14. |
| 1.2 | C8.1 #181 vs E14 #238 vs C1.4 #160 | C8.1 and E14 both list keyboard paths, screen-reader labels, contrast, 200% zoom. E14 "RTL and pseudo-localization" = C1.4 "RTL check for 5 main screens". C8.1 is v1.2, E14 is v1.3. | Keep **E14 #238** as the a11y+RTL epic, pulled to v1.2. Close #181 into it. Cut C1.4 to translation workflow + glossary (its placeholder/empty-string test already shipped in PR #251). |
| 1.3 | C8.5 #185 vs E4 #228 (+E1 #225) | E4 first slice "session-revocation and key-rotation test" = C8.5 build 1. C8.5 "Permission tests for every route" = E1 done-when "authz entry". **Contradiction:** E4 builds "External penetration test", C8.5 says "Out of scope: an external penetration test". C8.5 is P1/v2.0, E4 is P0/v1.2. | Keep **E4 #228**. Move C8.5 CSRF/Host/proxy tests and "exceptions with owner and expiry" into E4, route authz into E1. Close #185. Decide the pen-test question once. |
| 1.4 | C2.4 #164 vs E3 #227 vs E10 #234 vs C8.3 #183 | Staleness, retry/backoff and dead-letter are in both C2.4 and E3. A "redacted support bundle" appears **four times**: C2.4, E10, C8.3 build 3, E3 implicitly. | Keep **E3 #227** for sync health and **E10 #234** for the support bundle. Close #164. Delete the support-bundle bullet from #183. |
| 1.5 | C2.3 #163 vs E15 #239 vs E3 #227 | "Dedupe, confidence, undo" and "fixture per format" appear in all three. | Keep **E15 #239** (import/export). Close #163 into it. Delete the "Dedupe, undo and confidence" bullet from E3. |
| 1.6 | C7.3 #180 vs L6 #206 (vs L7 #207) | Both have mortgage tracks/mix, LTV, prepay vs invest, arnona/building fees/insurance, purchase tax. L6 depends on C7.3 but L6 is v1.5 and C7.3 is v2.0. L7 is mostly distinct (rental, sale, renewal) but repeats "property document vault" (= L12). | Keep **L6 #206** (v1.5). Close #180 into it. Point L7 to L6 + L12 instead of C7.3. Tag GF-05 #190 to L6. |
| 1.7 | C7.2 #179 vs L13 #213 | L13 build 3 "Life-event timeline and impact on cash flow, net worth and FI" is C7.2's whole outcome. Both have "what if" scenarios. | Keep **C7.2 #179** for the event model and timeline, and pull it to v1.5 (L13 depends on it). Cut L13 to "stage mode + next 3 actions". |
| 1.8 | C6.1 #175 vs C6.2 #176 vs L10 #210 (vs C6.3 #177) | L10 "Refund, loss carryforward, donations and credit points" = C6.2 (135, 867, s.46, credit points). L10 "What if I sell" = C6.1. L10 "Rights wizard: reserves, arnona, work grant, child savings" = C6.3 build 5 word for word. | **Close L10 #210.** Move rental/foreign/crypto income into the C6.1 tax profile, "what if I earn more" into C6.1, the annual checklist into C6.2, and the rights wizard into C6.3 (or split C6.3 into insurance and rights). |
| 1.9 | C6.3 #177 vs L9 #209 | Coverage map, gaps, duplicates and renewals are in both. | Keep **C6.3** for insurance. Rename L9 to "Debt, emergency fund and fraud resilience" and remove its insurance bullets. |
| 1.10 | C5.2 #172 / C5.3 #173 / C5.4 #174 / L4 #204 vs L8 #208 | L8 bullets: "Portfolio analytics: allocation, currency, sector, concentration, gainers and losers" (= C5.4), "Dividends, splits and tax lots" (= C5.3), "RSU, options" (= L4), commodities (= C5.2). L8 and L4 also **depend on each other** (cycle). | Cut L8 to "asset taxonomy + alternatives (crypto, P2P, PE, collectibles, foreign accounts)". Remove the RSU bullet from L8 (keep it in L4). Break the cycle: L8 -> C5.x only. |
| 1.11 | GF-07 #192 vs GF-22 #244 | Same file (`e2e/a11y.spec.ts`), same steps (tab, activate, Escape, focus returns). GF-22 is the generic copy. | Keep #192. Retarget #244 to a named different page, for example `/transactions` or the import dialog, or close it. |
| 1.12 | GF-08 #193 vs GF-23 #245 | Same files (`tests/fixtures/`, `tests/import-parse-file.test.ts`), same assertions (parse, amount, date, duplicate). | Keep #193 (bank CSV). Retarget #245 to **OFX or XLSX only**, or close it. |
| 1.13 | C3.1 #165 vs C4.2 #169 | C4.2 "Daily or weekly safe-to-spend" = C3.1 "free-to-spend". `safeToSpend` already exists (`src/components/home/money-board.tsx:197`, `/api/cash`). | Keep **C3.1** for the number and its breakdown. Remove safe-to-spend from C4.2 (keep rollover and alerts). |
| 1.14 | C4.3 #170 vs L5 #205 vs L1 #201 | C4.3 first slice "Link a goal to an existing account". L5 first slice "shared goal with owner and contribution split". L1 first slice "child savings goal that links to an existing account". These are 3 first slices for one feature, and it already shipped (migration `102_goal_account_links.sql`). | Keep **C4.3**. Give L1 and L5 new first slices (see §4). |
| 1.15 | C4.2 #169 vs E13 #237 | "Quiet hours and channel preferences" = E13 "Notification preferences and quiet hours". `src/lib/quiet-hours.ts` already exists. | Keep it in one place, C4.2 (product). Remove it from E13. |
| 1.16 | C1.2 #158 vs E12 #236 | C1.2 done-when "A new contributor completed the path". E12 done-when "A new contributor reaches a merged PR using only the docs". | Keep **E12** for ADRs and the architecture map. Close C1.2 once the playbook is verified (it exists and is bilingual). |
| 1.17 | C8.3 #183 vs E2 #226 vs L12 #212 | "Export, wipe and restore for every new table" appears in E2 and L12 (and in LIFE-STAGES §7 "One exit rule"). | Keep this rule in **E2** only. Other epics link to it. |
| 1.18 | L3 #203 vs C6.2 #176 | L3 "Annual refund checklist and Form 135 link" = C6.2 "A 135 refund checklist". | Remove it from L3. L3 links to C6.2. |
| 1.19 | L14 #214 vs C5.4 #174 vs existing `/settings/currencies` | "ILS versus FX exposure" (C5.4) vs "multi-currency view" (L14). Currencies and FX rates already exist (`src/lib/holding-gain.ts`, `src/server/markets/portfolio.ts`). | Keep L14 for cash and wallets only. FX exposure stays in C5.4. |
| 1.20 | GF tasks = E first slices | GF-19 = E1 first slice, GF-20 = E2, GF-23 = E15, GF-24 = E5 (identical text), GF-22 ~ E14. | Not a bug. Link them as sub-issues of the E epic, so the epic shows progress. |
| 1.21 | L11 #211 vs L12 #212 | "Digital legacy", "estate inventory" and "where documents are" overlap the vault. | L11 = checklist, L12 = storage. Say this in both bodies. |

Net effect: closing or merging #164, #163, #180, #181, #182, #185 and #210 removes **7 epics** (59 -> 52) without losing scope.

---

## 2. Inconsistencies

### 2.1 Counts claimed vs reality

| Claim | Where | Reality | Fix |
|---|---|---|---|
| "59 epics ... each with a starting file, a test command and 3 'done' conditions" | ROADMAP.md:66, ROADMAP.he.md:63 | True only for the 29 C epics. **All 14 L and 16 E epics have no starting file and no test command**, and their "Done when" is one sentence. | Add `Start here:`, `Test:` and 3 done bullets to #201-214 and #225-240, or change the sentence. |
| "Every epic is split into 2-4 child issues" | ROADMAP.md:67, §8.4, every issue footer | **0 sub-issues** on 59 epics. | Create sub-issues, starting with the first slice of each P0/P1 epic. Attach the GF issues as sub-issues (GF-19 -> E1 and so on). |
| "24 real starter tasks, each with a file and a test" | ROADMAP.md:69 | 24 exist. GF-13..18 (#215-220) have **no test** (research briefs). GF-19..24 have no test command block. | Change to "18 code tasks with a test + 6 source briefs", or add a link-check test for the briefs. |
| "18 starter tasks" | ROADMAP.md §12 link text | 24 | Change to 24. |
| "10 starter issues, 5 completed per quarter" | ROADMAP.md §10 | 24 issues, 4 done in 1 day | Update the target. |
| C1.1 "Ten good first issues" / "GOOD-FIRST-ISSUES.md with 12 tasks" | #157, FEATURES.en.md:20,31 | 24 | Retitle #157 or close it (see §4). |
| "8 views" (C1.3 #159, FEATURES.en.md:94, ROADMAP.he.md §8.5) vs "9 views" (ROADMAP.md §8.7) | | **1 view** exists ("View 1") | Create the 9 views from ISSUE-PROJECTS §5 and align every doc to 9. |
| Milestones: 4 (v1.2, v1.3, v1.4, v2.0) in #159, FEATURES.en.md:95, ROADMAP.he.md:230. 6 in ROADMAP.md and ISSUE-PROJECTS.md:21 | | 6 exist | Fix the Hebrew roadmap, FEATURES and #159 to 6. |
| "12 life stages" | LIFE-STAGES.md:559, ROADMAP.he.md:192, docs/roadmap/README.md:11 | The product already has **17** stages in `src/lib/life-stages.ts` (birth, kids, young, firstJob, movingIn, couple, home, growingFamily, career, freelance, divorce, illness, parents, preRetirement, retirement, loss, estate) | Use the product's taxonomy as the roadmap's stage list, or map the 12 to the 17. |

### 2.2 Labels
- **GF-02..GF-10 (#187-195) have no `size:` or `priority:` label**, while roadmap.json says P1/S. #198 has neither. GF-11+ have both. Fix: `gh issue edit 187..195 --add-label size:S,priority:P1`.
- GF-13..18 bodies say "Area: Life stages" but are labelled area:goals/community/housing/planning/insurance/tax. There is no `area:life-stages` label. Pick one.
- E3 #227 body says **`P0`**. Its label, roadmap.json and ROADMAP §7.6 say P1. Fix the body.
- C2.4 #164 body tag says `#type:bug`, but it carries no `type:bug` label. C1.1/C1.2/C3.2 bodies say `#good-first-issue` on epics, while epics are labelled `type:epic` (a good first epic is a contradiction). Remove these from the bodies.

### 2.3 Project vs docs
- 45 open roadmap issues are not in the Project (list in the header). The "Auto-add to project" workflow from ISSUE-PROJECTS.md:142 is not enabled. Fix: enable the workflow with filter `label:roadmap`, then `gh project item-add` for the 45.
- The Project has no `Release` or `Owner` field (ISSUE-PROJECTS §4 and ROADMAP.md §8.6 list both). It has undocumented `Sensitivity` and `Target date`. Use the built-in Milestone as Release and update the docs, or add the fields.
- Status options are Todo/In Progress/Done. ISSUE-PROJECTS.md:100 says Backlog/Ready/In progress/In review/Blocked/Done. roadmap.json uses Ready/Backlog/Done. That is 3 vocabularies; pick ISSUE-PROJECTS's 6.
- Project items #190, #191 and #192 have empty Size/Category/Priority. `Life stage` is empty for every item, including the L epics.

### 2.4 roadmap.json vs GitHub (docs/roadmap/roadmap.json, BOARD.md, board.html are generated from it)
- GF-01, GF-11, GF-12, GF-21: json `Ready`, GitHub **closed** (merged PRs). INDEX: json `Done`, #198 **open**.
- GF-13..18: json release **v1.2**, milestone **v1.5**.
- INDEX title: json "Penny Roadmap 2027 - start here", issue "Penny 2027 - start here".
- All 16 E epics have `lifeStage: "Cross-life"`. That is meaningless for engineering work and makes the "By Life Stage" view noisy. All 29 C epics have no life stage. Set E to "-" and give C epics the stage they serve.
- **Source-of-truth contradiction:** ROADMAP.md §2 says Issues are the task source of truth and "Status lives in the Project". §8 says "`roadmap.json` is the local source of truth. Status, priority...". ROADMAP.he.md §8 then says "two sources of truth = two truths" while listing both. Choose one for status (recommended: Project) and make roadmap.json a generated export (`gh project item-list` -> json), not hand-edited.

### 2.5 Release lanes and dependencies
- **C4.3 (#170, milestone v1.4) and C6.3 (#177, milestone v1.3) are in no release lane** in ROADMAP.md §5, ROADMAP.he.md §5 or LIFE-STAGES.md §8. Add C4.3 to v1.4 and C6.3 to v1.3.
- C6.1 is listed in v1.2 ("foundation") and v1.3 ("full"), but has one milestone (v1.3) and no foundation child issue. Create a child "C6.1 foundation: TaxProfile + one sale gain" in v1.2, or drop it from v1.2.
- C6.1 is **P0** but depends on C5.1, C5.2 and C5.3, which are all **P1** (§5.1). A P0 blocked by three P1s is not "now". Make C6.1 P1, or raise the first slices of C5.2/C5.3 to P0.
- Lane inversions (dependency ships later than the dependent):
  - L6 (v1.5) -> C7.3 (v2.0)
  - L7 (v1.6) -> C7.3 (v2.0)
  - L8 (v1.6) -> C5.4 (v2.0)
  - L12 (v1.5) -> C8.5 (v2.0)
  - L13 (v1.6) -> C7.2 (v2.0)
  - L2 (v1.5) -> L10 (v1.6)
  - L9 (v1.5) -> C6.3 (no lane)
  - L1/L5 (v1.5) -> C4.3 (no lane)
- **Cycle:** L4 depends on L8, and L8 depends on L4. L13 depends on "L1-L12", which blocks it on 12 epics. Make it depend only on C7.2.
- The dependency table (ROADMAP.md §5.1) covers 8 C epics only. L dependencies exist only in issue bodies. E epics have none. C bodies have no "Depends on" line. Missing obvious edges: C6.1 -> E1 (route contract) + E2 (migration), C5.3 -> E2, L12 -> E4 (encryption at rest), C8.4 -> existing Pip eval, C8.1/E14 -> C1.4.
- Overlapping epics sit in different lanes: C8.1 v1.2 vs E14 v1.3; C8.2 v2.0 vs E9 v1.4; C8.5 v2.0 vs E4 v1.2; C2.4 v2.0 vs E3 v1.3; C2.3 v1.4 vs E15 v1.4. Merging per §1 resolves this.

### 2.6 Hebrew vs English
- ROADMAP.he.md (310 lines) vs ROADMAP.md (361):
  - §7.5 and §7.6 are prose only. There are no life-stage/epic/priority/release tables.
  - §8 lists 4 milestones and 8 views, and has no BOARD.md / local board bullet or the local-first steps.
  - The §12 link says "24 starter tasks" (correct), while English says 18.
- LIFE-STAGES.md and ENGINEERING.md exist **only in English** (ROADMAP.he.md:190 says "(באנגלית)"). This breaks the project's "Hebrew first" rule (ROADMAP.md §6 Language). Add LIFE-STAGES.he.md and ENGINEERING.he.md, or at least the epic tables.
- ROADMAP.en.md is a 7-line stub that points to ROADMAP.md. It is harmless, but it is a third roadmap file. Fold it into README links.

### 2.7 Issue body generation bug
When the generator cut FEATURES/LIFE-STAGES/ENGINEERING into issues, it took the text up to the next card. So the **next section's header and table leaked into these bodies**:
- #160 (Category 2 table), #164 (Cat 3), #167 (Cat 4), #170 (Cat 5), #174 (Cat 6), #177 (Cat 7), #180 (Cat 8)
- #185 (Appendix)
- #214 (LIFE-STAGES §6-§10, 4.7 KB)
- #240 (ENGINEERING §5-§7, 2.5 KB)

Fix: stop each body at the first `\n---\n` after "Out of scope"/"Avoid", and re-run `gh issue edit --body-file`.

### 2.8 Stale numbers and dates
- ROADMAP.md:42 and ROADMAP.he.md:42 say "Version 1.1.0". main is **1.1.2** (CHANGELOG `[1.1.2] - 2026-12-02`).
- E6 target "80 mutation". main records 76.86 (commit 3f7e8289). 90/85 coverage is already enforced (#265), so E6 build 1 is partly done.
- C7.1 #178 "Why: The function exists in `src/lib/fi.ts`, but the user cannot see it" is false. See §4.

---

## 3. Quality (Definition of Ready and the roadmap's own rules)

### 3.1 DoR failures (ROADMAP.md §6)
- **L1-L14 and E1-E16 (30 epics):** no "precise starting file", no "way to test it", one done condition instead of 2-3. 23 of them are size L, and DoR says "If L or larger, split it". None is split.
- **Tax/pension/rights epics with no official source or year** (DoR: "Tax, pension or rights: an official source and a year"): C2.2 #162 (clearing-house file spec), C5.1 #171, C5.3 #173, C6.1 #175, C6.2 #176, C6.3 #177, C7.1 #178, L2 #202, L3 #203, L4 #204, L6 #206, L7 #207, L10 #210, L11 #211. "Official source" appears only as something to build, never as an input. GF-13..18 cover sources for L1, L2, L6, L11 (x2) and L4 only. **Missing source briefs:**
  - capital-gains/dividend rates and forms (C6.1, C6.2)
  - payslip deductions and National Insurance brackets (L3)
  - retirement age, annuity coefficients and bridge to 67 (C7.1, C5.1)
  - clearing-house report format (C2.2)
  - betterment levy and purchase tax on a second home (L7)
  - reserve-duty grants (L10 first slice)
  Add GF-25..30 for these.
- Numbers without year or source in the epic text (breaks "Every number has an as-of date, a formula or a source"): FEATURES.en.md:587 and :662 "25% dividend tax", "25% real gain, 30% substantial shareholder, surtax" (the surtax is year-dependent, since capital income has had an extra rate since 2025), ROADMAP.md §4 table row "Tax and capital gains". Add "(rate, tax year, source URL)" or move the numbers to `src/lib/il-defaults.ts`, which already carries year+source.
- C6.2 #176 "A 867 loss offset": Form 867 is the annual withholding certificate a bank or broker issues. The offset itself is claimed in the annual return. Verify the form mapping (135 / 1301 / 867 / 1322 / 1325) against the Tax Authority before shipping copy.
- Test commands that point at files that do not exist: C7.2 #179 runs `tests/milestones.test.ts` (created only by GF-10 #195, so C7.2 depends on GF-10). C8.5 #185 says "Read `src/server/lib/security/`", which does not exist (redaction is `src/server/lib/redact.ts`, guards are in `src/proxy.ts`). GF-20 #242 points to `tests/migrations/`, which does not exist (migration tests are flat: `tests/*-migration.test.ts`, `tests/migrate-core.test.ts`).

### 3.2 Rule breaks (no advice, no licence, no custody)
- **L9 #209 "credit score"**: Israeli credit data comes through licensed credit bureaus under the Credit Data Law. Showing a score implies a licensed data feed. Reword to "manual entry of a score the user obtained, plus a link to the official free annual report".
- C6.3 #177 "Detect ... missing cover" and L9 "coverage-gap card": telling a household it lacks a cover type is close to insurance advice. Reword to "show which cover types are not recorded", with no recommendation, and add a rule that the copy names no product.
- C7.3 #180 / L6 #206 "Early repayment versus investing", "prepay versus invest": keep it as a side-by-side calculation with user-entered assumptions and no "better" label. Say this in the done conditions.
- ROADMAP.md §11 says "an open banking API dependency" is not built and LIFE-STAGES.md:220 says "We do not assume a licence". The product already ships an `openBanking` provider (NextGenPSD2/XS2A with a user-supplied token, `src/lib/types.ts:451`). It is optional, so not a dependency, but the anti-goal wording reads as if it does not exist. Clarify: "optional, user-supplied endpoint; never required".
- L12 #212 "Emergency access" path: this is a security-sensitive feature (break-glass access to encrypted documents) with no E4 dependency and no threat model. Add a dependency on E4 and a security review in the DoD.
- E4 #228 "External penetration test" vs C8.5 out of scope and ROADMAP §11 (no paid services implied). Decide this explicitly.
- C1.1/C1.2/C3.2 issue bodies tag epics `#good-first-issue`. Epics are not starter tasks. Remove the tag.

### 3.3 Other
- ROADMAP §6 "Iron rule: no more than 3 open tasks per person" cannot be checked, because the Project has no Owner field and no assignees are used.
- C8.5 (security, P1) sits in the last lane (v2.0) while trust is the stated priority. This is resolved by the merge into E4 (§1.3).

---

## 4. Already implemented but still open, and closed issues

### 4.1 Open issues whose work, or first slice, is already shipped (verified on origin/main)

| Issue | Claim in the issue | Evidence | Action |
|---|---|---|---|
| **C1.1 #157** | Done when: 10 issues open and labelled, and a new contributor completed one | 24 GF issues. 4 merged by 2 outside contributors (PRs #249, #251, #252, #253) | **Close #157.** |
| C1.2 #158 | Bilingual playbook | `docs/roadmap/CONTRIBUTOR-PLAYBOOK.md` exists, Hebrew and English | Close after the "new contributor completed the path" check (the contributors above count). |
| C1.3 #159 | Project, labels, milestones | Exist. Missing: views, sub-issues, auto-add (see §2.3) | Keep open, but change the body to what is still missing. |
| C1.4 #160 | First slice: placeholder test | Merged in PR #251 (`tests/i18n.test.ts`) | Update the first slice. |
| **C7.1 #178** | "user cannot see it"; first slice "Connect fiOdds to an existing screen" | `src/components/fi/fi-view.tsx:16,196-227` renders `fiOdds` probability and p10/p90 | Rewrite the Why and the first slice (the next slice is editable assumptions or annuity). |
| C4.3 #170, L1 #201 | First slice "link a goal to an account" | `src/server/db/migrations/102_goal_account_links.sql`, CHANGELOG 1.0.0 "102 goal account shares" | New first slices. |
| C3.3 #167 | "Dismiss and snooze with persistence" | `090_insight_state.sql`, `src/lib/insight-lifecycle.ts:3` | Tick the bullet. |
| C3.1 #165 | Available balance | `safeToSpend` in `/api/cash` + `money-board.tsx:197` | Reframe as "breakdown card for the existing number". |
| C6.3 #177 | First slice "Detect a duplicate between two policies"; renewal calendar | `insuranceOverlaps` in `src/lib/insurance.ts`, used in `insurance-page.tsx:197`. `/calendar` merges renewals (CHANGELOG 1.0.0) | Tick both, and pick a new first slice. |
| C8.5 #185 | Device session revocation | CHANGELOG 1.0.0 line 158. `/settings/devices`, `src/app/api/access/sessions/route.ts` | Tick it. |
| C8.4 #184 | "An eval report at `/api/pip/eval`" | `src/app/api/pip/eval/`, `src/server/pip/eval.ts` (golden set) | Tick it, and scope the work to the 30 questions. |
| C8.2 #182 | Install to home screen | `src/app/manifest.ts`, `public/sw.js`, `public/offline.html`, CHANGELOG 1.0.0 manifest shortcuts | Tick it. |
| C8.3 #183 | Restore check | `npm run restore:drill`, hourly snapshots (CHANGELOG 0.7.0) | Scope to the nightly CI run + backup-age UI only. |
| C2.4 #164 / E3 #227 | Retry with backoff, dead-letter, support bundle | Retry 15m/1h/4h (CHANGELOG). Dead-letter in `src/server/jobs/queue.ts`. Redacted `/api/diagnostics` + `diagnostics-card.tsx` | Tick these, and keep the staleness alert. |
| C2.3 #163 / E15 #239 | Undo for a batch | `src/app/api/import/batch/[id]/route.ts`, `group/[groupId]` | Tick it. |
| C4.2 #169 / E13 #237 | Quiet hours, rollover | `src/lib/quiet-hours.ts`. Budgets carry over (CHANGELOG, `api/budgets/period`) | Tick these, and keep the visual rollover explanation. |
| L4 #204 | First slice "tax reserve target for self-employed income" | Business mode: VAT estimate, reserve and accountant export (CHANGELOG 0.8.0, `src/app/business`) | New first slice (RSU vesting). |
| L5 #205 | "Joint, separate and hybrid money model"; "who paid" | `MONEY_STYLES = joint/mixed/separate` (`src/lib/household.ts:21`). Split and settle with people (`/api/transactions/settle`, `settle-ledger.tsx`). Budget per member, "who spent" tile | Rewrite L5 around what is missing (§5). |
| L13 #213 | First slice "3 checks for the student stage"; life-stage mode | 17 stages with checklists and links in `src/lib/life-stages.ts`, `/life`, `/journey`, `src/lib/stage-detect.ts` | Rewrite L13 as "stage-aware home + next 3 actions". |
| L11 #211 | First slice "beneficiary review checklist" | `life-stages.ts` estate stage: will, beneficiaries, "where everything is", digital accounts. The divorce stage also has beneficiaries | New first slice (cost range for LTC). |
| L8 #208 | Crypto, foreign broker | `crypto` and `ibkr` providers in `BANK_PROVIDERS` | Tick them. |
| E6 #230 | 90/85 coverage | Enforced in #265 | Tick it. Mutation is at 76.86 vs 80. |
| LIFE-STAGES.md:110 | "Divorce and single-parent financial reset: Missing" | `life-stages.ts:275` divorce checklist with child-support links | Mark it "Partial". The gap register is stale in other rows too (child savings has a learn/tips entry, and the parents stage exists). |

### 4.2 Closed issues: is the work present?
- #186 GF-01 -> PR #251, #196 GF-11 -> PR #253, #197 GF-12 -> PR #252, #243 GF-21 -> PR #249: all merged on main. Note that the local branch `fix/strix-findings` does not have them yet (`tests/i18n.test.ts` there has no placeholder test). Rebase on main.
- #126 Wise -> PR #127, `wise` provider present. #78 -> PR #79. #69 -> PR #71.
- #86 was closed with no PR. The fix is present: `src/components/home/pip-life.tsx:75` uses `e.key?.length`.
- #75 was closed with no PR. A probable fix is commit cce7fc71 ("clear stale securities holdings"). There is no linked test; add a regression test link to the issue.
- No closed issue was found whose work is missing.

---

## 5. Gaps in household-structure coverage

What exists: the product is ahead of the roadmap here. `src/lib/household.ts` has roles `me, partner, child, roommate, exPartner, parent, sibling`, money styles `joint/mixed/separate`, and events `wedding, movedIn, divorce, newChild, caringParent, loss`. `life-stages.ts` has couple, divorce, parents and estate checklists. Per-member budgets, "who spent" and split/settle exist.

The roadmap covers household structure in **one bullet**: L5 "Family insurance review and divorce or single-parent checklist", plus LIFE-STAGES gap rows "Rent, roommates", "Divorce and single-parent reset", "prenup document". The roadmap never references `household.ts`.

| Structure | What the roadmap lacks | Suggested item |
|---|---|---|
| **Married couples** | Asset ownership share (50/50 or other) on property, mortgage and accounts; per-member private accounts inside a shared workspace (L5 says this in its done-when but has no build bullet); joint tax filing/credit points for spouses (C6.1 tax profile is per person) | L5: "ownership % on assets and liabilities", "private account visibility per member". C6.1: "household tax profile with 2 earners". |
| **Unmarried couples (common-law partners)** | Rights differ from married couples: pension survivor beneficiary needs an explicit nomination, inheritance needs proof or a will, there is no automatic joint ownership, and a cohabitation agreement matters | L11: "beneficiary check flags an unmarried partner not named". L5: "cohabitation agreement entry in the vault (L12)", source brief GF. |
| **Divorcing / separated (not yet divorced)** | Property balancing and pension splitting (by court order), freezing or splitting joint accounts and cards, joint mortgage refinance, temporary support. **Data separation**: revoke an ex-partner's access, split one workspace into two, export "my" data. Today `exPartner` is only a role label | New epic **L15 "Household transitions"**. Child: "split workspace / revoke member / export my share" under E2 + E4 (security and data-loss risk). |
| **Divorced** | Child support and alimony as **recurring obligations**, both paid and received; National Insurance support-collection path; credit points for divorced parents; beneficiary updates (in the checklist, but not tracked as done) | L15: "support obligations in recurring/planned with direction", "credit points by custody status" (C6.1 dependency). |
| **Blended families** | Stepchildren, support flowing in and out at the same time, per-child cost allocation across households, estate with children from a previous marriage, different money styles per sub-unit | L15: "per-child cost centre", "member belongs to more than one household". L11: "estate checklist for blended families". |
| **Single parents** | Single-parent family benefits and credit points, support advance via National Insurance, childcare subsidy, emergency-fund sizing for one income. L1/L5 assume 2 parents | L1/L10: single-parent rights brief (new GF). L9: "one-income resilience" scenario. |
| **Shared custody** | Splitting child expenses between two homes by an agreed %, a reimbursement ledger with the other parent (extend the existing settle ledger to a non-member), who receives the child allowance, who claims credit points | L15: "custody expense split + settle with an external party". |
| **Roommates / non-romantic partners** | Shared bills split by rule (rent, utilities, arnona), deposit tracking, moving-out settlement, strict privacy between members. The gap register says "Deepen" with no epic body bullet | L2 or L15: "roommate mode: shared bills only, no visibility of personal accounts", "move-out settlement". |
| **Adult children supporting parents** | Managing a parent's money under a durable power of attorney (a separate workspace with a guardian role), sibling cost-sharing ledger, parent's rights (old-age pension, income supplement, LTC allowance), tax relief for supporting a relative in care, dependent who is not a user. Today there is only the `parents` checklist and the `caringParent` event | L11 child: "guardian workspace for a parent". L15: "sibling cost split" (reuse settle). L10/C6.3: parent rights brief. |
| Also missing | Widowed (survivor pensions, `loss` stage exists but no epic), multigenerational household, olim/new immigrants (only "aliyah" in C7.2), same-sex couples registered abroad (rights recognition) | Add rows to LIFE-STAGES gap register. |

**Structural recommendations:**
1. Add **one new epic L15 "Household structures and transitions"** (P1, v1.5). Its children: workspace split and member revoke (security), support and custody obligations, external-party settle, per-child cost centre, ownership %. Start file: `src/lib/household.ts`. Test: `tests/household*.test.ts`. First slice: "support payment as a recurring obligation with direction".
2. Make `src/lib/household.ts` roles and `src/lib/life-stages.ts` stages the roadmap's taxonomy (LIFE-STAGES.md currently invents a separate 12-stage list).
3. Add source-brief GF tasks for: single-parent rights, child support collection, pension splitting on divorce, unmarried partner rights, and power of attorney for a parent.
4. Every household epic gets a privacy done-condition: "a member never sees another member's private account unless shared". This matters most for divorcing and roommate households.

---

## Fix order (smallest first)
1. Add the 45 missing issues to the Project and enable auto-add.
2. Add size/priority labels to #187-195.
3. Add C4.3 and C6.3 to the release lanes.
4. Fix the counts in ROADMAP.md (18 -> 24, starter-issue target, 4 vs 6 milestones, 8 vs 9 views) and the version (1.1.2).
5. Close #157. Merge-close #163, #164, #180, #181, #182, #185 and #210 per §1.
6. Strip the leaked text from the 10 bodies (§2.7).
7. Break the L4<->L8 cycle and fix the 8 lane inversions.
8. Add Start/Test/3-done to the L and E epics. Create sub-issues for each first slice.
9. Add the source-brief GF tasks and L15.
