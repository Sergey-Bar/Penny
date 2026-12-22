#!/usr/bin/env node
/**
 * BUG-21 gate: one truthful MCP story on every surface.
 *
 * The code exposes five draft tools behind the opt-in mcp_write flag (off by default). Public
 * copy used to say "read-only, no tool writes", which contradicted the app. This gate pins:
 *   - the five draft tool names in the server, the MCP server script and both migrations;
 *   - the proxy allow-list for drafts;
 *   - the docs, settings copy and current site content describing reads by default, opt-in drafts,
 *     approval in the Inbox, and no delete / money movement / settings / credentials;
 *   - no unqualified "no tool writes" / "every tool is read-only" claim on current MCP surfaces.
 *
 * Run after `npm run site:build` for the built-page checks:  npm run check:mcp-parity
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
const problems = [];
const fail = (message) => problems.push(message);

/** Names inside the array literal assigned to a const declaration. */
function namesInArray(source, declaration) {
  const start = source.indexOf(declaration);
  if (start < 0) return [];
  const equals = source.indexOf("=", start);
  const open = source.indexOf("[", equals);
  const close = source.indexOf("]", open);
  if (equals < 0 || open < 0 || close < 0) return [];
  return [...source.slice(open, close).matchAll(/["'`]([a-z_]+)["'`]/g)].map((m) => m[1]);
}

const serverTools = namesInArray(
  read("src/server/lib/mcp-write-contract.ts"),
  "export const MCP_WRITE_TOOLS",
);
const scriptTools = namesInArray(read("scripts/mcp.mjs"), "export const WRITE_TOOL_NAMES");
const expected = [
  "penny_set_category",
  "penny_add_transaction",
  "penny_create_rule",
  "penny_add_note",
  "penny_add_tag",
];

if (JSON.stringify(serverTools) !== JSON.stringify(expected))
  fail(`src/server/lib/mcp-write.ts MCP_WRITE_TOOLS is ${JSON.stringify(serverTools)}`);
if (JSON.stringify(scriptTools) !== JSON.stringify(serverTools))
  fail(`scripts/mcp.mjs WRITE_TOOL_NAMES (${scriptTools.length}) differs from the server list`);

const sqliteMigration = read("src/server/db/migrations/125_mcp_drafts.sql");
for (const tool of expected)
  if (!sqliteMigration.includes(`'${tool}'`)) fail(`125_mcp_drafts.sql misses ${tool}`);

const pgBaseline = "packages/db/migrations-postgres/0001_baseline.sql";
const pgRls = "packages/db/migrations-postgres/0003_rls.sql";
if (!fs.existsSync(path.join(ROOT, pgBaseline))) {
  fail(`${pgBaseline} is missing (MCP drafts must exist in PostgreSQL for the v3 runtime)`);
} else {
  const sql = read(pgBaseline);
  if (!/CREATE TABLE IF NOT EXISTS "mcp_drafts"/.test(sql))
    fail(`${pgBaseline} has no mcp_drafts table`);
  for (const tool of expected) if (!sql.includes(`'${tool}'`)) fail(`${pgBaseline} misses ${tool}`);
  const rls = fs.existsSync(path.join(ROOT, pgRls)) ? read(pgRls) : "";
  if (!/ROW LEVEL SECURITY/.test(rls) || !/mcp_drafts/.test(rls))
    fail(`${pgRls} does not enable row level security on mcp_drafts`);
}
if (!fs.existsSync(path.join(ROOT, "src/app/api/v3/mcp/drafts/route.ts")))
  fail("the v3 /api/v3/mcp/drafts route is missing");
if (!fs.existsSync(path.join(ROOT, "src/app/api/v3/mcp/drafts/[id]/route.ts")))
  fail("the v3 /api/v3/mcp/drafts/[id] route is missing");

const proxy = read("src/proxy.ts");
if (!proxy.includes('MCP_WRITE_PATHS: ReadonlySet<string> = new Set(["/api/mcp/drafts"])'))
  fail("src/proxy.ts no longer scopes the MCP write token to /api/mcp/drafts");
if (!proxy.includes("PATCH") || !proxy.includes("MCP_DRAFT_PATH"))
  fail("src/proxy.ts does not allow PATCH on /api/mcp/drafts/:id for the MCP token");

const docs = read("docs/mcp.md");
const docsLower = docs.toLowerCase();
if (!docsLower.includes("read-only by default"))
  fail('docs/mcp.md must say "Read-only by default"');
if (!docsLower.includes("opt-in") || !docsLower.includes("penny_suggest_write"))
  fail("docs/mcp.md must describe the opt-in draft tool penny_suggest_write");
for (const tool of expected) if (!docs.includes(tool)) fail(`docs/mcp.md does not list ${tool}`);
if (!docsLower.includes("approve") || !docsLower.includes("no delete"))
  fail("docs/mcp.md must state approval in the Inbox and that there is no delete");
if (/there is no tool that writes, categorizes/i.test(docs))
  fail("docs/mcp.md still carries the old unqualified read-only sentence");

const security = read("docs/security.md").toLowerCase();
if (!security.includes("read-only by default") || !security.includes("mcp_drafts"))
  fail("docs/security.md must describe reads by default and mcp_drafts");

const settingsEn = JSON.parse(read("src/i18n/messages/en.json")).mcpWrite ?? {};
const settingsHe = JSON.parse(read("src/i18n/messages/he.json")).mcpWrite ?? {};
const join = (value) => Object.values(value).join(" ").toLowerCase();
if (!/draft/.test(join(settingsEn)) || !/approve/.test(join(settingsEn)))
  fail("en settings copy for mcpWrite must mention drafts and approval");
if (!/טיוט/.test(join(settingsHe)) || !/אישור/.test(join(settingsHe)))
  fail("he settings copy for mcpWrite must mention drafts and approval");
if (!/never|no delete/.test(join(settingsEn)) || !/אסור|מחיקה/.test(join(settingsHe)))
  fail(
    "settings copy for mcpWrite must list what is never allowed (delete, money, settings, credentials)",
  );

// Current content files must not repeat the old contradiction. Release notes are dated history.
const contentDir = path.join(ROOT, "scripts/site/content");
const forbidden = [
  /every tool is read-only/i,
  /no tool writes, categorizes/i,
  /אין כלי שכותב, מסווג/,
  /השרת קורא בלבד, ואין בו כלי/,
  /no tool that changes, syncs or deletes/i,
  /כל הכלים בקריאה בלבד\.\s*<\/a>/,
];
for (const name of fs.readdirSync(contentDir)) {
  if (!name.endsWith(".mjs") || name === "whats-new-releases.mjs") continue;
  const text = fs.readFileSync(path.join(contentDir, name), "utf8");
  for (const pattern of forbidden)
    if (pattern.test(text)) fail(`scripts/site/content/${name} repeats an outdated ${pattern}`);
}

// Built pages (when present) must mention the opt-in in both languages.
const pages = [
  ["website/feature-ai-mcp.html", /כתיבת MCP|טיוטות/],
  ["website/en/feature-ai-mcp.html", /MCP write|draft/i],
  ["website/docs-ai-and-mcp.html", /כתיבת MCP|טיוטות/],
  ["website/en/docs-ai-and-mcp.html", /MCP write|draft/i],
  ["website/faq.html", /כתיבת MCP|טיוטות/],
  ["website/en/faq.html", /MCP write|draft/i],
];
for (const [rel, proof] of pages) {
  const full = path.join(ROOT, rel);
  if (!fs.existsSync(full)) continue;
  const html = fs.readFileSync(full, "utf8");
  if (!proof.test(html)) fail(`${rel} was not rebuilt with the opt-in draft copy`);
  if (/אין כלי שכותב|no tool writes|every tool is read-only/i.test(html))
    fail(`${rel} still claims no tool writes on MCP`);
}

if (problems.length) {
  for (const problem of problems) console.error(`check:mcp-parity: ${problem}`);
  console.error(`check:mcp-parity: ${problems.length} problem(s).`);
  process.exit(1);
}
console.log(
  `check:mcp-parity: 5 draft tools match across server, script, migrations and ${pages.length} public surfaces.`,
);
