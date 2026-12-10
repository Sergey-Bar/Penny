#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..", "..");
const repo = process.env.PENNY_ISSUE_REPO || "Sergey-Bar/Penny";
const planPath = resolve(root, "docs/roadmap/PLAN-2027.md");
const registerPath = resolve(root, "docs/roadmap/issues-2027.json");
const bodiesDir = resolve(root, "docs/roadmap/issues");
const manifestPath = resolve(root, "docs/roadmap/issues-2027-manifest.json");
const argv = process.argv.slice(2);

const flag = (name) => argv.includes(name);
const option = (name, fallback) => {
  const index = argv.indexOf(name);
  return index >= 0 && argv[index + 1] ? argv[index + 1] : fallback;
};

const FENCE = "```";

const TITLE_OVERRIDES = {
  "DI-01": "Build the data-integrity scenario matrix",
};

const DUPLICATES = {
  "BE-05": ["API-06"],
  "CF-28": ["OPS-12"],
  "CF-29": ["REL-01"],
  "CF-30": ["P-36"],
  "CF-27": ["DI-01"],
  "CF-25": ["CALC-01", "WEB-01"],
  "CF-26": ["AI-09", "MCP-01"],
  "CF-19": [
    "HH-11",
    "HH-12",
    "HH-13",
    "HH-14",
    "HH-15",
    "HH-16",
    "HH-17",
    "HH-18",
    "HH-19",
    "HH-20",
  ],
  "CF-16": ["BOOK-01"],
  "CF-17": ["RIGHTS-09"],
  "CF-18": ["RES-01", "RIGHTS-10"],
  "CF-14": ["DOM-13"],
  "CF-13": ["DOM-13", "RIGHTS-02"],
  "CF-04": ["P-01"],
  "CF-21": ["MC-01"],
  "CF-22": ["DOM-06", "BOOK-01"],
  "CF-15": ["RIGHTS-01", "RIGHTS-14"],
  "P-35": ["AI-03"],
  "P-34": ["SEC-02"],
  "P-33": ["PLAT-06"],
};

const PHASES = {
  0: {
    milestone: "v2.0",
    theme: "Trusted baseline",
    goal: "Stop planning on an unproven base.",
    exit: "v2.0.0 is tagged, installed on clean Windows, macOS, Linux/Docker and desktop, restored from backup and measured. The baseline scorecard is committed. No open P0/P1 release blocker without an owner and an expiry.",
  },
  1: {
    milestone: "v2.1",
    theme: "No wrong numbers",
    goal: "Make correctness and evidence non-negotiable.",
    exit: "0 P0/P1 money defects; the integrity scenario matrix and aggregate consistency are green; the evidence contract is used by every insight; the completeness score ships; export, wipe and restore are proven; security findings are closed or accepted with an owner and expiry; housekeeping and code-health gates are green; no net new junk.",
  },
  2: {
    milestone: "v2.2",
    theme: "Every source, every shekel",
    goal: "A household can get its money in from any realistic source, and a failure is visible before the numbers lie.",
    exit: "Every supported source has a health state, a fixture, a failure fixture and a fallback; staleness is visible in the product; the import corpus covers every documented format; data can move in without a cloud account.",
  },
  3: {
    milestone: "v2.3",
    theme: "Ten seconds",
    goal: "The daily habit is calm, fast, accessible and mobile.",
    exit: "A household answers 'how much is free until payday?' in under 10 seconds on phone and desktop; a keyboard-only user completes the core loop; 0 serious/critical axe findings; performance and bundle budgets are green; the provider and MCP matrix passes; install and recovery pass on a clean machine.",
  },
  4: {
    milestone: "v2.4",
    theme: "The Israeli brain",
    goal: "Close the Israeli depth gaps that global apps cannot copy.",
    exit: "Every domain cockpit is reproducible from stored facts; every parameter has a source and a year; no advice language; the official-source review is signed; every calculator has a golden test; every right has an official source and a deadline; bookkeeping exports reconcile.",
  },
  5: {
    milestone: "v3.0",
    theme: "Whole household",
    goal: "Make Penny the household's memory, not only its dashboard.",
    exit: "A household can start at any stage, see the full picture, take one safe next step and find the proof; the privacy invariant is tested; every person status has a financial path; every partner can connect their own cards with private/shared/joint visibility; estate and transition flows are recoverable.",
  },
  6: {
    milestone: "v3.1",
    theme: "Trusted by households",
    goal: "Prove the product in the market and make it sustainable without breaking the trust model.",
    exit: "External evidence is published; the support SLA is met for a sustained release cycle; install and rollback pass on clean machines; the community path produces merged contributions; the trust page is live; the parity register is current; every release has a signed code-review record.",
  },
};

const BASE = {
  job: "A household gets one correct, current and explainable answer for this part of its money, with a visible fallback when data is missing.",
  modules:
    "Locate the owning module under `src/server/` or `src/lib/`, its route or UI entry point under `src/app/`, and the nearest test suite. Change the smallest surface that closes the gap.",
  why: "A partial picture or a silent default erodes trust faster than a missing screen.",
  data: "Reuse the existing tables and views. If a new table or column is required, it ships with a migration test, foreign-key coverage, export, wipe, restore and retention notes.",
  integrity:
    "The change must not double count, drop a pending row, treat a refund as income, pair an unrelated transfer, overwrite a newer balance or lose the original currency amount.",
  security:
    "Every new route needs an authz entry and a test. Credentials never leave the local secret store and are redacted from logs, AI payloads and support bundles.",
  tests: ["npm run qa:all"],
};

