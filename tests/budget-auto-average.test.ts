import { describe, it, expect, beforeAll } from "vitest";
import os from "os";
import path from "path";
import fs from "fs";

let db: import("better-sqlite3").Database;
let q: typeof import("@/server/db/queries/budgets");
let ws: number;
let categoryId: number;

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-auto-budget-"));
  db = (await import("@/server/db/index")).getDb();
  q = await import("@/server/db/queries/budgets");
  const { createWorkspace } = await import("@/server/db/queries/workspaces");
  const { ensureCategory } = await import("@/server/db/queries/categories");
  const { createSyncRun } = await import("@/server/db/queries/sync-runs");
  const { insertTransactions } = await import("@/server/db/queries/transactions");
  const { israelNoon } = await import("@/server/lib/date-utils");

  ws = createWorkspace("Auto budget").id;
  categoryId = ensureCategory(ws, "Groceries", "cart", "expense").id;
  const cred = db
    .prepare(
      "INSERT INTO bank_credentials (workspace_id, provider, label, credentials_encrypted, iv, auth_tag) VALUES (?, 'hapoalim', 'hapoalim', x'00', x'00', x'00')",
    )
    .run(ws).lastInsertRowid as number;
  const now = israelNoon();
  const previous = new Date(now.getFullYear(), now.getMonth() - 1, 10);
  const date = `${previous.getFullYear()}-${String(previous.getMonth() + 1).padStart(2, "0")}-10`;
  const run = createSyncRun(ws, "hapoalim", cred, date);
  insertTransactions(
    ws,
    [
      {
        accountNumber: "B1",
        originalCurrency: "ILS",
        status: "completed" as const,
        originalAmount: -900,
        chargedAmount: -900,
        description: "one month only",
        type: "normal" as const,
        date,
        processedDate: date,
      },
    ],
    "hapoalim",
    cred,
    run,
  );
  db.prepare("UPDATE transactions SET category_id = ? WHERE workspace_id = ?").run(categoryId, ws);
});

describe("getAutoBudgetAverage", () => {
  it("divides by the periods in the window, not the months the category appeared in", () => {
    const row = q.getAutoBudgetAverage(ws, 3).find((r) => r.categoryId === categoryId);
    expect(row?.amount).toBeCloseTo(300);
  });
});
