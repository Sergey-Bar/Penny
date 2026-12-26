import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import { copyPgTransactionToSqlite } from "./helpers/pg-sqlite-mirror";

let pg: TestDatabase;
let db: import("better-sqlite3").Database;
let txns: typeof import("@/server/db/queries/transactions");
let manual: typeof import("@/server/db/queries/manual-transactions");
let ws = 1;

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-roommates-"));
  pg = await createTestDatabase("penny_roommate_view");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  db = (await import("@/server/db")).getDb();
  txns = await import("@/server/db/queries/transactions");
  manual = await import("@/server/db/queries/manual-transactions");
  ws = (db.prepare("SELECT id FROM workspaces LIMIT 1").get() as { id: number }).id;
  await pg.owner.query(
    "INSERT INTO workspaces (id, name, slug) VALUES ($1, 'Roommates', 'roommates')",
    [ws],
  );
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg?.close();
  await stopSharedPostgres();
});

describe("roommate view", () => {
  it("returns only rows explicitly tagged shared", async () => {
    const sharedA = await manual.createManualTransaction(
      ws,
      { kind: "expense", amount: 100, date: "2026-12-01", description: "Electricity" },
      [],
      pg.owner,
    );
    await copyPgTransactionToSqlite(pg.owner, db, ws, sharedA);
    const sharedB = await manual.createManualTransaction(
      ws,
      { kind: "expense", amount: 60, date: "2026-12-02", description: "Internet" },
      [],
      pg.owner,
    );
    await copyPgTransactionToSqlite(pg.owner, db, ws, sharedB);
    const personal = await manual.createManualTransaction(
      ws,
      { kind: "expense", amount: 200, date: "2026-12-03", description: "Personal shoes" },
      [],
      pg.owner,
    );
    await copyPgTransactionToSqlite(pg.owner, db, ws, personal);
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
