#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";

/**
 * Generate the PostgreSQL 17 baseline from the frozen v2.2 SQLite schema.
 *
 * The source is the migration set, replayed into an in-memory SQLite database. The generator owns
 * the mechanical type map and a small, explicit set of semantic overrides; the output is committed
 * and reviewed like any migration. Run it after a source schema change:
 *
 *   node scripts/v3/generate-baseline.mjs
 *   node scripts/v3/generate-baseline.mjs --check
 *
 * Handwritten siblings (views, triggers) are not generated and must be reviewed separately.
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const MIGRATIONS_DIR = path.join(ROOT, "src", "server", "db", "migrations");
const OUT_DIR = path.join(ROOT, "packages", "db", "migrations-postgres");
const BASELINE_PATH = path.join(OUT_DIR, "0001_baseline.sql");
const RLS_PATH = path.join(OUT_DIR, "0003_rls.sql");
const MANIFEST_PATH = path.join(ROOT, "packages", "db", "schema", "sqlite-manifest.json");

// Databases already ran 0001 with this checksum: a later SQLite migration gets its own Postgres file.
const LAST_BASELINE_MIGRATION = "132_member_budgets.sql";

const check = process.argv.includes("--check");

const MONEY_2 = new Set([
  "account_balances.balance",
  "account_balances.drift",
  "asset_snapshots.value_ils",
  "asset_snapshots.cost_basis_ils",
  "asset_snapshots.value_native",
  "assets.manual_value",
  "assets.cost_basis",
  "assets.fee_deposit",
  "assets.fee_balance",
  "assets.monthly_deposit",
  "assets.monthly_payment",
  "assets.purchase_price",
  "assets.cost_fx",
  "budget_lines.base_amount",
  "budget_lines.carry_in",
  "budget_lines.moves",
  "budget_lines.goal_amount",
  "budgets.monthly_amount",
  "care_costs.amount",
  "care_costs.benefit",
  "child_support.base_monthly",
  "child_support_payments.amount",
  "commitments.amount",
  "commitments.previous_amount",
  "decision_log.expected_impact",
  "expense_shares.amount",
  "external_payments.amount",
  "goal_links.contribution",
  "goals.target_amount",
  "goals.saved_amount",
  "holding_trades.price",
  "holding_trades.fee",
  "import_batches.balance_value",
  "insurance_policies.monthly_premium",
  "insurance_policies.coverage",
  "insurance_policies.deductible",
  "manual_recurring.amount",
  "member_budgets.monthly_amount",
  "metrics_daily.sum",
  "net_worth_daily.net_worth",
  "net_worth_manual.net_worth",
  "pension_reports.total_savings",
  "periodic_expenses.amount",
  "periodic_expenses.saved_so_far",
  "person_loan_events.amount",
  "person_loans.principal",
  "planned_items.amount",
  "price_alerts.price",
  "resource_snapshots.net_worth",
  "resource_snapshots.liquid_value",
  "resource_snapshots.locked_value",
  "resource_snapshots.household_share",
  "savings_done.yearly",
  "settle_entries.amount",
  "tax_dividends.gross_ils",
  "tax_dividends.tax_withheld_ils",
  "tax_lots.cost_ils",
  "tax_lots.fees_ils",
  "tax_sales.proceeds_ils",
  "tax_sales.fees_ils",
  "transactions.original_amount",
  "transactions.charged_amount",
]);

const DECIMAL = new Map([
  ["accounts.ownership_share_pct", "numeric(7,4)"],
  ["assets.interest_rate", "numeric(9,6)"],
  ["assets.ownership_share_pct", "numeric(7,4)"],
  ["assets.rooms", "numeric(6,2)"],
  ["assets.size_m2", "numeric(10,2)"],
  ["child_support.annual_index_pct", "numeric(9,6)"],
  ["document_inbox.confidence", "numeric(5,4)"],
  ["external_payments.household_share_pct", "numeric(7,4)"],
  ["goal_account_links.share_pct", "numeric(7,4)"],
  ["pip_memory.confidence", "numeric(5,4)"],
  ["tax_lots.cpi_factor", "numeric(18,6)"],
  ["tax_sales.cpi_factor", "numeric(18,6)"],
  ["tax_sales.withholding_pct", "numeric(7,4)"],
  ["transactions.category_confidence", "numeric(5,4)"],
]);

const QUANTITY = new Set([
  "assets.quantity",
  "holding_trades.quantity",
  "tax_lots.quantity",
  "tax_sales.quantity",
]);

const GENERATED = new Map([
  [
    "transactions.personal_amount",
    {
      type: "numeric(18,2)",
      expression:
        "CASE WHEN business_share_pct > 0 THEN ROUND(charged_amount * (100 - business_share_pct) / 100.0, 2) ELSE charged_amount END",
    },
  ],
]);

const BOOLEAN = new Set([
  "accounts.archived",
  "accounts.is_manual",
  "app_users.disabled",
  "app_users.is_admin",
  "app_users.totp_enabled",
  "assets.is_liability",
  "assets.liquid",
  "bank_credentials.requires_manual_two_factor",
  "budgets.is_auto",
  "categories.vat_deductible",
  "document_inbox.consent",
  "document_inbox.used_ai",
  "goal_rules.automatic",
  "goal_rules.enabled",
  "insurance_policies.archived",
  "pip_consents.granted",
  "price_alerts.active",
  "rules.enabled",
  "rules.stop_on_match",
  "transfer_destinations.archived",
  "transfer_destinations.tracked",
  "webhook_endpoints.active",
  "transaction_tasks.done",
  "transactions.is_excluded",
  "transactions.needs_review",
  "transactions.pairing_locked",
  "workspaces.is_demo",
]);

const JSON_COLUMNS = new Set([
  "api_tokens.scopes_json",
  "assets.details",
  "audit_log.after_json",
  "audit_log.before_json",
  "control_audit.after_json",
  "control_audit.before_json",
  "document_inbox.extraction_json",
  "document_inbox.result_json",
  "flow_matches.before_json",
  "funds_cache.payload",
  "idempotency_keys.response_json",
  "import_batch_rows.raw_json",
  "import_batches.header_json",
  "import_batches.mapping_json",
  "import_profiles.profile_json",
  "insight_snapshots.payload_json",
  "jobs.payload_json",
  "jobs.state_json",
  "mcp_drafts.args_json",
  "mcp_drafts.undo_json",
  "metrics_daily.labels_json",
  "pip_approvals.payload_json",
  "pip_briefings.payload_json",
  "pip_consents.scopes_json",
  "pip_eval_runs.payload_json",
  "pip_memory.value_json",
  "pip_messages.evidence_json",
  "pip_tool_calls.arguments_json",
  "pip_tool_calls.result_json",
  "property_index_cache.payload",
  "quotes_cache.payload",
  "reconcile_undo.before_json",
  "resource_snapshots.detail_json",
  "rules.actions_json",
  "rules.conditions_json",
  "runtime_locks.meta_json",
  "transaction_edit_history.after_json",
  "transaction_edit_history.before_json",
  "transactions.category_reasons_json",
  "webhook_endpoints.events_json",
]);

// Columns added as PG-only migrations whose type differs from the SQLite mapping.
const TEXT_COLUMNS = new Set(["webhook_deliveries.last_error"]);
const DOUBLE_COLUMNS = new Set([
  "watch_only_wallets.balance",
  "watch_only_wallets.price_usd",
  "watch_only_wallets.value_usd",
]);

const DATE_NAMES =
  /^(date|as_of|period_start|period_end|start_date|end_date|due_date|.*_date|date_.*)$/i;
const TIMESTAMP_NAMES = /^(.*_at|time|timestamp|started|completed|created|updated|last_.*)$/i;

function quote(name) {
  return `"${String(name).replace(/"/g, '""')}"`;
}

function key(table, column) {
  return `${table}.${column}`;
}

function readMigrations() {
  return fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((file) => file.endsWith(".sql") && file <= LAST_BASELINE_MIGRATION)
    .sort((a, b) => a.localeCompare(b));
}

function extractCall(sql, keyword) {
  const calls = [];
  const pattern = new RegExp(`\\b${keyword}\\s*\\(`, "gi");
  while (pattern.exec(sql)) {
    let depth = 1;
    let index = pattern.lastIndex;
    const start = index;
    while (index < sql.length && depth > 0) {
      const char = sql[index];
      if (char === "(") depth += 1;
      else if (char === ")") depth -= 1;
      index += 1;
    }
    if (depth === 0) calls.push(sql.slice(start, index - 1).trim());
  }
  return calls;
}

function normalizeCheck(table, content) {
  if (
    /\b(strftime|julianday|typeof|glob|instr|substr|printf|json_extract|json_valid)\s*\(/i.test(
      content,
    )
  ) {
    return null;
  }
  let text = content.replace(/datetime\s*\(\s*'now'\s*\)/gi, "now()");
  text = text.replace(/date\s*\(\s*'now'\s*\)/gi, "CURRENT_DATE");
  const booleans = new Set(
    [...BOOLEAN]
      .filter((entry) => entry.startsWith(`${table}.`))
      .map((entry) => entry.split(".")[1]),
  );
  for (const column of booleans) {
    const quoted = quote(column);
    const name = column.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    text = text.replace(
      new RegExp(`\\b${name}\\s+IN\\s*\\(\\s*0\\s*,\\s*1\\s*\\)`, "gi"),
      `${quoted} IN (false, true)`,
    );
    text = text.replace(new RegExp(`\\b${name}\\s*=\\s*0\\b`, "gi"), `${quoted} = false`);
    text = text.replace(new RegExp(`\\b${name}\\s*=\\s*1\\b`, "gi"), `${quoted} = true`);
  }
  return text.trim();
}

function mapType(table, column, sqliteType, isPk) {
  const entry = key(table, column);
  const type = String(sqliteType || "").toUpperCase();
  if (isPk) {
    if (/INT/.test(type)) return { pg: "bigint", identity: true };
    return { pg: "text", identity: false };
  }
  if (/INT/.test(type)) {
    if (BOOLEAN.has(entry)) return { pg: "boolean" };
    if (/(^|_)id$/.test(column) || column === "id") return { pg: "bigint" };
    return { pg: "integer" };
  }
  if (/REAL|FLOAT|DOUBLE|NUMERIC|DECIMAL/.test(type)) {
    if (DOUBLE_COLUMNS.has(entry)) return { pg: "double precision" };
    if (MONEY_2.has(entry)) return { pg: "numeric(18,2)" };
    if (DECIMAL.has(entry)) return { pg: DECIMAL.get(entry) };
    if (QUANTITY.has(entry)) return { pg: "numeric(28,8)" };
    return { pg: "numeric(20,6)" };
  }
  if (/BLOB/.test(type)) return { pg: "bytea" };
  if (/TEXT|CHAR|CLOB|VARCHAR/.test(type) || !type) {
    if (JSON_COLUMNS.has(entry)) return { pg: "jsonb" };
    if (TEXT_COLUMNS.has(entry)) return { pg: "text" };
    if (DATE_NAMES.test(column) && column !== "date_from" && column !== "date_to")
      return { pg: "date" };
    if (DATE_NAMES.test(column)) return { pg: "date" };
    if (TIMESTAMP_NAMES.test(column)) return { pg: "timestamptz" };
    return { pg: "text" };
  }
  return { pg: "text" };
}

function mapDefault(table, column, sqliteDefault, pgType) {
  if (sqliteDefault === null || sqliteDefault === undefined) return "";
  let text = String(sqliteDefault).trim();
  if (!text || text.toUpperCase() === "NULL") return "";
  if (/^datetime\s*\(\s*'now'\s*\)$/i.test(text)) return "DEFAULT now()";
  if (/^date\s*\(\s*'now'\s*\)$/i.test(text)) return "DEFAULT CURRENT_DATE";
  if (/^CURRENT_TIMESTAMP$/i.test(text)) return "DEFAULT now()";
  if (/^unixepoch\s*\(\s*\)$/i.test(text)) return "";
  const unwrapped = text.replace(/^\((.*)\)$/, "$1").trim();
  if (pgType === "boolean" && /^[01]$/.test(unwrapped))
    return `DEFAULT ${unwrapped === "1" ? "true" : "false"}`;
  if (/^-?\d+(\.\d+)?$/.test(unwrapped) && /^(numeric|integer|bigint)/.test(pgType)) {
    return `DEFAULT ${unwrapped}`;
  }
  if (/^'.*'$/.test(unwrapped)) return `DEFAULT ${unwrapped}`;
  if (/^(TRUE|FALSE)$/i.test(unwrapped)) return `DEFAULT ${unwrapped.toLowerCase()}`;
  return "";
}

function readSourceSchema() {
  const db = new Database(":memory:");
  db.pragma("foreign_keys = ON");
  const migrations = readMigrations();
  for (const file of migrations) {
    db.exec(fs.readFileSync(path.join(MIGRATIONS_DIR, file), "utf8").replace(/\r\n/g, "\n"));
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
  const tables = objects.filter((object) => object.type === "table");
  const indexInfo = db.prepare("SELECT name FROM pragma_index_info(?)");
  const schema = tables.map((table) => {
    const columns = db.prepare("SELECT * FROM pragma_table_xinfo(?)").all(table.name);
    const fks = db.prepare("SELECT * FROM pragma_foreign_key_list(?)").all(table.name);
    const indexes = db.prepare("SELECT * FROM pragma_index_list(?)").all(table.name);
    const uniques = indexes
      .filter((index) => index.unique && index.origin === "u")
      .map((index) => indexInfo.all(index.name).map((row) => row.name))
      .filter((columns) => columns.length > 0 && columns.every((name) => typeof name === "string"));
    return { name: table.name, sql: table.sql, columns, fks, indexes, uniques };
  });
  const indexes = objects.filter((object) => object.type === "index" && object.sql);
  const manifest = {
    migrations: migrations.length,
    tables: schema.map((table) => ({
      name: table.name,
      columns: table.columns.map((column) => ({
        name: column.name,
        type: column.type,
        notNull: Boolean(column.notnull),
        primaryKey: Boolean(column.pk),
        default: column.dflt_value,
        generated: column.hidden === 2 || column.hidden === 3,
      })),
      foreignKeys: table.fks.map((fk) => ({ from: fk.from, table: fk.table, to: fk.to })),
      uniques: table.uniques,
      indexes: table.indexes.map((index) => ({
        name: index.name,
        unique: Boolean(index.unique),
        origin: index.origin,
      })),
    })),
    views: objects.filter((object) => object.type === "view").map((object) => object.name),
    triggers: objects.filter((object) => object.type === "trigger").map((object) => object.name),
    indexes: indexes.map((index) => ({
      name: index.name,
      table: index.tbl_name,
      sql: index.sql.replace(/\r\n/g, "\n"),
    })),
  };
  db.close();
  return { schema, indexes: manifest.indexes, manifest };
}

function renderBaseline(schema, indexes) {
  const lines = [
    "-- Penny v3.0 PostgreSQL baseline",
    "-- Generated from src/server/db/migrations/*.sql by scripts/v3/generate-baseline.mjs.",
    "-- Do not edit by hand; run `npm run v3:baseline` and review the diff.",
    "-- SQLite is the source of this baseline and the rollback copy; it is not a runtime database.",
    "",
    "BEGIN;",
    "",
    "CREATE EXTENSION IF NOT EXISTS pgcrypto;",
    "CREATE EXTENSION IF NOT EXISTS pg_trgm;",
    "CREATE EXTENSION IF NOT EXISTS citext;",
    "",
  ];
  for (const table of schema) {
    const columns = table.columns;
    const singlePk = columns.filter((column) => column.pk);
    const isIdentityPk = singlePk.length === 1 && /INT/i.test(singlePk[0].type);
    const parts = [];
    for (const column of columns) {
      if (column.hidden === 2 || column.hidden === 3) {
        const generated = GENERATED.get(key(table.name, column.name));
        if (!generated)
          throw new Error(`Generated column without a definition: ${key(table.name, column.name)}`);
        parts.push(
          `${quote(column.name)} ${generated.type} GENERATED ALWAYS AS (${generated.expression}) STORED`,
        );
        continue;
      }
      const mapped = mapType(table.name, column.name, column.type, isIdentityPk && column.pk);
      let definition = `${quote(column.name)} ${mapped.pg}`;
      if (mapped.identity) definition += " GENERATED BY DEFAULT AS IDENTITY";
      if (column.notnull && !column.pk) definition += " NOT NULL";
      if (column.pk && isIdentityPk && singlePk[0].name === column.name)
        definition += " PRIMARY KEY";
      const defaultSql = mapDefault(table.name, column.name, column.dflt_value, mapped.pg);
      if (defaultSql && !mapped.identity) definition += ` ${defaultSql}`;
      parts.push(definition);
    }
    if (!isIdentityPk && singlePk.length > 0) {
      parts.push(`PRIMARY KEY (${singlePk.map((column) => quote(column.name)).join(", ")})`);
    }
    const checks = extractCall(table.sql, "CHECK")
      .map((check) => normalizeCheck(table.name, check))
      .filter(Boolean);
    for (const [index, check] of checks.entries()) {
      parts.push(`CONSTRAINT ${quote(`chk_${table.name}_${index + 1}`)} CHECK (${check})`);
    }
    const uniques = table.uniques;
    for (const [index, unique] of uniques.entries()) {
      parts.push(
        `CONSTRAINT ${quote(`uq_${table.name}_${index + 1}`)} UNIQUE (${unique.map(quote).join(", ")})`,
      );
    }
    lines.push(`CREATE TABLE IF NOT EXISTS ${quote(table.name)} (`);
    lines.push(parts.map((part) => `  ${part}`).join(",\n"));
    lines.push(");");
    lines.push("");
  }

  for (const table of schema) {
    for (const [index, fk] of table.fks.entries()) {
      const onDelete =
        fk.on_delete && fk.on_delete !== "NO ACTION" ? ` ON DELETE ${fk.on_delete}` : "";
      lines.push(
        `ALTER TABLE ${quote(table.name)} ADD CONSTRAINT ${quote(`fk_${table.name}_${index + 1}`)} ` +
          `FOREIGN KEY (${quote(fk.from)}) REFERENCES ${quote(fk.table)} (${quote(fk.to)})${onDelete} ` +
          "DEFERRABLE INITIALLY DEFERRED;",
      );
    }
  }
  lines.push("");

  for (const index of indexes) {
    let sql = index.sql.trim();
    if (/COLLATE\s+NOCASE/i.test(sql)) continue;
    if (
      /\b(strftime|julianday|typeof|glob|instr|substr|printf|json_extract|json_valid)\s*\(/i.test(
        sql,
      )
    )
      continue;
    const table = schema.find((entry) => entry.name === index.table);
    if (table) {
      const booleans = [...BOOLEAN]
        .filter((entry) => entry.startsWith(`${index.table}.`))
        .map((entry) => entry.split(".")[1]);
      for (const column of booleans) {
        const quoted = quote(column);
        const name = column.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        sql = sql.replace(new RegExp(`\\b${name}\\s*=\\s*0\\b`, "gi"), `NOT ${quoted}`);
        sql = sql.replace(new RegExp(`\\b${name}\\s*=\\s*1\\b`, "gi"), quoted);
      }
    }
    sql = sql.replace(/;$/, "");
    lines.push(`${sql};`);
  }
  lines.push("");
  lines.push("COMMIT;");
  lines.push("");
  return lines.join("\n");
}

function renderRls(schema) {
  const workspaceTables = schema.filter((table) =>
    table.columns.some((column) => column.name === "workspace_id"),
  );
  const lines = [
    "-- Penny v3.0 row-level security policies",
    "-- Generated from the workspace_id columns in the v2.2 schema.",
    "-- Bootstrap creates the application role; this file only enables and scopes policies.",
    "",
    "BEGIN;",
    "",
  ];
  for (const table of workspaceTables) {
    lines.push(`ALTER TABLE ${quote(table.name)} ENABLE ROW LEVEL SECURITY;`);
    lines.push(`ALTER TABLE ${quote(table.name)} FORCE ROW LEVEL SECURITY;`);
    lines.push(
      `DROP POLICY IF EXISTS ${quote(`workspace_isolation_${table.name}`)} ON ${quote(table.name)};`,
    );
    lines.push(
      `CREATE POLICY ${quote(`workspace_isolation_${table.name}`)} ON ${quote(table.name)} ` +
        `USING (${quote("workspace_id")} = NULLIF(current_setting('app.current_workspace', true), '')::bigint) ` +
        `WITH CHECK (${quote("workspace_id")} = NULLIF(current_setting('app.current_workspace', true), '')::bigint);`,
    );
  }
  lines.push("");
  lines.push("COMMIT;");
  lines.push("");
  return { sql: lines.join("\n"), tables: workspaceTables.map((table) => table.name) };
}

const { schema, indexes, manifest } = readSourceSchema();
const baseline = renderBaseline(schema, indexes);
const rls = renderRls(schema);
const manifestText = `${JSON.stringify(manifest, null, 2)}\n`;

if (check) {
  const problems = [];
  for (const [file, expected] of [
    [BASELINE_PATH, baseline],
    [RLS_PATH, rls.sql],
    [MANIFEST_PATH, manifestText],
  ]) {
    if (!fs.existsSync(file)) problems.push(`missing ${path.relative(ROOT, file)}`);
    else if (
      fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n") !== expected.replace(/\r\n/g, "\n")
    ) {
      problems.push(`${path.relative(ROOT, file)} is stale`);
    }
  }
  if (problems.length > 0) {
    console.error(`check:v3:baseline: ${problems.join("; ")}`);
    process.exit(1);
  }
  console.log(
    `check:v3:baseline: ok — ${schema.length} tables, ${indexes.length} indexes, ${rls.tables.length} RLS tables`,
  );
} else {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.mkdirSync(path.dirname(MANIFEST_PATH), { recursive: true });
  fs.writeFileSync(BASELINE_PATH, baseline);
  fs.writeFileSync(RLS_PATH, rls.sql);
  fs.writeFileSync(MANIFEST_PATH, manifestText);
  console.log(
    `v3:baseline: wrote ${path.relative(ROOT, BASELINE_PATH)}, ${path.relative(ROOT, RLS_PATH)} and ` +
      `${path.relative(ROOT, MANIFEST_PATH)} — ${schema.length} tables, ${indexes.length} indexes, ${rls.tables.length} RLS tables`,
  );
}
