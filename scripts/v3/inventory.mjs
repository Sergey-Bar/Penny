#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";

/**
 * v3.0 inventory: the frozen v2.2 schema, the API surface and the screen surface.
 *
 * The plan freezes SQLite at v2.2.0 and derives the Postgres baseline from it. This script replays
 * every SQL migration into an in-memory SQLite database, reads sqlite_master and PRAGMA metadata,
 * and records the TypeScript route surface next to it. It never opens the live data directory.
 *
 * Usage:
 *   node scripts/v3/inventory.mjs            write docs/v3/inventory.md and qa/reports/v3-inventory.json
 *   node scripts/v3/inventory.mjs --check    fail when the committed inventory is stale
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const AS_OF = "2026-12-13";
const MIGRATIONS_DIR = path.join(ROOT, "src", "server", "db", "migrations");
const API_DIR = path.join(ROOT, "src", "app", "api");
const APP_DIR = path.join(ROOT, "src", "app");
const JSON_PATH = path.join(ROOT, "qa", "reports", "v3-inventory.json");
const MD_PATH = path.join(ROOT, "docs", "v3", "inventory.md");

const check = process.argv.includes("--check");

function walk(dir, filter, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, filter, out);
    else if (filter(full)) out.push(full);
  }
  return out;
}

function routeFromPage(file) {
  const rel = path.relative(APP_DIR, path.dirname(file)).split(path.sep).join("/");
  const clean = rel
    .split("/")
    .filter((part) => part && !/^\(.*\)$/.test(part))
    .join("/");
  return clean ? `/${clean}` : "/";
}

function readMigrations() {
  return fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((file) => file.endsWith(".sql"))
    .sort((a, b) => a.localeCompare(b));
}

function readSchema() {
  const db = new Database(":memory:");
  db.pragma("foreign_keys = ON");
  const migrations = readMigrations();
  for (const file of migrations) {
    const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), "utf8").replace(/\r\n/g, "\n");
    db.exec(sql);
  }

  const objects = db
    .prepare(
      `SELECT type, name, tbl_name, sql
         FROM sqlite_master
        WHERE type IN ('table', 'view', 'trigger', 'index')
          AND name NOT LIKE 'sqlite_%'
        ORDER BY type, name`,
    )
    .all();

  const columns = db.prepare("SELECT name FROM pragma_table_info(?) ORDER BY cid");
  const foreignKeys = db.prepare("SELECT * FROM pragma_foreign_key_list(?)");
  const indexQuery = db.prepare("SELECT name FROM pragma_index_list(?)");

  const tables = objects
    .filter((row) => row.type === "table")
    .map((row) => {
      const cols = columns.all(row.name).map((col) => col.name);
      const fks = foreignKeys.all(row.name).map((fk) => ({
        from: fk.from,
        table: fk.table,
        to: fk.to,
      }));
      let indexNames = [];
      try {
        indexNames = indexQuery
          .all(row.name)
          .map((index) => index.name)
          .filter(Boolean);
      } catch {
        indexNames = [];
      }
      return {
        name: row.name,
        columns: cols,
        foreignKeys: fks,
        indexes: [...new Set(indexNames)].sort(),
      };
    });

  const views = objects.filter((row) => row.type === "view").map((row) => row.name);
  const triggers = objects.filter((row) => row.type === "trigger").map((row) => row.name);
  const indexes = objects.filter((row) => row.type === "index").map((row) => row.name);

  db.close();
  return { migrations, tables, views, triggers, indexes };
}

function readApi() {
  const files = walk(API_DIR, (file) => path.basename(file) === "route.ts");
  const routes = files.map((file) => {
    const rel = path.relative(APP_DIR, path.dirname(file)).split(path.sep).join("/");
    const route = `/${rel}`;
    const source = fs.readFileSync(file, "utf8");
    const methods = [
      ...new Set(
        [
          ...source.matchAll(
            /export\s+(?:async\s+)?(?:function|const)\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b/g,
          ),
        ].map((match) => match[1]),
      ),
    ].sort();
    return { route, file: path.relative(ROOT, file).split(path.sep).join("/"), methods };
  });
  routes.sort((a, b) => a.route.localeCompare(b.route));
  return routes;
}

function readPages() {
  const files = walk(APP_DIR, (file) => path.basename(file) === "page.tsx");
  const pages = files.map((file) => {
    const route = routeFromPage(file);
    const source = fs.readFileSync(file, "utf8");
    const redirects = [
      ...source.matchAll(/permanentRedirect\(\s*["'`]([^"'`]+)["'`]/g),
      ...source.matchAll(/(?<!permanent)redirect\(\s*["'`]([^"'`]+)["'`]/g),
    ].map((match) => match[1]);
    const executableLines = source
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith("//") && !line.startsWith("import "));
    return {
      route,
      file: path.relative(ROOT, file).split(path.sep).join("/"),
      redirect: redirects[0] ?? null,
      redirects,
      redirectOnly: redirects.length > 0 && executableLines.length <= 12,
      dynamic: /\[[^\]]+\]/.test(route),
    };
  });
  pages.sort((a, b) => a.route.localeCompare(b.route));
  return pages;
}

function readNavHrefs() {
  const file = path.join(ROOT, "src", "lib", "navigation.ts");
  const source = fs.readFileSync(file, "utf8");
  return [...new Set([...source.matchAll(/item\(\s*"([^"]+)"/g)].map((match) => match[1]))].sort();
}

function buildReport() {
  const schema = readSchema();
  const api = readApi();
  const pages = readPages();
  const nav = readNavHrefs();
  const methods = api.reduce((counts, route) => {
    for (const method of route.methods) counts[method] = (counts[method] ?? 0) + 1;
    return counts;
  }, {});
  return {
    asOf: AS_OF,
    source:
      "src/server/db/migrations replayed into in-memory SQLite; src/app routes; src/lib/navigation.ts",
    migrations: schema.migrations.length,
    migrationNames: schema.migrations,
    schema: {
      tables: schema.tables,
      views: schema.views,
      triggers: schema.triggers,
      indexes: schema.indexes,
    },
    api: { routeCount: api.length, methods, routes: api },
    pages: {
      pageCount: pages.length,
      redirectCount: pages.filter((page) => page.redirectOnly).length,
      pages,
    },
    navigation: { hrefCount: nav.length, hrefs: nav },
  };
}

function tableRows(report) {
  return report.schema.tables
    .map((table) => {
      const fks = table.foreignKeys.length;
      const indexes = table.indexes.length;
      return `| \`${table.name}\` | ${table.columns.length} | ${fks} | ${indexes} |`;
    })
    .join("\n");
}

function apiSummary(report) {
  const groups = new Map();
  for (const route of report.api.routes) {
    const parts = route.route.split("/").filter(Boolean);
    const group = parts[0] === "api" ? (parts[1] ?? "root") : parts[0];
    groups.set(group, (groups.get(group) ?? 0) + 1);
  }
  return [...groups.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([group, count]) => `| \`/api/${group === "root" ? "" : group}\` | ${count} |`)
    .join("\n");
}

function renderMarkdown(report) {
  const methodList = Object.entries(report.api.methods)
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([method, count]) => `${method} ${count}`)
    .join(" · ");
  return `# Penny v3.0 inventory

**As of:** ${report.asOf} · **Source:** \`${report.source}\` · **Generated by:** \`npm run v3:inventory\`

This is the frozen v2.2 surface the v3.0 plan migrates. It is generated from the repository, not typed
by hand. \`npm run check:v3:inventory\` fails when the committed copy is stale.

## Counts

| Surface | Count |
|---|---:|
| SQL migrations | ${report.migrations} |
| Tables | ${report.schema.tables.length} |
| Views | ${report.schema.views.length} |
| Triggers | ${report.schema.triggers.length} |
| Indexes | ${report.schema.indexes.length} |
| API route files | ${report.api.routeCount} |
| API methods | ${methodList} |
| Pages | ${report.pages.pageCount} |
| Thin redirect pages | ${report.pages.redirectCount} |
| Navigation hrefs | ${report.navigation.hrefCount} |

The plan's planning baseline named 130 migrations, 73 screens and 85 APIs. The repository is the source
of truth: every route file, page and table is listed here, including pages that are redirects and API
routes that expose more than one method.

## Migration files

${report.migrationNames.map((name) => `- \`${name}\``).join("\n")}

## Tables

| Table | Columns | Foreign keys | Indexes |
|---|---:|---:|---:|
${tableRows(report)}

## Views and triggers

| Kind | Names |
|---|---|
| Views | ${report.schema.views.map((name) => `\`${name}\``).join(", ")} |
| Triggers | ${report.schema.triggers.map((name) => `\`${name}\``).join(", ")} |

## API surface

| Area | Route files |
|---|---:|
${apiSummary(report)}

<details>
<summary>All API routes and methods</summary>

| Route | Methods |
|---|---|
${report.api.routes.map((route) => `| \`${route.route}\` | ${route.methods.join(", ") || "—"} |`).join("\n")}

</details>

## Screen surface

| Route | File | Redirect |
|---|---|---|
${report.pages.pages.map((page) => `| \`${page.route}\` | \`${page.file}\` | ${page.redirects.map((target) => `\`${target}\``).join(", ")} |`).join("\n")}

## Navigation hrefs

${report.navigation.hrefs.map((href) => `- \`${href}\``).join("\n")}
`;
}

const report = buildReport();
const json = `${JSON.stringify(report, null, 2)}\n`;
const markdown = renderMarkdown(report);

if (check) {
  const problems = [];
  if (!fs.existsSync(JSON_PATH)) problems.push(`missing ${path.relative(ROOT, JSON_PATH)}`);
  else if (fs.readFileSync(JSON_PATH, "utf8").replace(/\r\n/g, "\n") !== json)
    problems.push("qa/reports/v3-inventory.json is stale");
  if (!fs.existsSync(MD_PATH)) problems.push(`missing ${path.relative(ROOT, MD_PATH)}`);
  else if (fs.readFileSync(MD_PATH, "utf8").replace(/\r\n/g, "\n") !== markdown)
    problems.push("docs/v3/inventory.md is stale");
  if (problems.length > 0) {
    console.error(`check:v3:inventory: ${problems.join("; ")}`);
    console.error("Run: npm run v3:inventory");
    process.exit(1);
  }
  console.log(
    `check:v3:inventory: ok — ${report.migrations} migrations, ${report.schema.tables.length} tables, ${report.api.routeCount} API routes, ${report.pages.pageCount} pages`,
  );
} else {
  fs.mkdirSync(path.dirname(JSON_PATH), { recursive: true });
  fs.mkdirSync(path.dirname(MD_PATH), { recursive: true });
  fs.writeFileSync(JSON_PATH, json);
  fs.writeFileSync(MD_PATH, markdown);
  console.log(
    `v3:inventory: wrote ${path.relative(ROOT, JSON_PATH)} and ${path.relative(ROOT, MD_PATH)} — ${report.migrations} migrations, ${report.schema.tables.length} tables, ${report.api.routeCount} API routes, ${report.pages.pageCount} pages`,
  );
}
