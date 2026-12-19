#!/usr/bin/env node
/**
 * Legacy port gate: every source file that still imports the v2.2 SQLite layer must be registered
 * in docs/v3/legacy-port.json with a domain and that domain's port status. The register may only
 * shrink, a v3 route/page may never import the legacy layer, and every "ported" domain must point
 * at a v3 surface that exists.
 *
 *   node scripts/v3/check-legacy-port.mjs           # gate
 *   node scripts/v3/check-legacy-port.mjs --write   # rewrite the register from the tree
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const REGISTER = path.join(ROOT, "docs", "v3", "legacy-port.json");
const SOURCE = path.join(ROOT, "src");
const LEGACY_IMPORT =
  /(?:from\s*|import\s*\(\s*|require\s*\(\s*)["']@\/server\/db(?:\/[^"']*)?["']/;
const write = process.argv.includes("--write");

const API_DOMAINS = {
  recap: "recap",
  planned: "planned",
  plan: "planned",
  budgets: "planned",
  recurring: "planned",
  periodic: "planned",
  calendar: "planned",
  fi: "planned",
  rules: "rules",
  "excluded-merchants": "rules",
  categories: "categories-settings",
  settings: "categories-settings",
  preferences: "categories-settings",
  currencies: "categories-settings",
  payees: "categories-settings",
  setup: "categories-settings",
  profiles: "household",
  business: "tax-rights",
  summary: "summary-reports",
  reports: "summary-reports",
  overview: "summary-reports",
  home: "summary-reports",
  today: "summary-reports",
  pivot: "summary-reports",
  trackers: "summary-reports",
  insights: "summary-reports",
  wellbeing: "summary-reports",
  "spend-change": "summary-reports",
  "balance-forecast": "summary-reports",
  "cash-ahead": "summary-reports",
  "cashflow-health": "summary-reports",
  overdraft: "summary-reports",
  "quick-add": "summary-reports",
  categorize: "summary-reports",
  suggestions: "summary-reports",
  activity: "summary-reports",
  control: "summary-reports",
  transactions: "summary-reports",
  "flow-matches": "summary-reports",
  reconciliation: "summary-reports",
  trash: "summary-reports",
  "savings-done": "summary-reports",
  accounts: "connections",
  aggregators: "connections",
  integrations: "connections",
  sync: "connections",
  "remote-access": "connections",
  lan: "connections",
  "device-tokens": "connections",
  notifications: "connections",
  alerts: "connections",
  telegram: "connections",
  markets: "connections",
  funds: "connections",
  import: "import",
  inbox: "import",
  receipts: "import",
  assets: "pension-insurance-investments",
  shares: "pension-insurance-investments",
  "credit-scores": "pension-insurance-investments",
  pension: "pension-insurance-investments",
  insurance: "pension-insurance-investments",
  household: "household",
  "person-loans": "household",
  managed: "household",
  tax: "tax-rights",
  pip: "ai-mcp",
  ask: "ai-mcp",
  ai: "ai-mcp",
  mcp: "ai-mcp",
  health: "platform-support",
  diagnostics: "platform-support",
  resilience: "platform-support",
  ops: "platform-support",
  backup: "platform-support",
  update: "platform-support",
  usage: "platform-support",
  legacy: "platform-support",
  demo: "platform-support",
  e2e: "platform-support",
  life: "platform-support",
  data: "platform-support",
  access: "platform-support",
  lock: "platform-support",
  workspaces: "platform-support",
};

const PREFIXES = [
  [/^src\/app\/api\/transactions\/[^/]+\/shares\//, "pension-insurance-investments"],
  [/^src\/app\/api\/transactions\/[^/]+\/receipts\//, "import"],
  [/^src\/server\/lib\/import\//, "import"],
  [/^src\/server\/documents\//, "documents"],
  [/^src\/server\/vault\//, "documents"],
  [/^src\/server\/household\//, "household"],
  [/^src\/server\/tax\//, "tax-rights"],
  [/^src\/server\/business\//, "tax-rights"],
  [/^src\/server\/pension\//, "pension-insurance-investments"],
  [/^src\/server\/(ai|mcp|pip)\//, "ai-mcp"],
  [/^src\/server\/sync\//, "connections"],
  [/^src\/server\/insights\//, "summary-reports"],
  [/^src\/server\/coach\//, "summary-reports"],
  [/^src\/server\/calendar\//, "planned"],
  [/^src\/server\/jobs\//, "platform-support"],
  [/^src\/server\/demo\//, "platform-support"],
  [/^src\/server\/export\//, "platform-support"],
  [/^src\/server\/observability\//, "platform-support"],
  [/^src\/server\/update\//, "platform-support"],
  [/^src\/server\/usage\//, "platform-support"],
  [
    /^src\/server\/lib\/(?:auto-backup|hourly-backup|portable-backup|legacy-export|backend-mode|credential-access|feature-flags|two-factor|http)\b/,
    "platform-support",
  ],
  [/^src\/components\/business\//, "tax-rights"],
];

const KEYWORDS = [
  [/recap/i, "recap"],
  [/planned|\bplan\b|budget|goal|recurring|periodic/i, "planned"],
  [/\brules?\b/i, "rules"],
  [/import|inbox|receipt|sheet/i, "import"],
  [/documents?\b|vault/i, "documents"],
  [
    /pension|insurance|invest|holding|\bassets?\b|\bshares?\b|credit-scores?|price-alert/i,
    "pension-insurance-investments",
  ],
  [
    /household|person-loan|managed|care-cost|child-support|external-payment|expense-share/i,
    "household",
  ],
  [/tax|rights?\b|business|vat/i, "tax-rights"],
  [/\bpip\b|\bask\b|\bmcp\b|\bai\b/i, "ai-mcp"],
  [
    /account|aggregator|integrations?\b|\bsync\b|remote|device|notification|alerts?\b|telegram|market|funds?\b|email|provider-health|source-freshness|captured-charge/i,
    "connections",
  ],
  [
    /categor|settings|preferences|profiles?\b|workspaces?\b|setup|onboard|currenc|payee|excluded-merchant|app-lock|user-access|access-ip/i,
    "categories-settings",
  ],
  [
    /summary|reports?\b|overview|home|today|\bpivot\b|tracker|insight|wellbeing|spend-change|forecast|cash|overdraft|digest|suggest|activity|transaction|reconcil|flow-match|control/i,
    "summary-reports",
  ],
];

const DOMAIN_ORDER = [
  "recap",
  "planned",
  "rules",
  "categories",
  "category-detail",
  "settings-preferences",
  "preferences",
  "payees",
  "currencies",
  "setup-onboarding",
  "summary-reports",
  "reports",
  "summary-widgets",
  "transaction-reads",
  "connections",
  "import",
  "documents",
  "pension-insurance-investments",
  "household",
  "tax-rights",
  "ai-mcp",
  "platform-support",
];

function walk(dir) {
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...walk(full));
    else if (/\.(ts|tsx|mts|cts)$/.test(entry.name)) files.push(full);
  }
  return files;
}

function relative(file) {
  return path.relative(ROOT, file).split(path.sep).join("/");
}

const EXACT_DOMAINS = [
  [/^src\/app\/api\/transactions\/summary\//, "transaction-reads"],
  [/^src\/app\/api\/transactions\/merchants\//, "transaction-reads"],
  [/^src\/app\/api\/trackers\//, "summary-widgets"],
  [/^src\/app\/api\/wellbeing\//, "summary-widgets"],
  [/^src\/app\/api\/pivot\//, "reports"],
  [/^src\/app\/api\/overdraft\//, "reports"],
  [/^src\/app\/api\/reports\//, "reports"],
  [/^src\/app\/api\/categories\/\[id\]\/detail\//, "category-detail"],
  [/^src\/app\/api\/categories\//, "categories"],
  [/^src\/app\/api\/setup\//, "setup-onboarding"],
  [/^src\/server\/db\/queries\/onboarding\.ts$/, "setup-onboarding"],
  [/^src\/server\/lib\/(?:active-workspace|onboarding|user-access)\.ts$/, "setup-onboarding"],
  [/^src\/app\/api\/preferences\//, "preferences"],
  [/^src\/app\/api\/payees\//, "payees"],
  [/^src\/server\/db\/queries\/payees\.ts$/, "payees"],
  [/^src\/app\/api\/currencies\//, "currencies"],
  [/^src\/app\/api\/settings\//, "settings-preferences"],
];

function domainFor(file) {
  for (const [pattern, domain] of EXACT_DOMAINS) if (pattern.test(file)) return domain;
  for (const [pattern, domain] of PREFIXES) if (pattern.test(file)) return domain;
  const api = file.match(/^src\/app\/api\/([^/]+)\//);
  if (api && API_DOMAINS[api[1]]) return API_DOMAINS[api[1]];
  for (const [pattern, domain] of KEYWORDS) if (pattern.test(file)) return domain;
  return "platform-support";
}

function scan() {
  const found = [];
  for (const file of walk(SOURCE)) {
    const rel = relative(file);
    if (LEGACY_IMPORT.test(fs.readFileSync(file, "utf8"))) found.push(rel);
  }
  return found.sort();
}

function loadRegister() {
  if (!fs.existsSync(REGISTER)) return null;
  try {
    return JSON.parse(fs.readFileSync(REGISTER, "utf8"));
  } catch (error) {
    console.error(`[legacy-port] cannot parse ${relative(REGISTER)}: ${error.message}`);
    process.exit(1);
  }
}

function flatten(register) {
  const files = [];
  const owner = new Map();
  for (const [domain, entry] of Object.entries(register.domains ?? {})) {
    for (const file of entry.files ?? []) {
      files.push(file);
      owner.set(file, domain);
    }
  }
  return { files: files.sort(), owner };
}

function writeRegister(found) {
  const previous = loadRegister() ?? { domains: {} };
  const domains = new Map();
  for (const domain of DOMAIN_ORDER) {
    const prior = previous.domains?.[domain] ?? {};
    domains.set(domain, {
      order: DOMAIN_ORDER.indexOf(domain) + 1,
      status: prior.status === "ported" ? "ported" : "pending",
      surfaces: Array.isArray(prior.surfaces) ? [...prior.surfaces] : [],
      files: [],
    });
  }
  for (const file of found) {
    const domain = domainFor(file);
    const entry = domains.get(domain) ?? domains.get("platform-support");
    entry.files.push(file);
  }
  const document = {
    version: 1,
    updated: new Date().toISOString().slice(0, 10),
    baselineFiles: found.length,
    domains: Object.fromEntries(
      DOMAIN_ORDER.map((domain) => {
        const entry = domains.get(domain);
        entry.files.sort();
        return [domain, entry];
      }).filter(([, entry]) => entry.files.length > 0 || entry.status === "ported"),
    ),
  };
  fs.writeFileSync(REGISTER, `${JSON.stringify(document, null, 2)}\n`);
  console.log(`[legacy-port] wrote ${relative(REGISTER)}: ${found.length} legacy file(s)`);
  for (const [domain, entry] of Object.entries(document.domains)) {
    console.log(`  ${domain}: ${entry.files.length} [${entry.status}]`);
  }
}

function check() {
  const register = loadRegister();
  if (!register) {
    console.error(`[legacy-port] missing ${relative(REGISTER)}; run with --write`);
    process.exit(1);
  }
  const found = scan();
  const errors = [];
  const registered = flatten(register);
  const seen = new Set();
  for (const file of registered.files) {
    if (seen.has(file)) errors.push(`duplicate register entry: ${file}`);
    seen.add(file);
  }
  const foundSet = new Set(found);
  for (const file of found) {
    if (!seen.has(file))
      errors.push(`unregistered @/server/db import: ${file} (port it or run --write)`);
  }
  for (const file of seen) {
    if (!foundSet.has(file))
      errors.push(`stale register entry: ${file} (the file no longer imports @/server/db)`);
  }
  for (const file of found) {
    if (/^src\/app\/(?:api\/v3|v3)\//.test(file))
      errors.push(`v3 surface imports the legacy layer: ${file}`);
  }
  if (register.baselineFiles !== found.length) {
    errors.push(
      `legacy allowlist ${found.length} file(s) vs baseline ${register.baselineFiles}; run --write to record a shrink (growth is refused)`,
    );
  }
  for (const [domain, entry] of Object.entries(register.domains ?? {})) {
    if (!["pending", "ported"].includes(entry.status))
      errors.push(`domain ${domain} has unknown status ${entry.status}`);
    if (entry.status !== "ported") continue;
    if (!Array.isArray(entry.surfaces) || entry.surfaces.length === 0)
      errors.push(`ported domain ${domain} has no v3 surface`);
    for (const surface of entry.surfaces ?? []) {
      if (!fs.existsSync(path.join(ROOT, surface)))
        errors.push(`ported domain ${domain} surface is missing: ${surface}`);
      if (fs.existsSync(path.join(ROOT, surface))) {
        const text = fs.readFileSync(path.join(ROOT, surface), "utf8");
        if (LEGACY_IMPORT.test(text))
          errors.push(`ported domain ${domain} surface still imports the legacy layer: ${surface}`);
      }
    }
  }

  const ported = Object.values(register.domains ?? {}).filter(
    (entry) => entry.status === "ported",
  ).length;
  const domains = Object.keys(register.domains ?? {}).length;
  console.log(
    `[legacy-port] ${found.length} legacy file(s) in ${domains} domain(s); ${ported} ported; baseline ${register.baselineFiles}`,
  );
  for (const [domain, entry] of Object.entries(register.domains ?? {})) {
    console.log(`  ${domain}: ${(entry.files ?? []).length} [${entry.status}]`);
  }
  if (errors.length) {
    console.error("[legacy-port] failed:");
    for (const error of errors) console.error(`  - ${error}`);
    process.exit(1);
  }
  console.log("[legacy-port] every legacy import is registered and the v3 surfaces are clean");
}

if (write) writeRegister(scan());
else check();
