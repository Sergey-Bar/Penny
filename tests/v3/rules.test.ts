import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type Database from "better-sqlite3";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-v3-rules-"));

import {
  applyRuleToPastWithUndo,
  createPgClient,
  createRule,
  deleteExcludedMerchant,
  deleteRule,
  listExcludedMerchants,
  listRules,
  previewRule,
  RuleError,
  runPostgresMigrations,
  undoRuleApplication,
  type SqlClient,
} from "../../packages/db/src";
import { etlAll } from "../../tools/legacy-sqlite-import/etl";
import type { NewRule } from "../../packages/db/src";
import { createDatabase, dropDatabase, startTestPostgres, type TestPostgres } from "./pg-container";

let postgres: TestPostgres;
let dbName = "";
let client: SqlClient;
let sqlite: Database.Database;
let legacy: typeof import("@/server/db/queries/rules");
let legacyExcluded: typeof import("@/server/db/queries/excluded-merchants");
let ws = 0;
let categoryId = 0;

function txn(
  runId: number,
  description: string,
  categorySource: string | null,
  account = "1001",
): number {
  return Number(
    sqlite
      .prepare(
        `INSERT INTO transactions
           (workspace_id, account_number, date, processed_date, original_amount, original_currency,
            charged_amount, charged_currency, description, type, status, provider, sync_run_id,
            dedup_hash, kind, category_source)
         VALUES (?, ?, '2026-02-10', '2026-02-10', -50, 'ILS', -50, 'ILS', ?, 'normal',
                 'completed', 'leumi', ?, ?, 'expense', ?)`,
      )
      .run(ws, account, description, runId, `rules-${description}`, categorySource).lastInsertRowid,
  );
}

const RULE: NewRule = { field: "merchant", op: "contains", value: "wolt", kind: "expense" };

async function seed(): Promise<void> {
  const { createWorkspace } = await import("@/server/db/queries/workspaces");
  ws = createWorkspace("Rules v3").id;
  categoryId = Number(
    (
      sqlite
        .prepare(
          "SELECT id FROM categories WHERE workspace_id = ? AND kind = 'expense' AND parent_id IS NULL LIMIT 1",
        )
        .get(ws) as { id: number }
    ).id,
  );
  const runId = Number(
    sqlite
      .prepare(
        `INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date)
         VALUES (?, 'leumi', '2026-01-01', 'completed', '2026-01-01')`,
      )
      .run(ws).lastInsertRowid,
  );
  txn(runId, "Wolt IL", null);
  txn(runId, "Wolt Tel Aviv", "user");
  txn(runId, "Wolt Haifa", "ai");
  txn(runId, "Supermarket", null);
  sqlite
    .prepare(
      "INSERT INTO rules (workspace_id, field, op, value, category_id, kind) VALUES (?,?,?,?,?,?)",
    )
    .run(ws, "merchant", "contains", "super", categoryId, "expense");
  sqlite
    .prepare(
      "INSERT INTO excluded_merchants (workspace_id, provider, merchant_key) VALUES (?, 'max', 'wolt')",
    )
    .run(ws);
}

