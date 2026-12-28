import type Database from "better-sqlite3";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AssetInput } from "@/lib/types";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

// L3: the asset, snapshot and account-balance write model. These are the rows behind net worth and
// the account forecast, so the tests exercise ordering, workspace scoping, upserts and the
// identity rules that decide whether a synced balance is linked to an account row or stays legacy.
process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-assets-queries-"));

let db: Database.Database;
let a: typeof import("@/server/db/queries/assets");
let ws = 0;
let other = 0;
let testDb: TestDatabase;
let pgWs = 0;

function asset(input: Partial<AssetInput> & Pick<AssetInput, "name" | "type">): AssetInput {
  return {
    currency: "ILS",
    symbol: null,
    quantity: null,
    manualValue: null,
    costBasis: null,
    liquid: true,
    note: null,
    feeDeposit: null,
    feeBalance: null,
    monthlyDeposit: null,
    interestRate: null,
    monthlyPayment: null,
    ...input,
  } as AssetInput;
}

beforeAll(async () => {
  testDb = await createTestDatabase("penny_assets_queries");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  const row = await testDb.owner.get<{ id: string }>(
    `INSERT INTO workspaces (name, slug) VALUES ('Assets PG', 'assets-pg') RETURNING id::text AS id`,
  );
  pgWs = Number(row!.id);
  db = (await import("@/server/db")).getDb();
  a = await import("@/server/db/queries/assets");
  const { createWorkspace } = await import("@/server/db/queries/workspaces");
  ws = createWorkspace("Assets").id;
  other = createWorkspace("Other assets").id;
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  delete process.env.PENNY_DATABASE_APP_URL;
  await testDb?.close();
  await stopSharedPostgres();
});

describe("asset rows", () => {
  it("returns no rows for a workspace without assets", () => {
    expect(a.listAssets(ws)).toEqual([]);
  });

  it("creates several assets and keeps liabilities in their own ordering group", () => {
    const count = a.createAssets(ws, [
      asset({ name: "Zebra stock", type: "stock", manualValue: 100, liquid: true }),
      asset({ name: "Home", type: "real_estate", manualValue: 500_000, liquid: false }),
      asset({ name: "Mortgage", type: "mortgage", manualValue: 200_000, liquid: false }),
      asset({ name: "Alpha fund", type: "fund", manualValue: 50, liquid: false }),
    ]);
    expect(count).toBe(4);

    const rows = a.listAssets(ws);
    expect(rows.map((r) => r.name)).toEqual(["Alpha fund", "Home", "Zebra stock", "Mortgage"]);
    expect(rows.find((r) => r.name === "Mortgage")?.isLiability).toBe(true);
    expect(rows.find((r) => r.name === "Alpha fund")?.liquid).toBe(false);
    expect(rows.find((r) => r.name === "Zebra stock")?.liquid).toBe(true);
  });

  it("updates only its own workspace and returns false for missing or foreign rows", () => {
    const id = Number(
      (
        db
          .prepare("SELECT id FROM assets WHERE workspace_id = ? AND name = 'Zebra stock'")
          .get(ws) as { id: number }
      ).id,
    );
    const extended = {
      ...asset({ name: "Zebra stock", type: "stock", manualValue: 150, liquid: true }),
      city: "Tel Aviv",
      street: "Herzl",
      rooms: 3,
      sizeM2: 80,
      purchasePrice: 1_000_000,
      purchaseMonth: "2020-01",
      costFx: 3.2,
      fundId: 42,
      fundSource: "gemel",
    } as AssetInput;

    expect(a.updateAsset(other, id, extended)).toBe(false);
    expect(a.updateAsset(ws, 999_999, extended)).toBe(false);
    expect(a.updateAsset(ws, id, extended)).toBe(true);
    expect(a.listAssets(ws).find((r) => r.id === id)?.manualValue).toBe(150);

    expect(a.deleteAsset(other, id)).toBe(false);
    expect(a.deleteAsset(ws, 999_999)).toBe(false);
    expect(a.deleteAsset(ws, id)).toBe(true);
    expect(a.listAssets(ws).some((r) => r.id === id)).toBe(false);
  });
});

