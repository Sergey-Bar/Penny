import { beforeEach, describe, expect, it, vi } from "vitest";
import Database from "better-sqlite3";

const holder = vi.hoisted(() => ({ db: null as unknown as Database.Database }));
vi.mock("@/server/db", () => ({ getDb: () => holder.db }));

import { runMigrations } from "@/server/db/migrate";
import { createWorkspace } from "@/server/db/queries/workspaces";
import {
  PARSE_RETENTION_DAYS,
  TRASH_RETENTION_DAYS,
  purgeDatabaseRetention,
} from "@/server/jobs/handlers/maintenance";

let workspaceId = 1;
let syncRunId = 0;

function addTransaction(deletedAt: string | null): number {
  return Number(
    holder.db
      .prepare(
        `INSERT INTO transactions
           (workspace_id, account_number, date, processed_date, original_amount, original_currency,
            charged_amount, charged_currency, description, type, status, provider, sync_run_id,
            dedup_hash, kind, flow_type, deleted_at)
         VALUES (?, 'cash', '2026-01-01', '2026-01-01', -10, 'ILS', -10, 'ILS', 'Row', 'normal',
           'completed', 'cash', ?, ?, 'expense', 'expense', ?)`,
      )
      .run(workspaceId, syncRunId, `retention-${Math.random().toString(36).slice(2)}`, deletedAt)
      .lastInsertRowid,
  );
}

function addBatch(createdAt: string): { batchId: number; rowId: number } {
  const batchId = Number(
    holder.db
      .prepare(
        `INSERT INTO import_batches
           (workspace_id, origin, status, file_name, mapping_json, header_json, created_at)
         VALUES (?, 'upload', 'saved', 'file.csv', '{"map":1}', '{"head":1}', ?)`,
      )
      .run(workspaceId, createdAt).lastInsertRowid,
  );
  const rowId = Number(
    holder.db
      .prepare(
        "INSERT INTO import_batch_rows (batch_id, row_index, status, raw_json, created_at) VALUES (?, 0, 'added', '{\"raw\":1}', ?)",
      )
      .run(batchId, createdAt).lastInsertRowid,
  );
  return { batchId, rowId };
}

beforeEach(() => {
  holder.db = new Database(":memory:");
  runMigrations(holder.db);
  holder.db.pragma("foreign_keys = ON");
  workspaceId = createWorkspace("Retention").id;
  syncRunId = Number(
    holder.db
      .prepare(
        "INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date) VALUES (?, 'leumi', datetime('now'), 'completed', '2026-01-01')",
      )
      .run(workspaceId).lastInsertRowid,
  );
});

describe("database retention", () => {
  it(`purges trash older than ${TRASH_RETENTION_DAYS} days and keeps newer trash`, () => {
    const old = addTransaction("2026-01-01 00:00:00");
    const recent = addTransaction("2026-12-09 00:00:00");

    const result = purgeDatabaseRetention(holder.db);

    expect(result.trash).toBe(1);
    const ids = (
      holder.db.prepare("SELECT id FROM transactions WHERE workspace_id = ?").all(workspaceId) as {
        id: number;
      }[]
    ).map((row) => row.id);
    expect(ids).not.toContain(old);
    expect(ids).toContain(recent);
  });

  it(`clears parse payloads older than ${PARSE_RETENTION_DAYS} days but keeps the batch history`, () => {
    const { batchId, rowId } = addBatch("2026-01-01 00:00:00");

    const result = purgeDatabaseRetention(holder.db);

    expect(result.parseBatches).toBe(1);
    expect(result.parseRows).toBe(1);
    const batch = holder.db
      .prepare(
        "SELECT mapping_json AS mapping, header_json AS header FROM import_batches WHERE id = ?",
      )
      .get(batchId);
    const row = holder.db
      .prepare("SELECT raw_json AS raw FROM import_batch_rows WHERE id = ?")
      .get(rowId);
    expect(batch).toEqual({ mapping: null, header: null });
    expect(row).toEqual({ raw: null });
  });

  it("keeps recent parse payloads", () => {
    const { batchId, rowId } = addBatch("2026-12-09 00:00:00");

    const result = purgeDatabaseRetention(holder.db);

    expect(result.parseBatches).toBe(0);
    expect(result.parseRows).toBe(0);
    expect(
      holder.db
        .prepare("SELECT mapping_json AS mapping FROM import_batches WHERE id = ?")
        .get(batchId),
    ).toEqual({ mapping: '{"map":1}' });
    expect(
      holder.db.prepare("SELECT raw_json AS raw FROM import_batch_rows WHERE id = ?").get(rowId),
    ).toEqual({ raw: '{"raw":1}' });
  });

  it("prunes old metrics, audit rows and finished jobs", () => {
    holder.db.prepare("INSERT INTO metrics_daily (day, name) VALUES ('2026-01-01', 'x')").run();
    holder.db
      .prepare(
        "INSERT INTO audit_log (workspace_id, actor, action, entity_type, created_at) VALUES (?, 'user', 'old', 'workspace', '2026-01-01 00:00:00')",
      )
      .run(workspaceId);
    holder.db
      .prepare(
        "INSERT INTO jobs (workspace_id, type, lane, status, completed_at) VALUES (?, 'old.job', 'maintenance', 'succeeded', '2026-01-01 00:00:00')",
      )
      .run(workspaceId);

    const result = purgeDatabaseRetention(holder.db);

    expect(result.metrics).toBe(1);
    expect(result.audit).toBe(1);
    expect(result.jobs).toBe(1);
  });
});