describe("v3 rules parity and writes", () => {
  beforeAll(async () => {
    postgres = await startTestPostgres();
    dbName = `penny_v3_rules_${Date.now()}`;
    const url = await createDatabase(postgres.adminUrl, dbName);
    client = createPgClient({ connectionString: url, max: 4 });
    await runPostgresMigrations(client);
    sqlite = (await import("@/server/db")).getDb();
    legacy = await import("@/server/db/queries/rules");
    legacyExcluded = await import("@/server/db/queries/excluded-merchants");
    await seed();
    await etlAll(client, sqlite, { source: "sqlite:rules-fixture" });
  });

  afterAll(async () => {
    await client?.close();
    if (postgres && dbName) await dropDatabase(postgres.adminUrl, dbName);
    await postgres?.stop();
    sqlite?.close();
  });

  it("matches the legacy rule list and preview", async () => {
    expect(await listRules(client, String(ws))).toEqual(legacy.listRules(ws));
    expect(await previewRule(client, String(ws), RULE)).toEqual(legacy.previewRule(ws, RULE));
    expect(await listExcludedMerchants(client, String(ws))).toMatchObject([
      { provider: "max", merchantKey: "wolt" },
    ]);
    expect(legacyExcluded.listExcludedMerchants(ws)).toMatchObject([
      { provider: "max", merchantKey: "wolt" },
    ]);
  });

  it("creates and deletes a rule with one audit entry per mutation", async () => {
    const id = await createRule(client, String(ws), {
      field: "account",
      op: "equals",
      value: "1001",
      kind: "income",
    });
    expect((await listRules(client, String(ws))).some((rule) => rule.id === id)).toBe(true);
    expect(await deleteRule(client, String(ws), id)).toBe(true);
    expect(await deleteRule(client, String(ws), id)).toBe(false);
    const actions = (
      await client.all<{ action: string }>(
        "SELECT action FROM audit_log WHERE workspace_id = $1 AND entity_type = 'rules' AND entity_id = $2 ORDER BY id",
        [String(ws), String(id)],
      )
    ).map((row) => row.action);
    expect(actions).toEqual(["rule.create", "rule.delete"]);
  });

  it("applies a rule to the same past rows and undoes it like v2.2", async () => {
    const legacyResult = legacy.applyRuleToPastWithUndo(ws, { ...RULE, categoryId });
    const pgResult = await applyRuleToPastWithUndo(client, String(ws), { ...RULE, categoryId });
    expect(pgResult.applied).toBe(legacyResult.applied);
    expect(pgResult.applied).toBe(2);
    expect(pgResult.undoToken).toMatch(/^[0-9a-f-]{36}$/i);

    const rows = await client.all<{
      description: string;
      category_id: string;
      category_source: string;
      category_origin: string;
      needs_review: boolean;
      kind: string;
    }>(
      `SELECT description, category_id::text AS category_id, category_source, category_origin,
              needs_review, kind
         FROM transactions WHERE workspace_id = $1 ORDER BY description`,
      [String(ws)],
    );
    const wolt = rows.filter((row) => row.description.startsWith("Wolt"));
    expect(wolt).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          description: "Wolt IL",
          category_id: String(categoryId),
          category_source: "user",
          category_origin: "rule",
          needs_review: false,
          kind: "expense",
        }),
        expect.objectContaining({
          description: "Wolt Haifa",
          category_id: String(categoryId),
          category_source: "user",
          category_origin: "rule",
        }),
      ]),
    );
    expect(wolt.find((row) => row.description === "Wolt Tel Aviv")?.category_id).toBeNull();

    const snapshot = await client.get<{ before_json: unknown }>(
      "SELECT before_json::text AS before_json FROM reconcile_undo WHERE token = $1 AND workspace_id = $2",
      [pgResult.undoToken, String(ws)],
    );
    const before =
      typeof snapshot?.before_json === "string"
        ? (JSON.parse(snapshot.before_json) as { rows?: unknown[] })
        : (snapshot?.before_json as { rows?: unknown[] } | undefined);
    expect(before?.rows).toHaveLength(2);

    await undoRuleApplication(client, String(ws), pgResult.undoToken!);
    legacy.undoRuleApplication(ws, legacyResult.undoToken!);
    const restored = await client.all<{
      description: string;
      category_id: string | null;
      category_source: string | null;
      category_origin: string | null;
    }>(
      "SELECT description, category_id::text AS category_id, category_source, category_origin FROM transactions WHERE workspace_id = $1 ORDER BY description",
      [String(ws)],
    );
    for (const row of restored)
      expect(
        sqlite
          .prepare(
            "SELECT category_id as categoryId, category_source as categorySource, category_origin as categoryOrigin FROM transactions WHERE workspace_id = ? AND description = ?",
          )
          .get(ws, row.description),
      ).toEqual({
        categoryId: row.category_id == null ? null : Number(row.category_id),
        categorySource: row.category_source,
        categoryOrigin: row.category_origin,
      });
    const actions = (
      await client.all<{ action: string }>(
        "SELECT action FROM audit_log WHERE workspace_id = $1 AND entity_type = 'rules' ORDER BY id",
        [String(ws)],
      )
    ).map((row) => row.action);
    expect(actions).toContain("rule.apply");
    expect(actions).toContain("rule.undo");
  });

  it("rejects an invalid operator, unsafe regex and unknown category", async () => {
    await expect(
      previewRule(client, String(ws), { field: "amount", op: "contains", value: "10" }),
    ).rejects.toBeInstanceOf(RuleError);
    await expect(
      previewRule(client, String(ws), {
        field: "merchant",
        op: "regex",
        value: "(a+)+",
      }),
    ).rejects.toMatchObject({ code: "unsafe-regex" });
    await expect(
      previewRule(client, String(ws), { field: "merchant", op: "regex", value: "   " }),
    ).rejects.toMatchObject({ code: "invalid-rule" });
    await expect(
      previewRule(client, String(ws), { field: "amount", op: "gt", value: "  " }),
    ).rejects.toMatchObject({ code: "invalid-rule" });
    await expect(
      previewRule(client, String(ws), {
        field: "merchant",
        op: "contains",
        value: "wolt",
        categoryId: 999999,
      }),
    ).rejects.toMatchObject({ code: "unknown-category" });
  });

  it("deletes an excluded merchant with audit and stays empty for another workspace", async () => {
    const [excluded] = await listExcludedMerchants(client, String(ws));
    expect(await deleteExcludedMerchant(client, String(ws), excluded.id)).toBe(true);
    expect(await listExcludedMerchants(client, String(ws))).toEqual([]);
    const audit = await client.get<{ action: string }>(
      "SELECT action FROM audit_log WHERE workspace_id = $1 AND entity_type = 'excluded_merchants' ORDER BY id DESC LIMIT 1",
      [String(ws)],
    );
    expect(audit?.action).toBe("excluded-merchant.delete");
    expect(await listRules(client, "999999")).toEqual([]);
    expect(await listExcludedMerchants(client, "999999")).toEqual([]);
  });
});
