import crypto from "node:crypto";
import type Database from "better-sqlite3";
import type { SqlClient } from "../../packages/db/src/client";
import { targetTables, type TargetColumn, type TargetTable } from "./etl";
import { canonicalIsraelTimestamp } from "../../packages/db/src/etl/time";

export interface TableCount {
  table: string;
  sqlite: number;
  postgres: number;
  equal: boolean;
}

export interface TableChecksum {
  table: string;
  sqlite: string;
  postgres: string;
  equal: boolean;
  rows: number;
}

function quoteIdent(name: string): string {
  return `"${name.replace(/"/g, '""')}"`;
}

function normalizeNumber(value: unknown, scale: number | null): string {
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return String(value);
    return scale === null ? String(value) : value.toFixed(scale);
  }
  const text = String(value).trim();
  if (!/^-?\d+(\.\d+)?$/.test(text)) return text;
  const numeric = Number(text);
  if (!Number.isFinite(numeric)) return text;
  return scale === null ? String(numeric) : numeric.toFixed(scale);
}

function canonicalJson(value: unknown): string {
  if (value === null || value === undefined) return "null";
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

const ETL_ONLY_TABLES = new Set([
  "_migrations",
  "migration_runs",
  "migration_checkpoints",
  "devices",
  "device_tokens",
  "sync_changes",
  "sync_cursors",
  "sync_conflicts",
  "sync_entities",
]);

function canonicalDate(value: unknown): string {
  const text = String(value).trim();
  if (/^\d{4}-\d{2}$/.test(text)) return `${text}-01`;
  if (/^\d{4}$/.test(text)) return `${text}-01-01`;
  return text.slice(0, 10);
}

function canonicalTimestamp(value: unknown): string {
  return canonicalIsraelTimestamp(value);
}

export function canonicalValue(column: TargetColumn, value: unknown): string {
  if (value === null || value === undefined) return "~";
  switch (column.dataType) {
    case "boolean":
      return value === true || value === 1 || value === "1" ? "1" : "0";
    case "numeric":
      return normalizeNumber(value, column.scale);
    case "bigint":
    case "integer":
    case "smallint":
      return String(value);
    case "jsonb":
    case "json":
      try {
        return canonicalJson(typeof value === "string" ? JSON.parse(value) : value);
      } catch {
        return String(value);
      }
    case "bytea":
      return Buffer.isBuffer(value)
        ? value.toString("hex")
        : Buffer.from(String(value)).toString("hex");
    case "date":
      return value instanceof Date ? value.toISOString().slice(0, 10) : canonicalDate(value);
    case "timestamp with time zone":
    case "timestamp without time zone":
      return canonicalTimestamp(value);
    default:
      return String(value);
  }
}

function sqliteCount(db: Database.Database, table: string): number {
  return (db.prepare(`SELECT count(*) AS n FROM ${quoteIdent(table)}`).get() as { n: number }).n;
}

export async function verifyCounts(
  client: SqlClient,
  db: Database.Database,
  tables?: string[],
  preloadedTargets?: TargetTable[],
): Promise<TableCount[]> {
  const targets = preloadedTargets ?? (await targetTables(client));
  const sourceTables = new Set(
    db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
      .all()
      .map((row) => (row as { name: string }).name),
  );
  const wanted = (tables ?? targets.map((table) => table.name)).filter(
    (table) => !ETL_ONLY_TABLES.has(table),
  );
  const results: TableCount[] = [];
  for (const table of wanted) {
    if (!sourceTables.has(table)) continue;
    const target = targets.find((entry) => entry.name === table);
    if (!target) continue;
    const sqliteRows = sqliteCount(db, table);
    const row = await client.get<{ n: string }>(
      `SELECT count(*)::text AS n FROM ${quoteIdent(table)}`,
    );
    const postgresRows = row ? Number(row.n) : 0;
    results.push({
      table,
      sqlite: sqliteRows,
      postgres: postgresRows,
      equal: sqliteRows === postgresRows,
    });
  }
  return results;
}

function keyColumnsFor(db: Database.Database, table: string, columns: TargetColumn[]): string[] {
  if (columns.some((column) => column.name === "id")) return ["id"];
  const pk = db
    .prepare("SELECT name, pk FROM pragma_table_xinfo(?)")
    .all(table)
    .filter((row) => Number((row as { pk: number }).pk) > 0)
    .sort((a, b) => Number((a as { pk: number }).pk) - Number((b as { pk: number }).pk))
    .map((row) => (row as { name: string }).name);
  return pk;
}

export async function checksumTable(
  client: SqlClient,
  db: Database.Database,
  table: string,
  options: { batchSize?: number; maxRows?: number; targets?: TargetTable[] } = {},
): Promise<TableChecksum> {
  const targets = options.targets ?? (await targetTables(client));
  const target = targets.find((entry) => entry.name === table);
  if (!target) throw new Error(`[verify] table not found in Postgres: ${table}`);
  const sourceColumns = new Set(
    db
      .prepare("SELECT name FROM pragma_table_xinfo(?)")
      .all(table)
      .map((row) => (row as { name: string }).name),
  );
  const columns = target.columns.filter(
    (column) => !column.generated && sourceColumns.has(column.name),
  );
  const keys = keyColumnsFor(db, table, columns);
  const batchSize = options.batchSize ?? 1000;
  const maxRows = options.maxRows ?? Number.POSITIVE_INFINITY;

  const hashRows = async (
    fetch: (after: string[] | null, limit: number) => Promise<Record<string, unknown>[]>,
  ) => {
    const hash = crypto.createHash("sha256");
    if (keys.length === 0) {
      // Tables without a primary key (metrics_daily) have no stable database order; hash a sorted
      // set so the same rows verify regardless of how SQLite/Postgres return them.
      const batch = await fetch(null, 1_000_000);
      const lines = batch
        .slice(0, maxRows)
        .map((row) =>
          columns.map((column) => canonicalValue(column, row[column.name])).join("\u0001"),
        );
      lines.sort();
      for (const line of lines) hash.update("\u0000" + line + "\n");
      return { hash: hash.digest("hex"), rows: lines.length };
    }
    let after: string[] | null = null;
    let rows = 0;
    for (;;) {
      const batch = await fetch(after, batchSize);
      if (batch.length === 0) break;
      for (const row of batch) {
        if (rows >= maxRows) break;
        const values = columns.map((column) => canonicalValue(column, row[column.name]));
        const keyText =
          keys.length > 0
            ? JSON.stringify(
                keys.map((key) =>
                  row[key] === null || row[key] === undefined ? "" : String(row[key]),
                ),
              )
            : "";
        hash.update(keyText + "\u0000" + values.join("\u0001") + "\n");
        rows += 1;
      }
      const last = batch[batch.length - 1];
      after = keys.length > 0 ? keys.map((key) => String(last?.[key] ?? "")) : null;
      if (batch.length < batchSize || rows >= maxRows) break;
    }
    return { hash: hash.digest("hex"), rows };
  };

  const sqlite = await hashRows(async (after, limit) => {
    if (keys.length === 0) {
      return db
        .prepare(
          `SELECT * FROM ${quoteIdent(table)} ORDER BY ${columns
            .map((column) => `${quoteIdent(column.name)} NULLS FIRST`)
            .join(", ")} LIMIT ?`,
        )
        .all(limit) as Record<string, unknown>[];
    }
    const where =
      after === null
        ? ""
        : `WHERE (${keys.map((key) => quoteIdent(key)).join(", ")}) > (${keys.map(() => "?").join(", ")})`;
    const order = keys.map((key) => `${quoteIdent(key)} NULLS FIRST`).join(", ");
    const statement = db.prepare(
      `SELECT * FROM ${quoteIdent(table)} ${where} ORDER BY ${order} LIMIT ?`,
    );
    return (after === null ? statement.all(limit) : statement.all(...after, limit)) as Record<
      string,
      unknown
    >[];
  });

  const postgres = await hashRows(async (after, limit) => {
    const selected = columns.map((column) => quoteIdent(column.name)).join(", ");
    if (keys.length === 0) {
      return client.all<Record<string, unknown>>(
        `SELECT ${selected} FROM ${quoteIdent(table)} ORDER BY ${columns
          .map((column) => `${quoteIdent(column.name)} NULLS FIRST`)
          .join(", ")} LIMIT $1`,
        [limit],
      );
    }
    const where =
      after === null
        ? ""
        : `WHERE (${keys.map((key) => quoteIdent(key)).join(", ")}) > (${keys
            .map((_, index) => `$${index + 1}`)
            .join(", ")})`;
    const params: (string | number)[] = after === null ? [limit] : [...after, limit];
    const order = keys.map((key) => `${quoteIdent(key)} NULLS FIRST`).join(", ");
    return client.all<Record<string, unknown>>(
      `SELECT ${selected} FROM ${quoteIdent(table)} ${where} ORDER BY ${order} LIMIT $${
        after === null ? 1 : keys.length + 1
      }`,
      params,
    );
  });

  return {
    table,
    sqlite: sqlite.hash,
    postgres: postgres.hash,
    equal: sqlite.hash === postgres.hash && sqlite.rows === postgres.rows,
    rows: sqlite.rows,
  };
}

export interface VerificationReport {
  counts: TableCount[];
  checksums: TableChecksum[];
  ok: boolean;
  mismatches: string[];
}

export async function verifyAll(
  client: SqlClient,
  db: Database.Database,
  options: { tables?: string[]; maxRows?: number } = {},
): Promise<VerificationReport> {
  const targets = await targetTables(client);
  const counts = await verifyCounts(client, db, options.tables, targets);
  const mismatches = counts.filter((entry) => !entry.equal).map((entry) => `count:${entry.table}`);
  const checksums: TableChecksum[] = [];
  for (const count of counts) {
    if (!count.equal) continue;
    const checksum = await checksumTable(client, db, count.table, {
      maxRows: options.maxRows,
      targets,
    });
    checksums.push(checksum);
    if (!checksum.equal) mismatches.push(`checksum:${count.table}`);
  }
  return { counts, checksums, ok: mismatches.length === 0, mismatches };
}
