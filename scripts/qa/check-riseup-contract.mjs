#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const client = fs.readFileSync(path.join(ROOT, "src/server/riseup/client.ts"), "utf8");
const registry = fs.readFileSync(path.join(ROOT, "src/server/aggregators/registry.ts"), "utf8");
const bankProviders = fs.readFileSync(path.join(ROOT, "src/lib/types/bank-providers.ts"), "utf8");
const issues = [];
const requireText = (condition, message) => {
  if (!condition) issues.push(message);
};

const endpointBlock = client.match(/RISEUP_ENDPOINTS\s*=\s*\{([\s\S]*?)\}\s*as const;/)?.[1] ?? "";
const endpointPaths = [...endpointBlock.matchAll(/:\s*"([^"]+)"/g)].map((m) => m[1]);
const requiredEndpoints = [
  "/api/external/transactions",
  "/api/external/budget",
  "/api/external/cashflow-summary",
  "/api/external/recurring-charges",
  "/api/external/balances/current",
  "/api/external/balances/history",
  "/api/external/balances/future",
  "/api/external/mortgages",
  "/api/external/loans",
  "/api/external/savings",
  "/api/external/investments",
  "/api/external/benchmarks",
  "/api/external/latest-version",
];
for (const endpoint of requiredEndpoints) {
  requireText(endpointPaths.includes(endpoint), `client endpoint missing: ${endpoint}`);
  requireText(registry.includes(endpoint), `aggregator registry endpoint missing: ${endpoint}`);
}
for (const method of [
  "budget(",
  "cashflowSummary(",
  "recurringCharges(",
  "balancesCurrent(",
  "balancesHistory(",
  "balancesFuture(",
  "mortgages(",
  "loans(",
  "savings(",
  "investments(",
  "benchmarks(",
  "latestVersion(",
  "transactions(",
]) {
  requireText(client.includes(`async ${method}`), `client method missing: ${method}`);
}
const scopes = [...client.matchAll(/:\s*"([a-z-]+:read)"/g)].map((m) => m[1]);
requireText(scopes.length >= 10, "expected read scopes in RISEUP_ENDPOINT_SCOPES");
for (const scope of scopes)
  requireText(scope.endsWith(":read"), `non-read scope declared: ${scope}`);

// budget:write may only appear in the forbidden list or explanatory comments/error copy.
for (const line of client.split(/\r?\n/)) {
  if (!line.includes("budget:write")) continue;
  const trimmed = line.trim();
  const allowed =
    trimmed.startsWith("*") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("--") ||
    trimmed.includes("RISEUP_FORBIDDEN_SCOPES") ||
    trimmed.includes("budget:write is never") ||
    trimmed.includes("never requested");
  requireText(allowed, `unexpected budget:write usage: ${trimmed}`);
}

requireText(/status === 401/.test(client), "401 expired-token handling is missing");
requireText(/status === 403/.test(client), "403 missing-scope handling is missing");
requireText(/status === 429/.test(client), "429 rate-limit handling is missing");
requireText(/\$\{scope\}/.test(client), "403 message must name the missing scope");
requireText(
  client.includes("get_riseup_context") && client.includes("send_riseup_feedback"),
  "denied MCP tools list is missing",
);
requireText(
  !/\.(call|request|read)\([^)]*get_riseup_context/.test(client),
  "client calls get_riseup_context",
);
requireText(
  !/\.(call|request|read)\([^)]*send_riseup_feedback/.test(client),
  "client calls send_riseup_feedback",
);
requireText(
  client.includes("RISEUP_READ_TOOLS") || client.includes("READ_TOOLS"),
  "read tools list is missing",
);
requireText(client.includes("RISEUP_MAX_MONTHS_BACK"), "24-month bound is missing");
requireText(
  client.includes("RISEUP_MAX_BALANCE_HISTORY_DAYS"),
  "90-day balance history bound is missing",
);
requireText(client.includes("optIn !== true"), "benchmarks must stay opt-in");
requireText(registry.includes('id: "riseup"'), "aggregator registry is missing RiseUp");

const riseupBlock = bankProviders.slice(
  bankProviders.indexOf('id: "riseup"'),
  bankProviders.indexOf('id: "shavve"'),
);
requireText(
  riseupBlock.includes("budget:read") && riseupBlock.includes("balances:read"),
  "bank-providers RiseUp credential hint must list the read scopes",
);
requireText(
  !riseupBlock
    .split(/\r?\n/)
    .some((line) => line.includes("budget:write") && !line.includes("never requested")),
  "bank-providers hint advertises budget:write",
);

const sync = fs.readFileSync(path.join(ROOT, "src/server/riseup/sync.ts"), "utf8");
requireText(sync.includes("readRiseUpSnapshot"), "sync snapshot function is missing");
requireText(sync.includes("benchmarks === true"), "snapshot benchmarks must be opt-in");
requireText(!sync.includes("budget:write"), "sync must never reference budget:write");
requireText(sync.includes("forbidden"), "snapshot must treat 403 as a per-scope gap");

if (issues.length > 0) {
  console.error("check:riseup-contract failed:");
  for (const issue of issues) console.error(`- ${issue}`);
  process.exit(1);
}
console.log(
  `check:riseup-contract: ${endpointPaths.length} endpoints, ${scopes.length} read scopes, 401/403/429 handling and opt-in benchmarks verified.`,
);
