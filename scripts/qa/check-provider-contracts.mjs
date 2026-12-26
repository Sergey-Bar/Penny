#!/usr/bin/env node
/**
 * Provider contract gate (BUG-22 and the provider rules in docs/connections.md):
 *   - every `available` registry provider has an API read mode, an auth method and an adapter wired
 *     in the sync orchestrator;
 *   - RiseUp is described truthfully everywhere: official read-only MCP/Exposed API with a
 *     Personal Access Token, 30-day tokens, 60/min + 1000/day, never "no personal API";
 *   - the RiseUp adapter keeps the context/feedback tools denied;
 *   - the provider contract tests (RiseUp, Shavve, Moneytor, Financy, scraper export) pass.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
const problems = [];
const fail = (message) => problems.push(message);

const registry = read("src/server/aggregators/registry.ts");
const orchestrator = read("src/server/sync/orchestrator.ts");
const byop = read("src/server/aggregators/byop.ts");
const blocks = [...registry.matchAll(/\{\s*\n\s*id: "([a-z0-9_-]+)",[\s\S]*?\n\s*\},/g)];
for (const [block, id] of blocks) {
  const status = /status: "([a-z-]+)"/.exec(block)?.[1];
  const readMode = /readMode: "([a-z]+)"/.exec(block)?.[1];
  const auth = /auth: "([a-z_]+)"/.exec(block)?.[1];
  if (status !== "available") continue;
  if (readMode !== "api" && readMode !== "both")
    fail(`registry provider ${id} is available but has readMode ${readMode}`);
  if (!auth || auth === "none") fail(`registry provider ${id} is available but has no auth method`);
  const byopWired =
    /bringYourOwn: true/.test(block) &&
    byop.includes(`"${id}"`) &&
    orchestrator.includes("isByopProvider(provider)");
  if (!orchestrator.includes(`"${id}"`) && !byopWired)
    fail(`registry provider ${id} is available but the orchestrator has no branch for it`);
}

const riseupBlock = blocks.find(([, id]) => id === "riseup")?.[0] ?? "";
if (!riseupBlock) fail("registry has no riseup entry");
else {
  for (const needle of [
    'auth: "api_key"',
    'status: "available"',
    'readMode: "api"',
    "tokenLifetimeDays: 30",
    "perHour: 3600",
    "perDay: 1000",
    "not a partnership or endorsement",
  ])
    if (!riseupBlock.includes(needle)) fail(`riseup registry entry misses: ${needle}`);
  const scopes = /scopes: \[([^\]]*)\]/.exec(riseupBlock)?.[1] ?? "";
  if (!scopes.includes('"budget:read"')) fail("riseup registry entry misses: budget:read scope");
  if (scopes.includes(":write")) fail("riseup registry entry lists a write scope");
  for (const scope of [
    "balances:read",
    "mortgages:read",
    "loans:read",
    "savings-investments:read",
  ]) {
    if (!scopes.includes(`"${scope}"`)) fail(`riseup registry entry misses: ${scope} scope`);
  }
  if (/importOnly: true/.test(riseupBlock)) fail("riseup registry entry is still importOnly");
}

const providers = read("src/lib/types/bank-providers.ts");
if (!/id: "riseup"[\s\S]*?riseup_pat_/.test(providers))
  fail("bank-providers.ts has no riseup entry with the riseup_pat_ token field");
if (!/id: "riseup"[\s\S]*?usesApi: true/.test(providers))
  fail("bank-providers.ts riseup entry must be usesApi: true");

const client = read("src/server/riseup/client.ts");
for (const tool of ["get_riseup_context", "send_riseup_feedback"])
  if (!client.includes(`"${tool}"`)) fail(`RiseUp adapter does not deny ${tool}`);
if (!/RISEUP_DENIED_TOOLS/.test(client))
  fail("RiseUp client has no deny list for get_riseup_context / send_riseup_feedback");
if (!fs.existsSync(path.join(ROOT, "src/server/riseup/map.ts")))
  fail("src/server/riseup/map.ts is missing");
if (!fs.existsSync(path.join(ROOT, "tests/riseup.test.ts")))
  fail("tests/riseup.test.ts is missing");

const docs = [
  ["docs/open-banking-providers.md", /RiseUp[\s\S]{0,120}(PAT|Personal Access Token)/i],
  ["docs/connections.md", /RiseUp[\s\S]{0,160}Personal Access Token/i],
];
for (const [rel, proof] of docs) {
  if (!fs.existsSync(path.join(ROOT, rel))) {
    fail(`${rel} is missing`);
    continue;
  }
  const text = read(rel);
  if (!proof.test(text)) fail(`${rel} does not describe RiseUp's PAT read-only API`);
}

const stale = /RiseUp[^\n]{0,120}(no (normal )?personal API|אין API)/i;
const skip = new Set(["whats-new-releases.mjs", "ru-translations.json", "GAP-REGISTER.md"]);
function walk(dir) {
  for (const entry of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    if (entry.name === "node_modules") continue;
    const rel = `${dir}/${entry.name}`;
    if (entry.isDirectory()) walk(rel);
    else if (/\.(md|mjs|partial)$/.test(entry.name) && !skip.has(entry.name)) {
      const text = fs.readFileSync(path.join(ROOT, rel), "utf8");
      for (const line of text.split(/\r?\n/))
        if (stale.test(line))
          fail(`${rel} still claims RiseUp has no personal API: ${line.slice(0, 120)}`);
    }
  }
}
walk("docs");
walk("scripts/site/content");

const built = [
  ["website/compare-riseup.html", /Personal Access Token/],
  ["website/en/compare-riseup.html", /Personal Access Token/],
  ["website/feature-bank-sync.html", /Personal Access Token/],
  ["website/en/feature-bank-sync.html", /Personal Access Token/],
];
for (const [rel, proof] of built) {
  const full = path.join(ROOT, rel);
  if (!fs.existsSync(full)) continue;
  if (!proof.test(fs.readFileSync(full, "utf8")))
    fail(`${rel} was not rebuilt with the RiseUp PAT copy`);
}

if (problems.length) {
  for (const problem of problems) console.error(`check:provider-contracts: ${problem}`);
  console.error(`check:provider-contracts: ${problems.length} problem(s).`);
  process.exit(1);
}

const tests = [
  "tests/riseup.test.ts",
  "tests/shavve-mcp.test.ts",
  "tests/moneytor-client.test.ts",
  "tests/financy-client.test.ts",
  "tests/scraper-export-import.test.ts",
  "tests/prompt-injection.test.ts",
];
const run = spawnSync(
  process.execPath,
  [path.join(ROOT, "node_modules/vitest/vitest.mjs"), "run", "--project", "unit", ...tests],
  { cwd: ROOT, stdio: "inherit", env: { ...process.env, FORCE_COLOR: "0" } },
);
if (run.status !== 0) {
  console.error("check:provider-contracts: provider contract tests failed");
  process.exit(run.status ?? 1);
}
console.log("check:provider-contracts: registry, RiseUp truth, deny list and contract tests pass.");
