import { beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

let db: import("better-sqlite3").Database;
let txns: typeof import("@/server/db/queries/transactions");
let manual: typeof import("@/server/db/queries/manual-transactions");
let ws = 1;

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-roommates-"));
  db = (await import("@/server/db")).getDb();
  txns = await import("@/server/db/queries/transactions");
  manual = await import("@/server/db/queries/manual-transactions");
  ws = (db.prepare("SELECT id FROM workspaces LIMIT 1").get() as { id: number }).id;
});

describe("roommate view", () => {
  it("returns only rows explicitly tagged shared", () => {
    const sharedA = manual.createManualTransaction(
      db,
      ws,
      { kind: "expense", amount: 100, date: "2026-12-01", description: "Electricity" },
      [],
    );
    const sharedB = manual.createManualTransaction(
      db,
      ws,
      { kind: "expense", amount: 60, date: "2026-12-02", description: "Internet" },
      [],
    );
    manual.createManualTransaction(
      db,
      ws,
      { kind: "expense", amount: 200, date: "2026-12-03", description: "Personal shoes" },
      [],
    );
    txns.setTransactionTags(ws, sharedA, ["shared"]);
    txns.setTransactionTags(ws, sharedB, ["shared", "utilities"]);

    const result = txns.queryTransactions(ws, { tag: "shared", limit: 50 });
    expect(result.transactions.map((row) => row.description).sort()).toEqual([
      "Electricity",
      "Internet",
    ]);
    expect(result.transactions.every((row) => row.tags?.includes("shared") === true)).toBe(true);
  });
});
