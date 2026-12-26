import DatabaseCtor from "better-sqlite3";
import type Database from "better-sqlite3";
import type { SqlClient, SqlValue } from "../../packages/db/src/client";
import { israelWallTimeToIso } from "../../packages/db/src/etl/time";

export interface TargetColumn {
  name: string;
  dataType: string;
  udtName: string;
  scale: number | null;
  nullable: boolean;
  hasDefault: boolean;
  generated: boolean;
}

export interface TargetTable {
  name: string;
  columns: TargetColumn[];
}

export interface TableEtlResult {
  table: string;
  sourceRows: number;
  inserted: number;
  lastKey: string | null;
  durationMs: number;
}

export interface EtlReport {
  runId: string;
  tables: TableEtlResult[];
  missingSourceTables: string[];
  extraSourceTables: string[];
}

function quoteIdent(name: string): string {
  return `"${name.replace(/"/g, '""')}"`;
}

const V3_ONLY_TABLES = new Set([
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

function sqliteTableNames(db: Database.Database): string[] {
  return db
    .prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name <> '_migrations' ORDER BY name",
    )
    .all()
    .map((row) => (row as { name: string }).name);
}

function sqliteHasRowid(db: Database.Database, table: string): boolean {
  const row = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?")
    .get(table) as { sql: string } | undefined;
  return Boolean(row && !/WITHOUT\s+ROWID/i.test(row.sql));
}

export async function targetTables(client: SqlClient): Promise<TargetTable[]> {
  const rows = await client.all<{
    table_name: string;
    column_name: string;
    data_type: string;
    udt_name: string;
    numeric_scale: number | null;
    is_nullable: string;
    column_default: string | null;
    is_generated: string;
  }>(
    `SELECT c.table_name, c.column_name, c.data_type, c.udt_name, c.numeric_scale, c.is_nullable, c.column_default, c.is_generated
       FROM information_schema.columns c
       JOIN information_schema.tables t
         ON t.table_schema = c.table_schema AND t.table_name = c.table_name
      WHERE c.table_schema = 'public' AND t.table_type = 'BASE TABLE'
      ORDER BY c.table_name, c.ordinal_position`,
  );
  const tables = new Map<string, TargetTable>();
  for (const row of rows) {
    const entry = tables.get(row.table_name) ?? { name: row.table_name, columns: [] };
    entry.columns.push({
      name: row.column_name,
      dataType: row.data_type,
      udtName: row.udt_name,
      scale: row.numeric_scale === null ? null : Number(row.numeric_scale),
      nullable: row.is_nullable === "YES",
      hasDefault: row.column_default !== null,
      generated: row.is_generated === "ALWAYS",
    });
    tables.set(row.table_name, entry);
  }
  return [...tables.values()];
}

export async function foreignKeyOrder(
  client: SqlClient,
  tables: string[],
): Promise<string[] | null> {
  const edges = await client.all<{ child: string; parent: string }>(
    `SELECT tc.table_name AS child, ccu.table_name AS parent
       FROM information_schema.table_constraints tc
       JOIN information_schema.constraint_column_usage ccu
         ON ccu.constraint_name = tc.constraint_name AND ccu.constraint_schema = tc.constraint_schema
      WHERE tc.constraint_type = 'FOREIGN KEY' AND tc.table_schema = 'public'`,
  );
  const wanted = new Set(tables);
  const parents = new Map<string, Set<string>>();
  for (const table of tables) parents.set(table, new Set());
  for (const edge of edges) {
    if (!wanted.has(edge.child) || !wanted.has(edge.parent) || edge.child === edge.parent) continue;
    parents.get(edge.child)!.add(edge.parent);
  }
  const ordered: string[] = [];
  const state = new Map<string, "visiting" | "done">();
  let cycle = false;
  const visit = (table: string) => {
    if (state.get(table) === "done") return;
    if (state.get(table) === "visiting") {
      cycle = true;
      return;
    }
    state.set(table, "visiting");
    for (const parent of parents.get(table) ?? []) visit(parent);
    state.set(table, "done");
    ordered.push(table);
  };
  for (const table of tables) visit(table);
  return cycle ? null : ordered;
}

function normalizeForTarget(column: TargetColumn, value: unknown): SqlValue {
  if (value === null || value === undefined) return null;
  if (column.generated) return null;
  switch (column.dataType) {
    case "boolean":
      return value === true || value === 1 || value === "1";
    case "numeric": {
      if (typeof value === "number") {
        if (column.scale !== null) return value.toFixed(column.scale);
        return String(value);
      }
      return String(value);
    }
    case "bigint":
    case "integer":
    case "smallint":
      return typeof value === "bigint" ? value.toString() : String(value);
    case "jsonb":
    case "json":
      if (Buffer.isBuffer(value)) return value.toString("utf8");
      return typeof value === "string" ? value : JSON.stringify(value);
    case "bytea":
      return Buffer.isBuffer(value) ? value : Buffer.from(String(value));
    case "date": {
      const text = String(value).trim();
      if (!text) return column.nullable ? null : text;
      // Household data often stores a month ("2027-10") for a goal or a policy; Postgres wants a day.
      if (/^\d{4}-\d{2}$/.test(text)) return `${text}-01`;
      if (/^\d{4}$/.test(text)) return `${text}-01-01`;
      return text;
    }
    case "timestamp with time zone": {
      const text = String(value).trim();
      return israelWallTimeToIso(text) ?? text;
    }
    case "timestamp without time zone":
      return String(value);
    default:
      if (Buffer.isBuffer(value)) return value;
      return value as SqlValue;
  }
}

export interface EtlTableOptions {
  batchSize?: number;
  afterKey?: string | null;
  onProgress?: (info: { table: string; rows: number; lastKey: string | null }) => void;
}

export async function etlTable(
  client: SqlClient,
  db: Database.Database,
  table: TargetTable,
  options: EtlTableOptions = {},
): Promise<TableEtlResult> {
  const started = Date.now();
  const sourceColumns = new Set(
    db
      .prepare("SELECT name FROM pragma_table_xinfo(?)")
      .all(table.name)
      .map((row) => (row as { name: string }).name),
  );
  const candidates = table.columns.filter((column) => !column.generated);
  const missingRequired = candidates.filter(
    (column) => !sourceColumns.has(column.name) && !column.nullable && !column.hasDefault,
  );
  if (missingRequired.length > 0) {
    throw new Error(
      `[etl] ${table.name}: required target columns missing from SQLite source: ${missingRequired
        .map((column) => column.name)
        .join(", ")}`,
    );
  }
  const insertColumns = candidates.filter((column) => sourceColumns.has(column.name));
  if (insertColumns.length === 0) {
    return {
      table: table.name,
      sourceRows: 0,
      inserted: 0,
      lastKey: null,
      durationMs: Date.now() - started,
    };
  }
  const selectColumns = insertColumns.map((column) => quoteIdent(column.name)).join(", ");
  const hasPrimaryKey = db
    .prepare("SELECT name, pk FROM pragma_table_xinfo(?)")
    .all(table.name)
    .some((row) => Number((row as { pk: number }).pk) > 0);
  const hasRowid = sqliteHasRowid(db, table.name);
  const keyColumn = hasRowid ? "rowid" : insertColumns[0]?.name;
  if (!keyColumn) throw new Error(`[etl] ${table.name}: no key column and no rowid`);
  if (!hasPrimaryKey && !options.afterKey)
    await client.query(`DELETE FROM ${quoteIdent(table.name)}`);

  const batchSize = Math.max(
    1,
    Math.min(options.batchSize ?? 1000, Math.floor(60000 / Math.max(1, insertColumns.length))),
  );
  const targetColumns = insertColumns.map((column) => quoteIdent(column.name)).join(", ");
  const insertSql = (rows: number) =>
    `INSERT INTO ${quoteIdent(table.name)} (${targetColumns}) VALUES ${Array.from(
      { length: rows },
      (_, index) =>
        `(${insertColumns.map((_, column) => `$${index * insertColumns.length + column + 1}`).join(", ")})`,
    ).join(", ")} ON CONFLICT DO NOTHING`;

  let lastKey = options.afterKey ?? null;
  let sourceRows = 0;
  let inserted = 0;
  for (;;) {
    const selectSql = hasRowid
      ? `SELECT rowid AS "_penny_key", ${selectColumns} FROM ${quoteIdent(table.name)} WHERE rowid > ? ORDER BY rowid LIMIT ?`
      : `SELECT ${quoteIdent(keyColumn)} AS "_penny_key", ${selectColumns} FROM ${quoteIdent(
          table.name,
        )} WHERE ${quoteIdent(keyColumn)} > ? ORDER BY ${quoteIdent(keyColumn)} LIMIT ?`;
    const rows = db.prepare(selectSql).all(lastKey ?? (hasRowid ? 0 : ""), batchSize) as Record<
      string,
      unknown
    >[];
    if (rows.length === 0) break;
    const values: SqlValue[] = [];
    for (const row of rows) {
      for (const column of insertColumns) values.push(normalizeForTarget(column, row[column.name]));
      lastKey = String(row._penny_key);
    }
    let result;
    try {
      result = await client.query(insertSql(rows.length), values);
    } catch (error) {
      throw new Error(
        `[etl] ${table.name}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    inserted += result.rowCount ?? 0;
    sourceRows += rows.length;
    options.onProgress?.({ table: table.name, rows: sourceRows, lastKey });
    if (rows.length < batchSize) break;
  }
  return {
    table: table.name,
    sourceRows,
    inserted,
    lastKey,
    durationMs: Date.now() - started,
  };
}

export interface EtlOptions extends EtlTableOptions {
  source: string;
  target?: string;
  resumeRunId?: string;
  onTableDone?: (result: TableEtlResult) => void | Promise<void>;
}

export async function startMigrationRun(
  client: SqlClient,
  source: string,
  target: string,
): Promise<string> {
  const row = await client.get<{ id: string }>(
    "INSERT INTO migration_runs (source, target) VALUES ($1, $2) RETURNING id",
    [source, target],
  );
  if (!row) throw new Error("[etl] could not create a migration run");
  return row.id;
}

export async function finishMigrationRun(
  client: SqlClient,
  runId: string,
  status: "completed" | "failed",
  report: unknown,
): Promise<void> {
  await client.query(
    "UPDATE migration_runs SET completed_at = now(), status = $2, report = $3 WHERE id = $1",
    [runId, status, JSON.stringify(report)],
  );
}

export async function checkpointTable(
  client: SqlClient,
  runId: string,
  result: TableEtlResult,
): Promise<void> {
  await client.query(
    `INSERT INTO migration_checkpoints (run_id, table_name, last_key, rows_copied, updated_at)
     VALUES ($1, $2, $3, $4, now())
     ON CONFLICT (run_id, table_name) DO UPDATE
       SET last_key = EXCLUDED.last_key, rows_copied = EXCLUDED.rows_copied, updated_at = now()`,
    [runId, result.table, result.lastKey, result.sourceRows],
  );
}

export async function resetSequences(client: SqlClient, tables?: string[]): Promise<string[]> {
  const rows = await client.all<{ table_name: string; column_name: string }>(
    `SELECT table_name, column_name
       FROM information_schema.columns
      WHERE table_schema = 'public' AND is_identity = 'YES'
      ORDER BY table_name, ordinal_position`,
  );
  const wanted = tables ? new Set(tables) : null;
  const reset: string[] = [];
  for (const row of rows) {
    if (wanted && !wanted.has(row.table_name)) continue;
    const sequence = await client.get<{ name: string | null }>(
      "SELECT pg_get_serial_sequence($1, $2) AS name",
      [row.table_name, row.column_name],
    );
    if (!sequence?.name) continue;
    await client.query(
      `SELECT setval($1::regclass, COALESCE((SELECT MAX(${quoteIdent(row.column_name)}) FROM ${quoteIdent(
        row.table_name,
      )}), 1), (SELECT MAX(${quoteIdent(row.column_name)}) IS NOT NULL FROM ${quoteIdent(
        row.table_name,
      )}))`,
      [sequence.name],
    );
    reset.push(`${row.table_name}.${row.column_name}`);
  }
  return reset;
}

export async function etlAll(
  client: SqlClient,
  db: Database.Database,
  options: EtlOptions,
): Promise<EtlReport> {
  const sourceTables = sqliteTableNames(db);
  const targets = await targetTables(client);
  const targetByName = new Map(targets.map((table) => [table.name, table]));
  const copyable = sourceTables.filter((table) => targetByName.has(table));
  const missingSourceTables = targets
    .map((table) => table.name)
    .filter((table) => !sourceTables.includes(table) && !V3_ONLY_TABLES.has(table));
  const extraSourceTables = sourceTables.filter((table) => !targetByName.has(table));
  const order = (await foreignKeyOrder(client, copyable)) ?? copyable;
  const runId =
    options.resumeRunId ??
    (await startMigrationRun(client, options.source, options.target ?? "postgres"));
  const checkpoints = options.resumeRunId
    ? await client.all<{ table_name: string; last_key: string | null; rows_copied: string }>(
        "SELECT table_name, last_key, rows_copied::text AS rows_copied FROM migration_checkpoints WHERE run_id = $1",
        [runId],
      )
    : [];
  const checkpointByTable = new Map(checkpoints.map((row) => [row.table_name, row]));
  const tables: TableEtlResult[] = [];

  try {
    for (const tableName of order) {
      const table = targetByName.get(tableName)!;
      const checkpoint = checkpointByTable.get(tableName);
      const baseRows = checkpoint ? Number(checkpoint.rows_copied) : 0;
      const result = await client.transaction(async (tx) => {
        await tx.query("SET CONSTRAINTS ALL DEFERRED");
        return etlTable(tx, db, table, {
          ...options,
          afterKey: checkpoint?.last_key ?? options.afterKey,
        });
      });
      if (checkpoint && result.sourceRows === 0) {
        tables.push({ ...result, sourceRows: baseRows });
        continue;
      }
      const merged = { ...result, sourceRows: baseRows + result.sourceRows };
      await checkpointTable(client, runId, merged);
      tables.push(merged);
      await options.onTableDone?.(merged);
    }
    await resetSequences(client);
    const report = { runId, tables, missingSourceTables, extraSourceTables };
    await finishMigrationRun(client, runId, "completed", report);
    return report;
  } catch (error) {
    await finishMigrationRun(client, runId, "failed", {
      runId,
      tables,
      missingSourceTables,
      extraSourceTables,
      error: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
}

export function openSqlite(path: string, keyHex?: string): Database.Database {
  const db = new DatabaseCtor(path, { readonly: true, fileMustExist: true });
  if (keyHex) db.pragma(`key = "x'${keyHex}'"`);
  return db;
}