const AREA = {
  MC: {
    label: "area:money",
    job: "A household sees the same correct total on every screen, in the right currency and month.",
    why: "Silent wrong totals erode trust faster than any missing feature.",
    modules:
      "Start in the money helpers, normalized views and aggregate queries; every screen total must read the same contract.",
    integrity:
      "FX, sign, refund, split, business share, pairing, date boundary and rounding follow one contract. A missing rate is `no_rate`, never face-value shekels.",
    tests: [
      "npm run test:money",
      "npm run test:integrity",
      "npm run test:aggregate",
      "npm run test:fx",
    ],
  },
  IN: {
    label: "area:import",
    job: "A household can bring its money in from a bank, card, file, email, SMS or wallet and see what failed.",
    why: "If money cannot get in, the product is not the household's source of truth.",
    modules:
      "Start in the import and connection adapters, their presets, fixtures and the provider health path.",
    integrity:
      "Re-import, overlapping files, manual plus sync, pending plus actual and duplicate sync must each resolve once, with confidence and undo.",
    tests: ["npm run test:import", "npm run test:jobs", "npm run test:providers"],
  },
  DB: {
    label: "area:database",
    job: "A household can export, wipe, restore and upgrade without losing or exposing a row.",
    why: "A database that cannot be recovered is a trust incident, not a bug.",
    modules:
      "Start in the migration runner, schema, backup and restore scripts, and the encryption path.",
    data: "Every new table or column ships with a migration test, foreign-key check, export, wipe, restore and retention note. Applied migrations are never renumbered.",
    integrity:
      "A restored backup reproduces the same totals as the source. A migration keeps row counts, foreign keys and totals intact.",
    tests: ["npm run test:db-encryption", "npm run restore:drill", "npm run check:migrations"],
  },
  SEC: {
    label: "area:security",
    job: "A household's data stays on its machine and a member never sees another profile's private account or credential.",
    why: "One leak or one credential in a log is a product-ending incident.",
    modules:
      "Start in auth, authz, session, secret storage, redaction and the route policy fixture. Do not put vulnerability detail in a public issue.",
    security:
      "Authz matrix for every route; secrets in the OS keychain only; redaction in logs, AI payloads and support bundles; remote access fails closed.",
    tests: ["npm run test:security", "npm run security:gate", "npm run test:2fa"],
  },
  API: {
    label: "area:api",
    job: "Every screen and integration gets one predictable contract, one error envelope and no undeclared route.",
    why: "A second API truth is how totals and permissions drift.",
    modules:
      "Start in the route handlers, validation wrapper, error envelope, OpenAPI generation and contract tests.",
    security: "Every route has a declared authz entry and a rate and body budget.",
    tests: ["npm run test:contract", "npm run check:openapi", "npm run check:openapi:break"],
  },
  UX: {
    label: "area:ux",
    job: "A household reaches one answer in under ten seconds, on the device it already uses.",
    why: "Many cards and few decisions is the same failure as no data.",
    modules:
      "Start in the route, the shared state components, the design tokens and the navigation graph.",
    security: "Private accounts and credentials carry a visible privacy state on every surface.",
    tests: ["npm run test:navigation", "npm run test:search-tasks", "npm run test:components"],
  },
  A11Y: {
    label: "area:a11y",
    job: "A keyboard, screen-reader or zoomed user completes the core loop without help.",
    why: "An inaccessible core loop is not releasable.",
    modules:
      "Start in the shared components, focus order, live regions, contrast tokens and the axe suite.",
    tests: ["npm run test:a11y", "npm run test:components"],
  },
  PLAT: {
    label: "area:platform",
    job: "Penny installs, updates and works offline on the phone, desktop and browser the household already has.",
    why: "A product that cannot install or update is not a product.",
    modules:
      "Start in the PWA, desktop shell, service worker, install scripts and the real-device matrix.",
    tests: ["npm run qa:install", "npm run test:upgrade-v2", "npm run test:ops"],
  },
  AI: {
    label: "area:ai",
    job: "Pip answers from evidence, falls back deterministically and never invents a number.",
    why: "A fluent wrong answer is worse than no answer.",
    modules:
      "Start in the provider registry, adapter, prompt assembly, verifier, evidence contract and kill switch.",
    security:
      "Local by default, cloud opt-in, minimize data, redact names and amounts for non-local providers, no training on household data, timeout, retry, fallback and a cost budget.",
    tests: ["npm run test:pip", "npm run test:intelligence", "npm run test:ai-providers"],
  },
  DOM: {
    label: "area:domain",
    job: "A household can plan tax, pension, housing, insurance, car and debt without advice, from stored facts.",
    why: "Israeli depth is the differentiator global apps cannot copy quickly.",
    modules:
      "Start in the domain engine, its calculator, its source register and the domain cockpit.",
    data: "Every parameter has a publisher, URL, year, checked date and named annual reviewer. Every calculator has a formula, a golden test and a no-advice label.",
    security: "No advice, no recommendation, no filing and no representation in copy or output.",
    tests: ["npm run test:calculators", "npm run test:domain", "npm run test:i18n"],
  },
  HH: {
    label: "area:household",
    job: "Each partner has a profile, connects their own cards and sees only what is shared with them.",
    why: "A household is not one login, and a private account is not negotiable.",
    modules:
      "Start in profiles, roles, credential ownership, account visibility, share consent and the privacy guards.",
    security:
      "A member never sees another profile's private account or credential. Sharing is explicit, auditable and revocable.",
    integrity:
      "A joint account or shared card is counted once. A workspace split and a member removal reproduce the same totals for the remaining household.",
    tests: ["npm run test:household", "npm run test:credentials", "npm run test:privacy"],
  },
  OPS: {
    label: "area:operations",
    job: "A household installs, configures, updates, diagnoses, backs up, restores and uninstalls with a guided path.",
    why: "Adoption dies when operations need an expert.",
    modules:
      "Start in installers, service control, settings, diagnostics, backup and restore runbooks.",
    tests: ["npm run qa:install", "npm run test:ops", "npm run restore:drill"],
  },
  DOC: {
    label: "documentation",
    job: "A new contributor or household finds one current, sourced and reproducible answer.",
    why: "Duplicate or stale docs are a second truth.",
    modules: "Start in `docs/`, the contributor guides, ADRs and generated references.",
    tests: ["npm run check:release", "npm run check:anonymity"],
  },
  MKT: {
    label: "area:market",
    job: "A household can trust the published claim because the method and limits are visible.",
    why: "Engineering 10/10 is not market 10/10.",
    modules:
      "Start in the trust page, beta and usability plan, pen-test scope and support process.",
    tests: ["manual evidence only; no automated gate replaces external evidence"],
  },
  DI: {
    label: "area:data-integrity",
    job: "Every shekel is counted once, in the right month, currency and account.",
    why: "No downstream total is trustworthy without a scenario matrix.",
    modules:
      "Start in `src/server/integrity`, the fixture corpus and the money and aggregate views.",
    integrity: "The 15 invariants and 30 scenarios in roadmap 4A.7 are the contract.",
    tests: [
      "npm run test:integrity",
      "npm run test:dedupe",
      "npm run test:pairing",
      "npm run test:reconcile",
    ],
  },
  CALC: {
    label: "area:calculators",
    job: "A household can run any calculator in the catalogue, in the app and on the public site, with a source and no upload.",
    why: "One tested catalogue is the exposure layer without a data cost.",
    modules:
      "Start in the calculator catalogue, pure formulas, golden tests and the shared app and website surface.",
    data: "Each calculator has a formula, an official source or explicit assumption, a golden test and a no-advice label.",
    tests: ["npm run test:calculators", "npm run test:public-calculators"],
  },
  PS: {
    label: "area:person-status",
    job: "Every person status in Israel finds a financial profile and a calculator path, not a legal-rights path.",
    why: "A status without a financial path is a household with no product.",
    modules:
      "Start in onboarding, the person-status taxonomy, the calculator catalogue and official links.",
    tests: ["npm run test:household", "npm run test:calculators"],
  },
  MCP: {
    label: "area:mcp",
    job: "A household can plug a read-only external connector into Penny and expose Penny's data to an approved assistant.",
    why: "Interoperability without write risk is the promise.",
    modules:
      "Start in the MCP client, the Penny MCP server, scopes, consent, the audit path and the tool mapping.",
    security:
      "Read-only by default, scoped token, no token in logs, every write behind a flag, approval, audit and undo.",
    tests: ["npm run test:mcp", "npm run test:security"],
  },
  WEB: {
    label: "area:web",
    job: "Every calculator is usable on the public site without install, login or uploading household data.",
    why: "The public surface is the exposure layer and must never weaken trust.",
    modules:
      "Start in `website/`, the shared calculator catalogue, structured data, sitemap and accessibility.",
    security: "Client-side by default, no household data upload, no analytics by default.",
    tests: ["npm run site:build", "npm run test:public-calculators"],
  },
  BOOK: {
    label: "area:bookkeeping",
    job: "A salaried or self-employed household keeps a ledger, invoices, receipts, VAT and a tax reserve, and exports to an accountant.",
    why: "Bookkeeping without filing is the line the product can hold.",
    modules:
      "Start in the ledger, invoice and receipt models, VAT logic, tax reserve and the accountant export.",
    data: "Every ledger row reconciles to a bank, card or manual source. Export and wipe cover every new table.",
    security: "No filing, no audit opinion, no representation.",
    tests: ["npm run test:bookkeeping", "npm run test:vat", "npm run test:payslip"],
  },
  REL: {
    label: "area:release",
    job: "Every version ships through one gate, one two-reviewer code review and one tested rollback path.",
    why: "A release without a review record is not releasable.",
    modules:
      "Start in the release workflow, `check:release`, the review rubric, the SBOM and the signed tag.",
    tests: ["npm run check:release", "npm run qa:install"],
  },
  COMP: {
    label: "area:competitive",
    job: "The team knows which table-stakes jobs are shipped or deferred, without naming a competitor in the product.",
    why: "Parity without copying and without a second truth.",
    modules:
      "Start in the neutral internal parity register; never add a competitor name to the plan, product, UI, docs or marketing.",
    tests: ["npm run check:anonymity"],
  },
  RES: {
    label: "area:reserve",
    job: "A reservist sees the financial impact of reserve duty: pay, grants, lost income, tax, pension and a cash-flow gap.",
    why: "The financial side is in scope; legal rights and advocacy are not.",
    modules:
      "Start in the reserve-duty calculator, the cash-flow calendar, the document list and official links.",
    security:
      "Financial entitlements only. No legal rights, eligibility claims, appeals or representation.",
    tests: ["npm run test:calculators", "npm run test:rights"],
  },
  RIGHTS: {
    label: "area:rights",
    job: "A household sees a right with direct monetary value, its official source, a signal, a calculator and a deadline.",
    why: "Rights without a source and a deadline are content, not a product.",
    modules:
      "Start in the rights catalogue, the eligibility signal engine, the documents list and the no-advice copy.",
    security:
      "No determination, no appeals, no representation. Show 'possible, check with the official source'.",
    tests: ["npm run test:rights", "npm run test:calculators"],
  },
  HK: {
    label: "area:housekeeping",
    job: "A contributor finds no dead code, unused dependency, stale doc or generated junk in the way.",
    why: "Junk compounds release over release.",
    modules: "Start in the file map, `knip`, dependency and asset audits, docs and CI hygiene.",
    tests: ["npm run knip", "npm run check:release"],
  },
  ARCH: {
    label: "area:architecture",
    job: "A contributor can change one domain without breaking another or creating a cycle.",
    why: "Boundaries and failure isolation decide whether the product survives its own growth.",
    modules:
      "Start in the module map, dependency direction, contracts at the edge and failure isolation.",
    tests: ["npm run typecheck", "npm run lint", "npm run knip"],
  },
  BE: {
    label: "area:backend",
    job: "Every mutation is validated once, idempotent on retry and observable when it fails.",
    why: "A partial write or a duplicate retry is a money bug.",
    modules:
      "Start in the route wrapper, validation, idempotency keys, job contract and graceful shutdown.",
    security: "Authz and rate limits on every route.",
    tests: ["npm run test:contract", "npm run test:security", "npm run test:jobs"],
  },
  FE: {
    label: "area:frontend",
    job: "Every screen has one state pattern, one design system and no duplicate surface.",
    why: "State drift and duplicate pages are how users lose the answer.",
    modules:
      "Start in the shared state components, data fetching, error boundaries, tokens and performance budgets.",
    tests: ["npm run test:components", "npm run test:a11y", "npm run visual"],
  },
  CF: {
    label: "area:coverage",
    job: "A household can see every dollar it actually uses, from cash and wallets to pension, property and debt.",
    why: "Coverage is the difference between a demo and the real picture.",
    modules:
      "Start in the source registry, the domain model, the fixture corpus and the visible fallback.",
    integrity:
      "A new source never double counts an existing one. An older balance never overwrites a newer one.",
    tests: ["npm run test:sources", "npm run test:providers", "npm run test:import"],
  },
  P: {
    label: "area:parity",
    job: "A household gets the table-stakes job from the reference workflow, implemented independently and tested.",
    why: "Parity is measured by the household job, not by a copied screen.",
    modules:
      "Start in the existing feature closest to the job, its data model and tests. Never copy code, copy, assets or layouts.",
    tests: ["npm run qa:all", "npm run test:components"],
  },
};

