import { describe, it, expect, beforeAll } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

let ws: number;
let db: import("better-sqlite3").Database;
let bankId: number;
let manualId: number;
let syncRuns: number;
let mod: typeof import("@/server/finance/reconcile");

const day = new Date().toISOString().slice(0, 10);
const txn = (accountNumber: string, description: string, amount: number) => ({
  accountNumber,
  originalCurrency: "ILS",
  status: "completed" as const,
  originalAmount: amount,
  chargedAmount: amount,
  description,
  date: day,
  processedDate: day,
  type: "normal" as const,
});

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-manual-link-"));
  const { getDb } = await import("@/server/db/index");
  db = getDb();
  const { createSyncRun } = await import("@/server/db/queries/sync-runs");
  const { insertTransactions } = await import("@/server/db/queries/transactions");
  mod = await import("@/server/finance/reconcile");
  ws = (db.prepare("SELECT id FROM workspaces LIMIT 1").get() as { id: number }).id;
  const cred = db
    .prepare(
      "INSERT INTO bank_credentials (workspace_id, provider, label, credentials_encrypted, iv, auth_tag) VALUES (?, 'hapoalim', 'hapoalim', x'00', x'00', x'00')",
    )
    .run(ws).lastInsertRowid as number;
  const bankRun = createSyncRun(ws, "hapoalim", cred as number, day);
  const manualRun = createSyncRun(ws, "manual", cred as number, day);
  insertTransactions(ws, [txn("1234", "Supermarket", -50)], "hapoalim", cred as number, bankRun);
  insertTransactions(ws, [txn("1234", "Supermarket", -50)], "manual", cred as number, manualRun);
  syncRuns = (db.prepare("SELECT COUNT(*) AS n FROM sync_runs").get() as { n: number }).n;
  bankId = (
    db
      .prepare("SELECT id FROM transactions WHERE workspace_id=? AND provider='hapoalim'")
      .get(ws) as { id: number }
  ).id;
  manualId = (
    db
      .prepare("SELECT id FROM transactions WHERE workspace_id=? AND provider='manual'")
      .get(ws) as { id: number }
  ).id;
  const category = db
    .prepare("SELECT id FROM categories WHERE workspace_id=? AND kind='expense' LIMIT 1")
    .get(ws) as { id: number };
  db.prepare("UPDATE transactions SET category_id=?, category_source='user' WHERE id=?").run(
    category.id,
    manualId,
  );
  db.prepare(
    "INSERT INTO transaction_tags (workspace_id, transaction_id, tag) VALUES (?, ?, 'cash')",
  ).run(ws, manualId);
});

describe("manual-to-bank linking (P-22)", () => {
  it("pairs a manual row with its bank twin and offers the bank row as the keeper", () => {
    const rows = db
      .prepare(
        `SELECT id, account_number AS account, charged_currency AS currency, charged_amount AS amount,
                date, status, provider, sync_run_id AS syncRunId, description
         FROM transactions WHERE workspace_id=? AND is_excluded=0`,
      )
      .all(ws) as Parameters<typeof mod.findDuplicatePairs>[0];
    const pairs = mod.findDuplicatePairs(rows, new Set());
    const pair = pairs.find((p) => [p.a.id, p.b.id].includes(bankId));
    expect(pair).toBeDefined();
    expect(pair!.keepId).toBe(bankId);
  });

  it("merges into the bank row, carries the manual metadata and does not re-download", () => {
    const reconcile = mod.createReconcile(db, ws);
    reconcile.merge(bankId, manualId);

    const visible = db
      .prepare("SELECT COUNT(*) AS n FROM transactions WHERE workspace_id=? AND is_excluded=0")
      .get(ws) as { n: number };
    expect(visible.n).toBe(1);
    expect(
      (
        db.prepare("SELECT category_id AS id FROM transactions WHERE id=?").get(bankId) as {
          id: number;
        }
      ).id,
    ).not.toBeNull();
    expect(
      (
        db.prepare("SELECT tag FROM transaction_tags WHERE transaction_id=?").all(bankId) as {
          tag: string;
        }[]
      ).map((row) => row.tag),
    ).toContain("cash");

    const after = (db.prepare("SELECT COUNT(*) AS n FROM sync_runs").get() as { n: number }).n;
    expect(after).toBe(syncRuns);
  });
});