describe("snapshots and net-worth history", () => {
  it("records the household share and origin, and keeps them when an edit omits them", async () => {
    const accounts = await import("@/server/db/queries/accounts");
    a.createAssets(ws, [
      asset({
        name: "Shared flat",
        type: "real_estate",
        manualValue: 1_000_000,
        ownershipSharePct: 50,
        origin: "joint",
      }),
    ]);
    const id = a.listAssets(ws).find((row) => row.name === "Shared flat")!.id;
    expect(a.listAssets(ws).find((row) => row.id === id)).toMatchObject({
      ownershipSharePct: 50,
      origin: "joint",
    });
    a.updateAsset(
      ws,
      id,
      asset({ name: "Shared flat", type: "real_estate", manualValue: 1_000_000 }),
    );
    expect(a.listAssets(ws).find((row) => row.id === id)).toMatchObject({
      ownershipSharePct: 50,
      origin: "joint",
    });

    const account = await accounts.createAccountResult(pgWs, {
      provider: "manual",
      kind: "bank",
      number: "OWN-1",
      label: "Own account",
      currency: "ILS",
    });
    expect(await accounts.updateAccountOwnership(pgWs, account.account.id, 40, "inherited")).toBe(
      true,
    );
    expect(await accounts.getAccount(pgWs, account.account.id)).toMatchObject({
      ownershipSharePct: 40,
      origin: "inherited",
    });
  });

  it("replaces an unlinked balance when a linked balance is written", () => {
    const accountId = Number(
      db
        .prepare(
          "INSERT INTO accounts (workspace_id, provider, kind, number, label) VALUES (?, 'discount', 'bank', '7200', 'Discount')",
        )
        .run(ws).lastInsertRowid,
    );
    db.prepare(
      "INSERT INTO account_balances (workspace_id, provider, account_number, balance, updated_at) VALUES (?, 'discount', '7200', 50, datetime('now'))",
    ).run(ws);
    a.saveAccountBalances(ws, "discount", [{ accountNumber: "7200", balance: 75 }], "2026-01-01");
    expect(
      db
        .prepare(
          `SELECT account_id AS accountId, balance FROM account_balances
           WHERE workspace_id = ? AND provider = 'discount' AND account_number = '7200'`,
        )
        .all(ws),
    ).toEqual([{ accountId, balance: 75 }]);
  });

  it("upserts snapshots per asset and date", () => {
    a.createAssets(ws, [
      asset({ name: "Snapshot stock", type: "stock", manualValue: 1_000 }),
      asset({ name: "Snapshot loan", type: "loan", manualValue: 100, liquid: false }),
    ]);
    const ids = a.listAssets(ws).filter((r) => r.name.startsWith("Snapshot"));
    const ownId = ids.find((r) => r.name === "Snapshot stock")!.id;
    const debtId = ids.find((r) => r.name === "Snapshot loan")!.id;

    a.saveSnapshots("2026-01-01", [
      { assetId: ownId, valueIls: 1_000 },
      { assetId: debtId, valueIls: 100 },
    ]);
    a.saveSnapshots("2026-01-01", [{ assetId: ownId, valueIls: 1_050 }]);
    a.saveSnapshots("2026-01-02", [{ assetId: ownId, valueIls: 1_100 }]);

    const snapshots = a.assetSnapshots(ws);
    expect(snapshots.get(ownId)).toEqual([
      { date: "2026-01-01", valueIls: 1_050 },
      { date: "2026-01-02", valueIls: 1_100 },
    ]);
    expect(snapshots.get(debtId)).toEqual([{ date: "2026-01-01", valueIls: 100 }]);

    const history = a.netWorthHistory(ws);
    expect(history).toEqual([
      { date: "2026-01-01", netWorth: 950 },
      { date: "2026-01-02", netWorth: 1_000 },
    ]);
  });

  it("stores daily and manual totals and only shows manual months before tracking", () => {
    a.saveManualNetWorth(ws, "2025-12-01", 700);
    a.saveManualNetWorth(ws, "2025-12-01", 750);
    a.saveManualNetWorth(ws, "2026-01-04", 9_999);
    a.saveDailyNetWorth(ws, "2026-01-03", 1_200);
    a.saveDailyNetWorth(ws, "2026-01-03", 1_250);

    const history = a.netWorthHistory(ws);
    expect(history[0]).toEqual({ date: "2025-12-01", netWorth: 750, manual: true });
    expect(history.some((h) => h.date === "2026-01-03" && h.netWorth === 1_250)).toBe(true);
    expect(history.some((h) => h.date === "2026-01-04")).toBe(false);

    expect(a.deleteManualNetWorth(ws, "2025-12-01")).toBe(true);
    expect(a.deleteManualNetWorth(ws, "2025-12-01")).toBe(false);
    expect(a.deleteManualNetWorth(ws, "2026-01-04")).toBe(true);
    expect(a.netWorthHistory(ws).some((h) => h.date === "2025-12-01")).toBe(false);
  });
});

