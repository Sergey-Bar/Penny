import { describe, it, expect, beforeAll } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

let ws: number;
let db: import("better-sqlite3").Database;
let categoryA: number;
let categoryB: number;
let mod: typeof import("@/server/db/queries/member-budgets");

const day = "2026-12-10";

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-member-budgets-"));
  const { getDb } = await import("@/server/db");
  db = getDb();
  mod = await import("@/server/db/queries/member-budgets");
  const { setWorkspaceSetting } = await import("@/server/db/queries/settings");
  const { createSyncRun } = await import("@/server/db/queries/sync-runs");
  const { saveSyncTransactions } = await import("@/server/db/queries/transactions");
  ws = (db.prepare("SELECT id FROM workspaces ORDER BY id LIMIT 1").get() as { id: number }).id;
  setWorkspaceSetting(
    ws,
    "household",
    JSON.stringify({
      members: [
        { id: "dana", name: "Dana", role: "me", birthYear: null },
        { id: "omri", name: "Omri", role: "partner", birthYear: null },
      ],
    }),
  );
  const categories = db
    .prepare(
      "SELECT id FROM categories WHERE workspace_id = ? AND kind = 'expense' ORDER BY id LIMIT 2",
    )
    .all(ws) as { id: number }[];
  categoryA = categories[0].id;
  categoryB = categories[1].id;
  const cred = Number(
    db
      .prepare(
        "INSERT INTO bank_credentials (workspace_id, provider, label, credentials_encrypted, iv, auth_tag) VALUES (?, 'manual', 'manual', x'00', x'00', x'00')",
      )
      .run(ws).lastInsertRowid,
  );
  const run = createSyncRun(ws, "manual", cred, "2026-12-01");
  const insert = (
    description: string,
    amount: number,
    owner: string,
    category: number,
    kind = "expense",
    excluded = 0,
  ) => {
    saveSyncTransactions(
      ws,
      [
        {
          accountNumber: "cash",
          date: day,
          processedDate: day,
          originalAmount: amount,
          originalCurrency: "ILS",
          chargedAmount: amount,
          description,
          type: "normal",
          status: "completed",
          identifier: description,
        },
      ],
      "manual",
      cred,
      run,
      ["cash"],
    );
    db.prepare(
      "UPDATE transactions SET owner = ?, category_id = ?, kind = ?, is_excluded = ? WHERE description = ?",
    ).run(owner, category, kind, excluded, description);
  };
  insert("dana-expense", -100, "dana", categoryA);
  insert("dana-income", 500, "dana", categoryA, "income");
  insert("dana-excluded", -20, "dana", categoryA, "expense", 1);
  insert("omri-expense", -50, "omri", categoryA);
  insert("shared-expense", -30, "shared", categoryA);
});

describe("per-member budgets (HH-17)", () => {
  it("stores, updates and removes a member budget", () => {
    mod.setMemberBudget(ws, "dana", categoryA, 200);
    mod.setMemberBudget(ws, "dana", categoryA, 250);
    const rows = mod.listMemberBudgets(ws, "dana", `${day.slice(0, 7)}-01`, "2026-12-31");
    const row = rows.find((r) => r.categoryId === categoryA)!;
    expect(row.monthlyAmount).toBe(250);
    mod.deleteMemberBudget(ws, "dana", categoryA);
    expect(
      mod
        .listMemberBudgets(ws, "dana", "2026-12-01", "2026-12-31")
        .find((r) => r.categoryId === categoryA)!.monthlyAmount,
    ).toBe(0);
  });

  it("counts only the member's own expense rows in the month", () => {
    mod.setMemberBudget(ws, "dana", categoryA, 200);
    const rows = mod.listMemberBudgets(ws, "dana", "2026-12-01", "2026-12-31");
    expect(rows.find((r) => r.categoryId === categoryA)).toMatchObject({
      monthlyAmount: 200,
      spent: 100, // income, excluded, Omri and shared rows are out
    });
    expect(mod.memberSpending(ws, "dana", "2026-12-01", "2026-12-31")).toBe(100);
    expect(rows.find((r) => r.categoryId === categoryB)?.spent).toBe(0);
  });

  it("rejects an unknown category and a negative amount", () => {
    expect(() => mod.setMemberBudget(ws, "dana", 999999, 10)).toThrow(/unknown category/);
    expect(() => mod.setMemberBudget(ws, "dana", categoryA, -1)).toThrow(/amount/);
  });
});