function profile(id) {
  const prefix = id.replace(/-\d+$/, "");
  return { ...BASE, ...(AREA[prefix] || {}) };
}

function parsePlan() {
  const md = readFileSync(planPath, "utf8");
  const lines = md.split(/\r?\n/);
  let section = "";
  const rows = [];
  for (const line of lines) {
    const sec = line.match(/^### (10\.[^\n]*)/);
    if (sec) section = sec[1].trim();
    if (!line.startsWith("|")) continue;
    const cells = line
      .split("|")
      .slice(1, -1)
      .map((cell) => cell.trim());
    if (cells.length !== 6) continue;
    const [id, title, baseline, closure, phaseRaw, priority] = cells;
    if (!/^[A-Z][A-Z0-9]*-\d{2}$/.test(id)) continue;
    if (/^-+$/.test(title)) continue;
    if (baseline === "Out" || phaseRaw === "-") {
      rows.push({ id, title, baseline, closure, phaseRaw, priority, outOfScope: true });
      continue;
    }
    const numbers = [...new Set((phaseRaw.match(/\d/g) || []).map(Number))];
    const phase = numbers.length ? Math.min(...numbers) : 1;
    const cleanTitle = TITLE_OVERRIDES[id] || title.replace(/\.$/, "");
    rows.push({
      id,
      title: baseline === "Closed" ? `Verify: ${cleanTitle}` : cleanTitle,
      baseline,
      closure,
      phaseRaw,
      priority,
      phase,
      outOfScope: false,
      section: section || "4A.20 parity register",
    });
  }
  return rows;
}

function sizeFor(row) {
  if (row.baseline === "Closed") return "S";
  if (row.phase === 0) return "S";
  if (/^(DI|CALC|PS|REL|COMP|BOOK|WEB|RES)-/.test(row.id)) return "L";
  if (row.priority === "P0" && row.closure.length > 120) return "L";
  if (row.closure.length <= 70) return "S";
  if (row.closure.length <= 160) return "M";
  return "L";
}

function buildRegister() {
  const rows = parsePlan();
  const issues = rows
    .filter((row) => !row.outOfScope)
    .map((row) => {
      const duplicateOf = DUPLICATES[row.id] || [];
      return {
        ...row,
        area: profile(row.id).label,
        size: sizeFor(row),
        milestone: PHASES[row.phase].milestone,
        duplicateOf,
        status: duplicateOf.length ? "duplicate" : "active",
      };
    })
    .sort((a, b) => {
      const p = a.priority.localeCompare(b.priority);
      if (p !== 0) return p;
      if (a.phase !== b.phase) return a.phase - b.phase;
      return a.id.localeCompare(b.id, "en");
    });
  const ids = new Set(issues.map((issue) => issue.id));
  for (const [id, canonicals] of Object.entries(DUPLICATES)) {
    if (!ids.has(id)) throw new Error(`duplicate map references missing issue ${id}`);
    for (const canonical of canonicals) {
      if (canonical === id) throw new Error(`${id} cannot be a duplicate of itself`);
      if (!ids.has(canonical)) throw new Error(`${id} duplicates missing issue ${canonical}`);
    }
  }
  const outOfScope = rows.filter((row) => row.outOfScope);
  const counts = {
    total: issues.length,
    outOfScope: outOfScope.length,
    byPriority: {},
    byPhase: {},
  };
  for (const issue of issues) {
    counts.byPriority[issue.priority] = (counts.byPriority[issue.priority] || 0) + 1;
    counts.byPhase[issue.phase] = (counts.byPhase[issue.phase] || 0) + 1;
  }
  const register = {
    schema: 1,
    release: "2027",
    plan: "docs/roadmap/PLAN-2027.md",
    generatedAt: new Date().toISOString(),
    repo,
    counts,
    phases: PHASES,
    issues,
    outOfScope,
  };
  writeFileSync(registerPath, `${JSON.stringify(register, null, 2)}\n`);
  console.log(
    `issues:register: ${issues.length} issues (${Object.entries(counts.byPriority)
      .map(([k, v]) => `${k}=${v}`)
      .join(", ")}), ${outOfScope.length} out-of-scope records`,
  );
}

function issueLabels(issue) {
  const set = new Set([
    "roadmap",
    `roadmap:${issue.id}`,
    "type:task",
    issue.area,
    `priority:${issue.priority}`,
    `phase:${issue.phase}`,
    `size:${issue.size}`,
  ]);
  if (issue.id.startsWith("SEC")) {
    set.add("security");
    set.add("type:security");
  }
  if (issue.id.startsWith("DOC")) set.add("documentation");
  if (issue.id.startsWith("A11Y")) set.add("accessibility");
  if (/fixture|sample|import corpus|real .* data/i.test(issue.closure)) set.add("needs:data");
  if (
    /\b(UI|UX|screen|page|layout|component|mobile|responsive|onboarding|visual)\b/i.test(
      issue.closure,
    ) ||
    /^(UX|PLAT)-/.test(issue.id)
  )
    set.add("needs:design");
  if (
    /\b(source|tax|National Insurance|pension|rights|insurance|parameter|form)\b/i.test(
      issue.closure,
    ) ||
    /^(RIGHTS|DOM)-/.test(issue.id)
  )
    set.add("needs:source");
  if (/Hebrew|copy|translation/i.test(issue.closure)) set.add("needs:hebrew");
  if (/credential|privacy|profile|visibility/i.test(issue.closure)) set.add("privacy");
  if (
    /israel|National Insurance|tax|pension|rights|arnona|mortgage|reserve|aliyah/i.test(issue.title)
  )
    set.add("israel");
  if (issue.size === "S" && issue.priority !== "P0") set.add("help wanted");
  if (issue.size === "S" && (issue.baseline === "Closed" || /^(DOC|HK)-/.test(issue.id)))
    set.add("good first issue");
  return [...set];
}

function integrityScenarios(id) {
  if (/^(MC|DI|CF-21)/.test(id))
    return "duplicate sync, re-import, refund, chargeback, split, business share, FX change, pending plus actual, deleted row, restored backup";
  if (/^(IN|CF)/.test(id))
    return "duplicate sync, overlapping files, manual plus sync, pending plus actual, stale balance, closed account, restored backup";
  if (/^HH/.test(id))
    return "joint account, shared card, private account, member removal, workspace split, restored backup";
  return "duplicate sync, re-import, pending plus actual, refund, deleted row, restored backup";
}

function renderTestPlan(issue) {
  const ui =
    /^(UX|A11Y|PLAT|FE|HH|P|WEB|CALC|RES)-/.test(issue.id) ||
    /UI|screen|page|component|copy|mobile|accessib|design/i.test(issue.closure);
  const schema =
    /migration|table|column|schema|database|export|wipe|restore/i.test(issue.closure) ||
    /^(DB|BE|HH)-/.test(issue.id);
  const security =
    /auth|credential|secret|privacy|profile|visibility|remote/i.test(issue.closure) ||
    /^(SEC|MCP)-/.test(issue.id);
  return [
    `- **Unit:** pure logic named in the closure, with empty, zero, negative, boundary-date and multi-currency cases where applicable.`,
    `- **Integration:** ${/route|API/i.test(issue.closure) || /^(API|BE)-/.test(issue.id) ? "the route, authz entry, DB and provider mock for this change" : "the DB or job boundary this change touches, or an explanation why none applies"}.`,
    `- **E2E:** the household job above, including the empty, stale and error states.`,
    ui
      ? `- **Visual:** Hebrew, English and Russian, light and dark, mobile and desktop for every changed screen.`
      : `- **Visual:** not applicable unless the change alters a rendered surface; state why in the PR.`,
    ui
      ? `- **Accessibility:** keyboard-only path, axe, focus order, live region and 200% zoom for the changed flow.`
      : `- **Accessibility:** not applicable unless the change adds or edits a control; state why in the PR.`,
    `- **Performance:** the route or import budget at 36k rows, and the 100k-row limit where data volume changes; bundle delta when UI changes.`,
    `- **Data integrity:** ${integrityScenarios(issue.id)}.`,
    schema
      ? `- **Migration and restore:** backup, migration, foreign-key check, rollback or forward-fix, and the same totals after restore.`
      : `- **Migration and restore:** no schema change expected; if one appears, the migration, export, wipe and restore tests are mandatory.`,
    `- **i18n:** every key, plural, date, currency, RTL and fallback in he/en/ru.`,
    `- **Security:** ${security ? "authz, profile isolation, secret redaction and rate limit for the changed route or export" : "authz and redaction on any touched route; otherwise state why none applies"}.`,
    `- **Manual:** the exact reviewer steps with expected result and one negative case.`,
  ].join("\n");
}

function renderPrompt(issue) {
  const a = profile(issue.id);
  return [
    `You are implementing ${issue.id} in the Penny repository.`,
    "",
    `Repository: ${repo} (local checkout root)`,
    "Read first: ROADMAP.md, docs/roadmap/PLAN-2027.md, the phase epic, the owning module and its tests",
    `Goal: ${issue.closure}`,
    `User job: ${a.job}`,
    `Current behavior: ${issue.title} (baseline: ${issue.baseline}).`,
    `Desired behavior: ${issue.closure}`,
    `Scope: ${issue.closure}`,
    "Non-goals: money movement, custody, advice, filing; no new unowned surface",
    `Data model: ${a.data}`,
    `Data integrity: ${a.integrity}`,
    `Security and privacy: ${a.security}`,
    "Failure modes: empty, stale, missing, duplicate, provider down, timeout, rate limit, partial write, retry and idempotency. Each state has visible copy and a deterministic fallback.",
    "Implementation steps:",
    "1. Reproduce the gap with a failing test, fixture or seed before changing behavior.",
    `2. ${a.modules}`,
    "3. Keep a non-trivial change behind a feature flag or an additive gate.",
    "4. Update user copy in he/en/ru and the docs where behavior changes.",
    "5. Attach evidence: command, output, row counts, duration and seed.",
    "Acceptance criteria:",
    `- ${issue.closure} is true on the release commit.`,
    "- The regression test fails before the change and passes after.",
    "- npm run qa:all passes and no existing gate or test is weakened.",
    "Tests:",
    "- Unit, integration, E2E, visual and accessibility where applicable.",
    `- Data integrity: ${integrityScenarios(issue.id)}.`,
    "- Migration and restore if the schema changes.",
    "Commands:",
    "- npm run qa:all",
    "- npm run test",
    "Do not:",
    "- Add a dependency without approval.",
    "- Weaken an existing test or gate.",
    "- Add a new surface without a removal candidate.",
    "- Use real bank data, secrets, competitor names or advice language.",
    "Output:",
    "- A focused PR with tests, docs and evidence.",
    "- A short summary of changed files, risks and rollback.",
  ].join("\n");
}

function renderIssueBody(issue, epicNumber) {
  const a = profile(issue.id);
  const labels = issueLabels(issue);
  return [
    `<!-- roadmap-key: ${issue.id} -->`,
    `# [${issue.id}] ${issue.title}`,
    "",
    `**Phase:** ${issue.phase} (${PHASES[issue.phase].milestone}) · **Priority:** ${issue.priority} · **Size:** ${issue.size} · **Baseline:** ${issue.baseline}`,
    `**Parent epic:** ${epicNumber ? `#${epicNumber}` : `Phase ${issue.phase} epic`} · **Roadmap section:** ${issue.section}`,
    "",
    ...(issue.duplicateOf?.length
      ? [
          `> **Duplicate register row.** Canonical work is tracked in ${issue.duplicateOf
            .map((id) => `**${id}**`)
            .join(
              ", ",
            )}. Do not implement this row separately; close it only when the canonical work is green. It is kept for the roadmap gap mapping and history.`,
          "",
        ]
      : []),
    "## Context",
    `The 2027 roadmap records gap **${issue.id}** as **${issue.baseline}**: ${issue.title}. The required closure is: ${issue.closure}.`,
    "",
    a.why,
    "",
    "## User job",
    a.job,
    "",
    "## Scope",
    `**In scope:** ${issue.closure}.`,
    "",
    "**Out of scope:** money movement, custody, trading, tax filing, bookkeeping filing, legal advice, representation and any surface that needs a licence to be useful.",
    "",
    "**Not being built:** a second API layer, a hosted multi-tenant service, native mobile before the PWA gate, or a new surface without a removal candidate.",
    "",
    "## Data model",
    a.data,
    "",
    "## Security and privacy",
    a.security,
    "",
    "## Data integrity",
    a.integrity,
    "",
    "## Failure modes",
    "Empty, stale, missing, duplicate, provider down, timeout, rate limit, partial write, retry and idempotency. Every state has visible copy and a deterministic fallback; an ambiguous duplicate goes to review, never a silent drop.",
    "",
    "## Implementation guide",
    `1. Read the phase epic, the roadmap section and the owning module before editing.`,
    `2. ${a.modules}`,
    "3. Write or extend the failing test or fixture first.",
    "4. Keep the change atomic and behind a flag or additive gate when the blast radius is not trivial.",
    "5. Update copy in `he.json`, `en.json` and `ru.json`, and the docs where behavior changes.",
    "6. Run the gates listed below and attach evidence to the PR.",
    "",
    "## Full prompt",
    "",
    `${FENCE}text`,
    renderPrompt(issue),
    FENCE,
    "",
    "## Acceptance criteria",
    `- [ ] ${issue.closure} is true on the release commit, proven by an automated check.`,
    "- [ ] A regression test fails before the change and passes after.",
    "- [ ] `npm run qa:all` passes and no existing gate or test is weakened.",
    "- [ ] The relevant integration, E2E, accessibility and performance layers pass, or the PR states why a layer does not apply.",
    "- [ ] Evidence is attached: command, output, fixture or seed, row counts and duration.",
    "- [ ] Junk gate answered: household job, gap ID, test, owner and removal candidate.",
    "- [ ] No secret, real bank data, competitor name or advice language.",
    "",
    "## Test plan",
    renderTestPlan(issue),
    "",
    "## Evidence",
    "- Command and full output.",
    "- Fixture, seed or synthetic statement used.",
    "- Row counts before and after, and the expected-versus-actual total where money is involved.",
    "- Screenshot or recording for a UI change, in Hebrew and English, light and dark.",
    "",
    "## Docs and changelog",
    "Update the owning guide under `docs/`, the user copy in he/en/ru, and `CHANGELOG.md` when the change ships. The reviewer is the area owner named on the phase epic.",
    "",
    "## Rollback",
    "Prefer a feature flag or an additive gate that can be removed without a data change. If the change touches schema or imported data, document the forward-fix or restore path and prove it in the migration test.",
    "",
    "## Community",
    `Area: ${issue.area.replace("area:", "")}. Size: ${issue.size}. Priority: ${issue.priority}. Labels: ${labels
      .filter((label) => !label.startsWith("roadmap:"))
      .join(
        ", ",
      )}. Mentor: the area owner. Reviewer: one reviewer, plus a second for money, security, migrations or release automation.`,
    "",
    "## No-gap check",
    `Closes **${issue.id}** and one household job. It does not create a new unowned gap. If it needs another issue, add \`Blocked by #...\` before starting.`,
    "",
  ].join("\n");
}

function renderEpicBody(phase, issues, numbers) {
  const meta = PHASES[phase];
  const rows = issues
    .filter((issue) => issue.phase === phase)
    .sort((a, b) => a.priority.localeCompare(b.priority) || a.id.localeCompare(b.id, "en"));
  const table = rows
    .map((issue) => {
      const number = numbers[issue.id];
      const title = number
        ? `[${issue.title}](https://github.com/${repo}/issues/${number})`
        : issue.title;
      const suffix = issue.duplicateOf?.length
        ? ` (duplicate of ${issue.duplicateOf.join(", ")})`
        : "";
      return `| ${issue.id} | ${issue.priority} | ${issue.size} | ${title}${suffix} |`;
    })
    .join("\n");
  return [
    `<!-- roadmap-key: EPIC-P${phase} -->`,
    `# Phase ${phase} epic - ${meta.theme} (${meta.milestone})`,
    "",
    `**Roadmap phase:** ${phase} · **Milestone:** ${meta.milestone} · **Issues:** ${rows.length}`,
    "",
    "## Goal",
    meta.goal,
    "",
    "## Exit gate",
    meta.exit,
    "",
    "## Entry condition",
    phase === 0
      ? "The baseline is confirmed and release approval is available."
      : `The Phase ${phase - 1} exit gate is true. A milestone closes when its gate is true, not when a date arrives.`,
    "",
    "## Issue index",
    "",
    `| ID | Priority | Size | Title |`,
    `|---|---|---|---|`,
    table || "| - | - | - | No open issue in this phase. |",
    "",
    "## Rules",
    "- One atomic issue per gap ID and one PR per issue.",
    "- Do not start a P0 issue on top of an unmet P0 gate.",
    "- WIP limit: at most three open tasks per person, one in progress.",
    "- Every issue carries a test plan, evidence and a rollback or flag.",
    "- No competitor names, secrets, real household data or advice language.",
    "- A gap closes with a test, not with prose.",
    "",
    "## Exit evidence",
    `The epic closes only when the exit gate above is recorded in the release file with commands, outputs and accepted exceptions that have an owner and an expiry.`,
    "",
  ].join("\n");
}

function renderIndex(register) {
  const manifest = readManifest();
  const numbers = {};
  for (const [id, record] of Object.entries(manifest.issues || {})) {
    if (record.number) numbers[id] = record.number;
  }
  const epicNumbers = {};
  for (const phase of Object.keys(PHASES)) {
    const record = manifest.epics?.[`EPIC-P${phase}`];
    if (record?.number) epicNumbers[phase] = record.number;
  }
  const lines = [
    "# Penny 2027 issue register",
    "",
    "Generated from `docs/roadmap/PLAN-2027.md` by `node scripts/roadmap/issues.mjs --build --render`.",
    "The JSON register `docs/roadmap/issues-2027.json` is the local source of truth; GitHub is the public mirror.",
    "",
    "## Summary",
    "",
    `- Gap issues: ${register.issues.length}`,
    `- Active: ${register.issues.filter((issue) => !(issue.duplicateOf || []).length).length} · Duplicate register rows: ${register.issues.filter((issue) => (issue.duplicateOf || []).length).length}`,
    `- P0: ${register.counts.byPriority.P0} · P1: ${register.counts.byPriority.P1} · P2: ${register.counts.byPriority.P2} · P3: ${register.counts.byPriority.P3 || 0}`,
    `- Out of scope records: ${register.counts.outOfScope} (A11Y-07 Arabic, PLAT-07 native app)`,
    "",
    "## Phase epics",
    "",
    "| Phase | Milestone | Epic | Issues |",
    "|---|---|---|---|",
  ];
  for (const phase of Object.keys(PHASES)) {
    const meta = PHASES[phase];
    const count = register.issues.filter((issue) => issue.phase === Number(phase)).length;
    const number = epicNumbers[phase];
    lines.push(
      `| ${phase} | ${meta.milestone} | ${number ? `[#${number}](https://github.com/${repo}/issues/${number})` : "not published"} | ${count} |`,
    );
  }
  lines.push("", "## Issues");
  for (const phase of Object.keys(PHASES)) {
    const rows = register.issues
      .filter((issue) => issue.phase === Number(phase))
      .sort((a, b) => a.priority.localeCompare(b.priority) || a.id.localeCompare(b.id, "en"));
    lines.push("", `### Phase ${phase} - ${PHASES[phase].theme} (${PHASES[phase].milestone})`, "");
    lines.push("| ID | Priority | Size | Issue | Area |", "|---|---|---|---|---|");
    for (const issue of rows) {
      const number = numbers[issue.id];
      const cell = number
        ? `[#${number}](https://github.com/${repo}/issues/${number}) ${issue.title}`
        : `${issue.title} (not published)`;
      const suffix = issue.duplicateOf?.length
        ? ` (duplicate of ${issue.duplicateOf.join(", ")})`
        : "";
      lines.push(
        `| ${issue.id} | ${issue.priority} | ${issue.size} | ${cell}${suffix} | ${issue.area} |`,
      );
    }
  }
  lines.push("");
  writeFileSync(resolve(root, "docs/roadmap/ISSUES-2027.md"), `${lines.join("\n")}\n`);
}

function render() {
  const register = JSON.parse(readFileSync(registerPath, "utf8"));
  const manifest = readManifest();
  const epicNumbers = {};
  for (const phase of Object.keys(PHASES)) {
    const record = manifest.epics?.[`EPIC-P${phase}`];
    if (record?.number) epicNumbers[phase] = record.number;
  }
  mkdirSync(bodiesDir, { recursive: true });
  for (const issue of register.issues) {
    writeFileSync(
      resolve(bodiesDir, `${issue.id}.md`),
      renderIssueBody(issue, epicNumbers[issue.phase]),
    );
  }
  for (const phase of Object.keys(PHASES)) {
    const numbers = {};
    for (const [id, record] of Object.entries(manifest.issues || {})) {
      if (record.number) numbers[id] = record.number;
    }
    writeFileSync(
      resolve(bodiesDir, `EPIC-P${phase}.md`),
      renderEpicBody(Number(phase), register.issues, numbers),
    );
  }
  renderIndex(register);
  console.log(
    `issues:render: ${register.issues.length} issue files + ${Object.keys(PHASES).length} epics in docs/roadmap/issues/`,
  );
}

function check() {
  const register = JSON.parse(readFileSync(registerPath, "utf8"));
  const failures = [];
  const ids = new Set();
  const competitor =
    /\b(YNAB|Actual Budget|Firefly III|Mint|Monarch|Copilot Money|Empower|Personal Capital)\b/i;
  const secret =
    /(ghp_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY-----)/;
  for (const issue of register.issues) {
    if (ids.has(issue.id)) failures.push(`duplicate id ${issue.id}`);
    ids.add(issue.id);
    if (![0, 1, 2, 3, 4, 5, 6].includes(issue.phase)) failures.push(`${issue.id}: bad phase`);
    if (!["P0", "P1", "P2", "P3"].includes(issue.priority))
      failures.push(`${issue.id}: bad priority`);
    if (!["S", "M", "L"].includes(issue.size)) failures.push(`${issue.id}: bad size`);
    if (!issue.title || /^-+$/.test(issue.title)) failures.push(`${issue.id}: bad title`);
    const bodyPath = resolve(bodiesDir, `${issue.id}.md`);
    if (!existsSync(bodyPath)) {
      failures.push(`${issue.id}: missing rendered body`);
      continue;
    }
    const body = readFileSync(bodyPath, "utf8");
    for (const heading of [
      "## Context",
      "## User job",
      "## Scope",
      "## Data model",
      "## Security and privacy",
      "## Data integrity",
      "## Failure modes",
      "## Implementation guide",
      "## Full prompt",
      "## Acceptance criteria",
      "## Test plan",
      "## Evidence",
      "## Docs and changelog",
      "## Rollback",
      "## Community",
      "## No-gap check",
    ]) {
      if (!body.includes(heading)) failures.push(`${issue.id}: missing ${heading}`);
    }
    if (competitor.test(body)) failures.push(`${issue.id}: competitor name`);
    if (secret.test(body)) failures.push(`${issue.id}: possible secret`);
    if (!body.includes(`<!-- roadmap-key: ${issue.id} -->`))
      failures.push(`${issue.id}: missing key marker`);
  }
  for (const phase of Object.keys(PHASES)) {
    const bodyPath = resolve(bodiesDir, `EPIC-P${phase}.md`);
    if (!existsSync(bodyPath)) failures.push(`EPIC-P${phase}: missing rendered body`);
  }
  if (failures.length) {
    console.error(`issues:check: ${failures.length} failure(s)`);
    for (const failure of failures.slice(0, 40)) console.error(`- ${failure}`);
    process.exit(1);
  }
  console.log(
    `issues:check: ${register.issues.length} issues and ${Object.keys(PHASES).length} epics pass the quality gate`,
  );
}

function gh(args) {
  return execFileSync("gh", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
}

function sleep(ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    /* keep the publish loop under the content-creation rate limit */
  }
}

function ensureLabels(names) {
  const existing = new Set(
    JSON.parse(gh(["label", "list", "--repo", repo, "--limit", "500", "--json", "name"])).map(
      (label) => label.name,
    ),
  );
  const missing = names.filter((name) => !existing.has(name));
  console.log(`issues:publish: ${missing.length} labels to create`);
  let created = 0;
  for (const name of missing) {
    const color = name.startsWith("roadmap:")
      ? "5319E7"
      : name.startsWith("phase:")
        ? "BFD4F2"
        : name.startsWith("area:")
          ? "1D76DB"
          : name.startsWith("needs:")
            ? "FEF2C0"
            : name === "israel"
              ? "0E8A16"
              : name === "privacy"
                ? "B60205"
                : name === "documentation"
                  ? "0075CA"
                  : name === "accessibility"
                    ? "F143AB"
                    : "D4C5F9";
    gh([
      "label",
      "create",
      name,
      "--repo",
      repo,
      "--color",
      color,
      "--description",
      name.startsWith("roadmap:") ? "Penny 2027 roadmap key" : "Penny 2027 roadmap",
      "--force",
    ]);
    created += 1;
    if (created % 25 === 0) console.log(`issues:publish: ${created}/${missing.length} labels`);
    sleep(150);
  }
}

function ensureMilestones() {
  const existing = new Set(
    JSON.parse(gh(["api", `repos/${repo}/milestones?state=all&per_page=100`])).map((m) => m.title),
  );
  for (const phase of Object.values(PHASES)) {
    if (existing.has(phase.milestone)) continue;
    gh([
      "api",
      "--method",
      "POST",
      `repos/${repo}/milestones`,
      "-f",
      `title=${phase.milestone}`,
      "-f",
      `description=Penny 2027 - ${phase.theme}`,
    ]);
    console.log(`issues:publish: created milestone ${phase.milestone}`);
  }
}

function fetchIssueMap() {
  const issues = JSON.parse(
    gh([
      "issue",
      "list",
      "--repo",
      repo,
      "--label",
      "roadmap",
      "--state",
      "all",
      "--limit",
      "1000",
      "--json",
      "number,labels,title",
    ]),
  );
  const map = new Map();
  for (const issue of issues) {
    for (const label of issue.labels) {
      if (label.name.startsWith("roadmap:"))
        map.set(label.name.slice("roadmap:".length), issue.number);
    }
  }
  return map;
}

function readManifest() {
  if (!existsSync(manifestPath)) {
    return { schema: 1, generatedAt: new Date().toISOString(), repo, epics: {}, issues: {} };
  }
  return JSON.parse(readFileSync(manifestPath, "utf8"));
}

function numberFromCreate(output) {
  const match = output.trim().match(/\/(\d+)\s*$/);
  return match ? Number(match[1]) : null;
}

function closeDuplicate(issue, number, keys) {
  const canon = issue.duplicateOf.map((id) => {
    const canonicalNumber = keys.get(id);
    return canonicalNumber ? `#${canonicalNumber} (${id})` : id;
  });
  const body = `This register row duplicates the canonical work in ${canon.join(
    ", ",
  )}. Closing it as a duplicate to keep one source of truth. The gap mapping is preserved; reopen only if the canonical issue is split.`;
  gh(["issue", "comment", String(number), "--repo", repo, "--body", body]);
  gh(["issue", "edit", String(number), "--repo", repo, "--add-label", "duplicate"]);
  gh(["issue", "close", String(number), "--repo", repo, "--reason", "not planned"]);
}

function dedupe() {
  const register = JSON.parse(readFileSync(registerPath, "utf8"));
  const manifest = readManifest();
  const keys = fetchIssueMap();
  const states = new Map(
    JSON.parse(
      gh([
        "issue",
        "list",
        "--repo",
        repo,
        "--label",
        "roadmap",
        "--state",
        "all",
        "--limit",
        "1000",
        "--json",
        "number,state",
      ]),
    ).map((issue) => [issue.number, issue.state]),
  );
  const duplicates = register.issues.filter((issue) => (issue.duplicateOf || []).length > 0);
  let closed = 0;
  for (const issue of duplicates) {
    const number = manifest.issues?.[issue.id]?.number || keys.get(issue.id);
    if (!number) {
      console.log(`issues:dedupe: ${issue.id} is not published, skipping`);
      continue;
    }
    if (states.get(number) === "CLOSED") continue;
    try {
      closeDuplicate(issue, number, keys);
      closed += 1;
      console.log(`issues:dedupe: closed ${issue.id} #${number}`);
      sleep(300);
    } catch (error) {
      console.error(`issues:dedupe: FAILED ${issue.id} #${number}: ${error.message}`);
    }
  }
  console.log(
    `issues:dedupe: ${closed} closed, ${duplicates.length} duplicate rows in the register`,
  );
}

function publish() {
  const register = JSON.parse(readFileSync(registerPath, "utf8"));
  const manifest = readManifest();
  manifest.generatedAt = new Date().toISOString();
  manifest.epics = manifest.epics || {};
  manifest.issues = manifest.issues || {};

  const allLabels = new Set(["roadmap", "type:epic", "type:task"]);
  for (const issue of register.issues) for (const label of issueLabels(issue)) allLabels.add(label);
  for (const phase of Object.keys(PHASES)) {
    allLabels.add(`roadmap:EPIC-P${phase}`);
    allLabels.add("type:epic");
    allLabels.add(`phase:${phase}`);
    allLabels.add(`size:L`);
  }
  ensureLabels([...allLabels]);
  ensureMilestones();

  const keys = fetchIssueMap();
  let reconciled = 0;
  for (const issue of register.issues) {
    const number = keys.get(issue.id);
    if (number && !manifest.issues[issue.id]?.number) {
      manifest.issues[issue.id] = {
        number,
        url: `https://github.com/${repo}/issues/${number}`,
        title: issue.title,
        phase: issue.phase,
        priority: issue.priority,
        size: issue.size,
      };
      reconciled += 1;
    }
  }
  if (reconciled) {
    console.log(`issues:publish: reconciled ${reconciled} existing issues into the manifest`);
    writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  }

  if (flag("--epics") || flag("--all")) {
    for (const phase of Object.keys(PHASES).map(Number)) {
      const key = `EPIC-P${phase}`;
      if (keys.has(key)) {
        manifest.epics[key] = { number: keys.get(key) };
        console.log(`issues:publish: epic ${key} exists as #${keys.get(key)}`);
        continue;
      }
      const bodyPath = resolve(bodiesDir, `${key}.md`);
      if (!existsSync(bodyPath)) throw new Error(`missing body ${bodyPath}; run --render`);
      const priority = phase <= 2 ? "P0" : "P1";
      const output = gh([
        "issue",
        "create",
        "--repo",
        repo,
        "--title",
        `[Epic] Phase ${phase} - ${PHASES[phase].theme} (${PHASES[phase].milestone})`,
        "--body-file",
        bodyPath,
        "--label",
        "roadmap",
        "--label",
        `roadmap:${key}`,
        "--label",
        "type:epic",
        "--label",
        `phase:${phase}`,
        "--label",
        `priority:${priority}`,
        "--label",
        "size:L",
        "--milestone",
        PHASES[phase].milestone,
      ]);
      const number = numberFromCreate(output);
      keys.set(key, number);
      manifest.epics[key] = { number };
      console.log(`issues:publish: created epic ${key} as #${number}`);
      writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
      sleep(400);
    }
    for (const issue of register.issues) {
      const epicNumber = keys.get(`EPIC-P${issue.phase}`);
      writeFileSync(resolve(bodiesDir, `${issue.id}.md`), renderIssueBody(issue, epicNumber));
    }
    console.log("issues:publish: issue bodies re-rendered with epic links");
  }

  const priorityFilter = option("--priority", "");
  const limit = Number(option("--limit", "0")) || 0;
  const wanted = register.issues
    .filter((issue) => !priorityFilter || priorityFilter.split(",").includes(issue.priority))
    .filter((issue) => !keys.has(issue.id))
    .sort(
      (a, b) =>
        a.priority.localeCompare(b.priority) || a.phase - b.phase || a.id.localeCompare(b.id, "en"),
    );
  const batch = limit ? wanted.slice(0, limit) : wanted;
  console.log(
    `issues:publish: ${batch.length} to create from ${wanted.length} missing${
      priorityFilter ? ` (priority ${priorityFilter})` : ""
    }`,
  );

  let created = 0;
  for (const issue of batch) {
    const bodyPath = resolve(bodiesDir, `${issue.id}.md`);
    if (!existsSync(bodyPath)) throw new Error(`missing body ${bodyPath}; run --render`);
    const labels = issueLabels(issue);
    const args = [
      "issue",
      "create",
      "--repo",
      repo,
      "--title",
      `[${issue.id}] ${issue.title}`,
      "--body-file",
      bodyPath,
      "--milestone",
      issue.milestone,
    ];
    for (const label of labels) args.push("--label", label);
    try {
      const output = gh(args);
      const number = numberFromCreate(output);
      keys.set(issue.id, number);
      manifest.issues[issue.id] = {
        number,
        url: output.trim(),
        title: issue.title,
        phase: issue.phase,
        priority: issue.priority,
        size: issue.size,
      };
      created += 1;
      if ((issue.duplicateOf || []).length) {
        try {
          closeDuplicate(issue, number, keys);
        } catch (error) {
          console.error(
            `issues:publish: could not close duplicate ${issue.id} #${number}: ${error.message}`,
          );
        }
      }
      if (created % 10 === 0) {
        console.log(
          `issues:publish: ${created}/${batch.length} created (last ${issue.id} #${number})`,
        );
        writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
      }
      sleep(350);
      if (created % 20 === 0) sleep(3000);
    } catch (error) {
      console.error(`issues:publish: FAILED ${issue.id}: ${error.message}`);
      manifest.issues[issue.id] = { error: String(error.message).slice(0, 500) };
      writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
    }
  }
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(
    `issues:publish: done, ${created} created; manifest has ${Object.keys(manifest.issues).length} issue records`,
  );
}

function finishEpics() {
  const register = JSON.parse(readFileSync(registerPath, "utf8"));
  const manifest = readManifest();
  const numbers = {};
  for (const [id, record] of Object.entries(manifest.issues || {})) {
    if (record.number) numbers[id] = record.number;
  }
  const keys = fetchIssueMap();
  for (const phase of Object.keys(PHASES).map(Number)) {
    const key = `EPIC-P${phase}`;
    const number = manifest.epics?.[key]?.number || keys.get(key);
    if (!number) {
      console.log(`issues:publish: ${key} not found, skipping`);
      continue;
    }
    const bodyPath = resolve(bodiesDir, `${key}.md`);
    writeFileSync(bodyPath, renderEpicBody(phase, register.issues, numbers));
    gh(["issue", "edit", String(number), "--repo", repo, "--body-file", bodyPath]);
    console.log(
      `issues:publish: updated ${key} #${number} with ${Object.keys(numbers).length} issue links`,
    );
    sleep(400);
  }
  renderIndex(register);
}

if (flag("--build")) buildRegister();
if (flag("--render")) render();
if (flag("--check")) check();
if (flag("--publish")) publish();
if (flag("--dedupe")) dedupe();
if (flag("--finish")) finishEpics();
if (
  !["--build", "--render", "--check", "--publish", "--dedupe", "--finish"].some((name) =>
    flag(name),
  )
) {
  console.log(
    "usage: node scripts/roadmap/issues.mjs --build | --render | --check | --publish [--epics] [--all] [--priority P0,P1] [--limit N] | --dedupe | --finish",
  );
}