describe("account balances", () => {
  it("keeps an unlinked balance as one legacy row that is updated in place", () => {
    a.saveAccountBalances(ws, "leumi", [{ accountNumber: "111", balance: 100 }], "2026-01-01");
    a.saveAccountBalances(ws, "leumi", [{ accountNumber: "111", balance: 125 }], "2026-01-01");

    const rows = a.listAccountBalances(ws).filter((r) => r.accountNumber === "111");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ provider: "leumi", balance: 125 });
  });

  it("keeps a newer stored balance when an older sync arrives", () => {
    db.prepare(
      `INSERT INTO account_balances (workspace_id, provider, account_number, balance, as_of, updated_at)
       VALUES (?, 'leumi', '112', 400, '2099-01-01', datetime('now'))`,
    ).run(ws);
    a.saveAccountBalances(ws, "leumi", [{ accountNumber: "112", balance: 300 }], "2026-01-01");
    const row = a.listAccountBalances(ws).find((r) => r.accountNumber === "112");
    expect(row).toMatchObject({ balance: 400 });
  });

  it("skips a sync row with no balance and keeps the previous one", () => {
    a.saveAccountBalances(
      ws,
      "leumi",
      [{ accountNumber: "222" }, { accountNumber: "222", balance: 10 }],
      "2026-01-01",
    );
    expect(a.listAccountBalances(ws).filter((r) => r.accountNumber === "222")).toHaveLength(1);
  });

  it("links a matched account and removes its legacy row", () => {
    a.saveAccountBalances(ws, "leumi", [{ accountNumber: "333", balance: 1 }], "2026-01-01");
    db.prepare(
      `INSERT INTO accounts (workspace_id, provider, kind, number, label, currency)
       VALUES (?, 'leumi', 'bank', '333', 'Leumi 333', 'ILS')`,
    ).run(ws);

    a.saveAccountBalances(ws, "leumi", [{ accountNumber: "333", balance: 2 }], "2026-01-01");
    const rows = a.listAccountBalances(ws).filter((r) => r.accountNumber === "333");
    expect(rows).toHaveLength(1);
    expect(rows[0].balance).toBe(2);
    expect(
      db
        .prepare(
          "SELECT account_id AS accountId FROM account_balances WHERE workspace_id = ? AND account_number = '333'",
        )
        .get(ws),
    ).toMatchObject({ accountId: expect.any(Number) });
  });

  it("keeps a legacy row when two accounts share the provider and number", () => {
    db.prepare(
      `INSERT INTO accounts (workspace_id, provider, kind, number, label, currency)
       VALUES (?, 'hapoalim', 'bank', '444', 'Hapoalim ILS', 'ILS')`,
    ).run(ws);
    db.prepare(
      `INSERT INTO accounts (workspace_id, provider, kind, number, label, currency)
       VALUES (?, 'hapoalim', 'bank', '444', 'Hapoalim USD', 'USD')`,
    ).run(ws);
    a.saveAccountBalances(ws, "hapoalim", [{ accountNumber: "444", balance: 9 }], "2026-01-01");

    const row = db
      .prepare(
        "SELECT account_id AS accountId, balance FROM account_balances WHERE workspace_id = ? AND provider = 'hapoalim' AND account_number = '444'",
      )
      .get(ws);
    expect(row).toMatchObject({ accountId: null, balance: 9 });
  });

  it("keeps the day's drift finding when a same-day sync cannot re-check it", () => {
    const accountsId = Number(
      db
        .prepare(
          `INSERT INTO accounts (workspace_id, provider, kind, number, label, currency)
           VALUES (?, 'discount', 'bank', '555', 'Discount', 'ILS')`,
        )
        .run(ws).lastInsertRowid,
    );
    db.prepare(
      `INSERT INTO account_balances (workspace_id, provider, account_number, account_id, balance, drift, updated_at)
       VALUES (?, 'discount', '555', ?, 100, 7, datetime('now'))`,
    ).run(ws, accountsId);

    a.saveAccountBalances(
      ws,
      "discount",
      [{ accountNumber: "555", balance: 90, skipDriftCheck: true }],
      "2026-01-01",
    );
    const row = a.listAccountBalances(ws).find((r) => r.accountNumber === "555");
    expect(row).toMatchObject({ balance: 90, drift: 7 });
  });
});

