import { beforeEach, describe, expect, it, vi } from "vitest";
import Database from "better-sqlite3";

const holder = vi.hoisted(() => ({ db: null as unknown as Database.Database }));
vi.mock("@/server/db", () => ({ getDb: () => holder.db }));

import { runMigrations } from "@/server/db/migrate";
import { createWorkspace, deleteWorkspace } from "@/server/db/queries/workspaces";
import {
  EXPORTED_TABLES,
  OMITTED_WORKSPACE_TABLES,
  exportWorkspace,
} from "@/server/export/workspace";

let firstWorkspace = 1;
let secondWorkspace = 2;

function workspaceTables(): string[] {
  const rows = holder.db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
    .all() as { name: string }[];
  return rows
    .filter((row) =>
      (holder.db.pragma(`table_info(${row.name})`) as { name: string }[]).some(
        (column) => column.name === "workspace_id",
      ),
    )
    .map((row) => row.name)
    .sort();
}

beforeEach(() => {
  holder.db = new Database(":memory:");
  runMigrations(holder.db);
  holder.db.pragma("foreign_keys = ON");
  firstWorkspace = createWorkspace("Export one").id;
  secondWorkspace = createWorkspace("Export two").id;
});

describe("export and wipe coverage", () => {
  it("classifies every table that carries workspace_id as exported or omitted", () => {
    const tables = workspaceTables();
    const exported = new Set<string>(EXPORTED_TABLES);
    const omitted = new Set(Object.keys(OMITTED_WORKSPACE_TABLES));
    const unclassified = tables.filter((table) => !exported.has(table) && !omitted.has(table));
    const overlap = tables.filter((table) => exported.has(table) && omitted.has(table));

    expect(unclassified).toEqual([]);
    expect(overlap).toEqual([]);
    expect(tables.length).toBeGreaterThan(80);
  });

  it("gives every omitted table a written reason", () => {
    for (const [table, reason] of Object.entries(OMITTED_WORKSPACE_TABLES)) {
      expect(reason.trim().length, `${table} needs a reason`).toBeGreaterThan(10);
    }
  });

  it("exports every classified table that exists in the live schema", () => {
    const out = exportWorkspace(firstWorkspace);
    const tables = new Set(workspaceTables());

    for (const table of EXPORTED_TABLES) {
      if (!tables.has(table)) continue;
      expect(out.tables, `${table} must be in the export`).toHaveProperty(table);
      expect(Array.isArray(out.tables[table])).toBe(true);
    }
    expect(out.omitted.credentials).toBe(true);
    expect(out.manifest.map((row) => row.table).sort()).toEqual(Object.keys(out.tables).sort());
    expect(out.manifest.every((row) => Number.isInteger(row.rows) && row.rows >= 0)).toBe(true);
    expect(out.tables).not.toHaveProperty("bank_credentials");
    expect(out.tables).not.toHaveProperty("pip_messages");
    expect(out.tables).not.toHaveProperty("access_audit");
  });

  it("exports child rows such as split allocations through their parent", () => {
    const runId = Number(
      holder.db
        .prepare(
          "INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date) VALUES (?, 'leumi', datetime('now'), 'completed', '2026-01-01')",
        )
        .run(firstWorkspace).lastInsertRowid,
    );
    const txnId = Number(
      holder.db
        .prepare(
          `INSERT INTO transactions
             (workspace_id, account_number, date, processed_date, original_amount, original_currency,
              charged_amount, charged_currency, description, type, status, provider, sync_run_id,
              dedup_hash, kind, flow_type)
           VALUES (?, 'cash', '2026-12-01', '2026-12-01', -100, 'ILS', -100, 'ILS', 'Split', 'normal',
             'completed', 'cash', ?, 'split-1', 'expense', 'expense')`,
        )
        .run(firstWorkspace, runId).lastInsertRowid,
    );
    holder.db
      .prepare(
        "INSERT INTO transaction_allocations (transaction_id, position, category_id, amount_cents) VALUES (?, 0, NULL, 10000)",
      )
      .run(txnId);

    const out = exportWorkspace(firstWorkspace);
    expect(out.tables.transaction_allocations).toHaveLength(1);
  });

  it("keeps every workspace table on a delete cascade, with the audit exception handled", () => {
    const noCascade = workspaceTables().filter((table) => {
      if (table === "access_audit") return false;
      const fk = (
        holder.db.pragma(`foreign_key_list(${table})`) as {
          from: string;
          table: string;
          on_delete: string;
        }[]
      ).find((row) => row.from === "workspace_id" && row.table === "workspaces");
      return !fk || fk.on_delete !== "CASCADE";
    });

    expect(noCascade).toEqual([]);
  });

  it("leaves no row in any workspace table after deleteWorkspace", () => {
    holder.db
      .prepare(
        "INSERT INTO vault_documents (workspace_id, name, mime, size, sha256) VALUES (?, 'will.pdf', 'application/pdf', 10, 'abc')",
      )
      .run(secondWorkspace);
    holder.db
      .prepare(
        "INSERT INTO audit_log (workspace_id, actor, action, entity_type) VALUES (?, 'user', 'test', 'workspace')",
      )
      .run(secondWorkspace);
    holder.db
      .prepare("INSERT INTO access_audit (user_id, action, workspace_id) VALUES (1, 'test', ?)")
      .run(secondWorkspace);

    deleteWorkspace(secondWorkspace);

    const leftovers = workspaceTables()
      .map((table) => {
        const row = holder.db
          .prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE workspace_id = ?`)
          .get(secondWorkspace) as { n: number };
        return { table, n: row.n };
      })
      .filter((row) => row.n > 0);

    expect(leftovers).toEqual([]);
  });
});
