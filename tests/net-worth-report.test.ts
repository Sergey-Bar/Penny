import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const holder = vi.hoisted(() => ({ db: null as unknown as Database.Database }));
vi.mock("@/server/db", () => ({ getDb: () => holder.db }));

import { runMigrations } from "@/server/db/migrate";
import { netWorthReport } from "@/server/db/queries/reports";

beforeEach(() => {
  holder.db = new Database(":memory:");
  runMigrations(holder.db);
  holder.db.pragma("foreign_keys=ON");
  holder.db
    .prepare(
      "INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date) VALUES (1, 'manual', datetime('now'), 'completed', '2026-01-01')",
    )
    .run();
});
afterEach(() => holder.db.close());

describe("net worth report", () => {
  it("builds monthly net worth and saved-versus-market drivers", () => {
    const asset = Number(
      holder.db
        .prepare(
          "INSERT INTO assets (workspace_id, name, type, currency, symbol, quantity, manual_value) VALUES (1, 'Portfolio', 'stock', 'ILS', 'AAA', 1, 1000)",
        )
        .run().lastInsertRowid,
    );
    holder.db
      .prepare(
        "INSERT INTO asset_snapshots (asset_id, date, value_ils) VALUES (?, '2026-01-31', 1000)",
      )
      .run(asset);
    holder.db
      .prepare(
        "INSERT INTO asset_snapshots (asset_id, date, value_ils) VALUES (?, '2026-02-28', 1200)",
      )
      .run(asset);
    const add = (amount: number, kind: "income" | "expense", date: string) =>
      holder.db
        .prepare(
          `INSERT INTO transactions
             (workspace_id, account_number, date, processed_date, original_amount, original_currency,
              charged_amount, charged_currency, description, type, status, provider, sync_run_id,
              dedup_hash, kind)
           VALUES (1, 'A1', ?, ?, ?, 'ILS', ?, 'ILS', 'x', 'normal', 'completed', 'manual', 1, ?, ?)`,
        )
        .run(date, date, amount, amount, `${kind}-${date}`, kind);
    add(1000, "income", "2026-02-01");
    add(-200, "expense", "2026-02-02");

    const report = netWorthReport(1, "2026-03-15", 3);
    expect(report.history.at(-1)).toEqual({ date: "2026-02-28", netWorth: 1200 });
    expect(report.drivers.at(-1)).toMatchObject({ month: "2026-02", change: 200, saved: 800 });
  });

  it("subtracts liabilities and carries an asset forward into a month with no snapshot", () => {
    const insertAsset = (name: string, liability: boolean) =>
      Number(
        holder.db
          .prepare(
            `INSERT INTO assets (workspace_id, name, type, currency, symbol, quantity, manual_value, is_liability)
             VALUES (1, ?, ?, 'ILS', 'AAA', 1, 0, ?)`,
          )
          .run(name, liability ? "mortgage" : "stock", liability ? 1 : 0).lastInsertRowid,
      );
    const home = insertAsset("Home", false);
    const mortgage = insertAsset("Mortgage", true);
    const savings = insertAsset("Savings", false);
    const snap = (assetId: number, date: string, value: number) =>
      holder.db
        .prepare("INSERT INTO asset_snapshots (asset_id, date, value_ils) VALUES (?, ?, ?)")
        .run(assetId, date, value);
    snap(home, "2026-01-31", 2_000_000);
    snap(mortgage, "2026-01-31", 1_200_000);
    snap(savings, "2026-02-28", 500);

    expect(netWorthReport(1, "2026-03-15", 3).history).toEqual([
      { date: "2026-01-31", netWorth: 800_000 },
      { date: "2026-02-28", netWorth: 800_500 },
    ]);
  });

  it("honours the months argument instead of returning every snapshot ever recorded", () => {
    const asset = Number(
      holder.db
        .prepare(
          "INSERT INTO assets (workspace_id, name, type, currency, symbol, quantity, manual_value) VALUES (1, 'Old', 'stock', 'ILS', 'AAA', 1, 100)",
        )
        .run().lastInsertRowid,
    );
    const snap = (date: string, value: number) =>
      holder.db
        .prepare("INSERT INTO asset_snapshots (asset_id, date, value_ils) VALUES (?, ?, ?)")
        .run(asset, date, value);
    snap("2025-12-31", 100);
    snap("2026-01-31", 200);
    snap("2026-02-28", 300);

    expect(netWorthReport(1, "2026-03-15", 12).history).toHaveLength(3);
    expect(netWorthReport(1, "2026-03-15", 3).history).toEqual([
      { date: "2026-01-31", netWorth: 200 },
      { date: "2026-02-28", netWorth: 300 },
    ]);
    expect(netWorthReport(1, "2026-03-15", 3).drivers).toHaveLength(1);
  });

  it("returns an empty report for a workspace with no assets", () => {
    expect(netWorthReport(1, "2026-03-15", 3)).toEqual({ history: [], drivers: [] });
  });
});