describe("asset history provider series", () => {
  it("groups snapshots by the provider encoded in the note or details", () => {
    a.createAssets(ws, [
      asset({ name: "Pension A", type: "pension", manualValue: 100, note: "pension:clalit" }),
      asset({
        name: "Pension B",
        type: "pension",
        manualValue: 80,
        note: "pension:123",
      }),
      asset({
        name: "Bank security",
        type: "stock",
        manualValue: 60,
        note: "bank-securities:hapoalim:111:222",
      }),
      asset({ name: "Odd details", type: "stock", manualValue: 40, note: "misc" }),
    ]);
    const rows = a.listAssets(ws);
    const pensionA = rows.find((r) => r.name === "Pension A")!;
    const pensionB = rows.find((r) => r.name === "Pension B")!;
    const security = rows.find((r) => r.name === "Bank security")!;
    const odd = rows.find((r) => r.name === "Odd details")!;

    db.prepare("UPDATE assets SET details = ? WHERE id = ?").run(
      JSON.stringify({ provider: "harel" }),
      pensionB.id,
    );
    db.prepare("UPDATE assets SET details = '{bad json' WHERE id = ?").run(odd.id);

    a.saveSnapshots("2026-02-01", [
      { assetId: pensionA.id, valueIls: 100 },
      { assetId: pensionB.id, valueIls: 80 },
      { assetId: security.id, valueIls: 60 },
      { assetId: odd.id, valueIls: 40 },
    ]);
    a.saveSnapshots("2026-02-02", [
      { assetId: pensionA.id, valueIls: 120 },
      { assetId: pensionB.id, valueIls: 90 },
    ]);

    const payload = a.getAssetHistoryPayload(ws);
    expect(payload.byAsset[pensionA.id].map((p) => p.valueIls)).toEqual([100, 120]);
    expect(payload.byProvider.clalit).toEqual([
      { date: "2026-02-01", valueIls: 100, costBasisIls: null },
      { date: "2026-02-02", valueIls: 120, costBasisIls: null },
    ]);
    expect(payload.byProvider.harel).toEqual([
      { date: "2026-02-01", valueIls: 80, costBasisIls: null },
      { date: "2026-02-02", valueIls: 90, costBasisIls: null },
    ]);
    expect(payload.byProvider.hapoalim).toEqual([
      { date: "2026-02-01", valueIls: 60, costBasisIls: null },
    ]);
    expect(payload.byProvider.menora).toBeUndefined();
  });

  it("adds up several holdings of one provider on the same date", () => {
    a.createAssets(ws, [
      asset({ name: "Clalit one", type: "pension", manualValue: 10, note: "pension:clalit" }),
      asset({ name: "Clalit two", type: "pension", manualValue: 20, note: "pension:clalit" }),
    ]);
    const rows = a.listAssets(ws).filter((r) => r.name.startsWith("Clalit"));
    a.saveSnapshots("2026-03-01", [
      { assetId: rows[0].id, valueIls: 10 },
      { assetId: rows[1].id, valueIls: 20 },
    ]);
    const series = a.getAssetHistoryPayload(ws).byProvider.clalit;
    expect(series.at(-1)).toEqual({
      date: "2026-03-01",
      valueIls: 150,
      costBasisIls: null,
    });
  });
});

describe("bank securities snapshots", () => {
  function holding(overrides: Record<string, unknown> = {}) {
    return {
      accountNumber: "777",
      equityNumber: "E1",
      name: "Holding",
      type: "fund" as const,
      currency: "ILS",
      symbol: null,
      quantity: 1,
      value: 100,
      valueIls: 100,
      costBasis: 80,
      ...overrides,
    };
  }

  it("falls back to the native value for ILS holdings without an ILS value", () => {
    a.saveBankSecurities(ws, "hapoalim", [holding({ valueIls: null })], {
      accountNumbers: ["777"],
    });
    const row = db
      .prepare(
        "SELECT id FROM assets WHERE workspace_id = ? AND note = 'bank-securities:hapoalim:777:E1'",
      )
      .get(ws) as { id: number };
    const snapshot = db
      .prepare(
        "SELECT value_ils AS valueIls, cost_basis_ils AS costBasisIls FROM asset_snapshots WHERE asset_id = ?",
      )
      .get(row.id);
    expect(snapshot).toMatchObject({ valueIls: 100, costBasisIls: 80 });
  });

  it("removes a provider-wide stale holding that never had a snapshot", () => {
    a.saveBankSecurities(ws, "cal", [
      holding({ accountNumber: "888", equityNumber: "E2", currency: "USD", valueIls: null }),
    ]);
    const before = db
      .prepare(
        "SELECT id FROM assets WHERE workspace_id = ? AND note = 'bank-securities:cal:888:E2'",
      )
      .get(ws);
    expect(before).toBeDefined();

    a.saveBankSecurities(ws, "cal", []);
    expect(
      db
        .prepare(
          "SELECT id FROM assets WHERE workspace_id = ? AND note = 'bank-securities:cal:888:E2'",
        )
        .get(ws),
    ).toBeUndefined();
  });

  it("records credential ownership in the details JSON", () => {
    a.saveBankSecurities(
      ws,
      "max",
      [holding({ accountNumber: "999", equityNumber: "E3", details: { sector: "tech" } })],
      { credentialId: 5, accountNumbers: ["999"] },
    );
    const row = db
      .prepare(
        "SELECT details FROM assets WHERE workspace_id = ? AND note = 'bank-securities:max:5:999:E3'",
      )
      .get(ws) as { details: string };
    expect(JSON.parse(row.details)).toMatchObject({
      sector: "tech",
      provider: "max",
      credentialId: 5,
    });
  });
});
