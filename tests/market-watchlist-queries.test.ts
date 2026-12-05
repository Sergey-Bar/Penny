import type Database from "better-sqlite3";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

// L3: the per-workspace Markets watchlist. The page reloads it after every add/remove, so the
// ordering, the duplicate guard and the workspace scope all have to hold at the query layer.
process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-market-watchlist-"));

let db: Database.Database;
let w: typeof import("@/server/db/queries/market-watchlist");
let ws = 0;
let other = 0;

beforeAll(async () => {
  db = (await import("@/server/db")).getDb();
  w = await import("@/server/db/queries/market-watchlist");
  const { createWorkspace } = await import("@/server/db/queries/workspaces");
  ws = createWorkspace("Watchlist").id;
  other = createWorkspace("Other watchlist").id;
});

describe("market watchlist", () => {
  it("returns no symbols for a workspace that follows nothing", () => {
    expect(w.listWatchedSymbols(ws)).toEqual([]);
    expect(w.listWatchedSymbols(other)).toEqual([]);
  });

  it("adds once, reports the duplicate, and keeps the workspace separate", () => {
    expect(w.addWatchedSymbol(ws, "AAPL")).toBe(true);
    expect(w.addWatchedSymbol(ws, "AAPL")).toBe(false);
    expect(w.addWatchedSymbol(other, "MSFT")).toBe(true);

    expect(w.listWatchedSymbols(ws)).toEqual(["AAPL"]);
    expect(w.listWatchedSymbols(other)).toEqual(["MSFT"]);
  });

  it("orders by the time each symbol was added, then by symbol", () => {
    w.addWatchedSymbol(ws, "TSLA");
    w.addWatchedSymbol(ws, "GOOG");
    db.prepare(
      "UPDATE market_watchlist SET added_at = '2026-01-01 10:00:00' WHERE workspace_id = ? AND symbol = 'TSLA'",
    ).run(ws);
    db.prepare(
      "UPDATE market_watchlist SET added_at = '2026-01-01 09:00:00' WHERE workspace_id = ? AND symbol = 'AAPL'",
    ).run(ws);
    db.prepare(
      "UPDATE market_watchlist SET added_at = '2026-01-01 09:00:00' WHERE workspace_id = ? AND symbol = 'GOOG'",
    ).run(ws);

    expect(w.listWatchedSymbols(ws)).toEqual(["AAPL", "GOOG", "TSLA"]);
  });

  it("removes only from the given workspace and tolerates a missing symbol", () => {
    w.removeWatchedSymbol(other, "AAPL");
    expect(w.listWatchedSymbols(ws)).toContain("AAPL");

    w.removeWatchedSymbol(ws, "AAPL");
    expect(w.listWatchedSymbols(ws)).not.toContain("AAPL");
    expect(() => w.removeWatchedSymbol(ws, "never-there")).not.toThrow();
  });
});
