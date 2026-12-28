import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import Database from "better-sqlite3";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import { copyPgTransactionToSqlite } from "./helpers/pg-sqlite-mirror";

const holder = vi.hoisted(() => ({ db: null as unknown as Database.Database }));
vi.mock("@/server/db", () => ({ getDb: () => holder.db }));

import { runMigrations } from "@/server/db/migrate";
import { createWorkspace } from "@/server/db/queries/workspaces";
import { createManualTransaction } from "@/server/db/queries/manual-transactions";
import {
  getAllCategories,
  getCategoryById,
  getCategoryByName,
  updateCategoryVatDeductible,
} from "@/server/db/queries/categories";
import { listRules } from "@/server/db/queries/rules";
import { getAppSettings, setGlobalSetting, updateAppSettings } from "@/server/db/queries/settings";
import { cashBetween } from "@/server/finance/facts";
import {
  getCategoryBreakdown,
  getMonthlySummary,
  getTopMerchants,
  getTransactionsSummary,
  getUncategorizedSpend,
} from "@/server/db/queries/transactions";

let workspaceId = 1;
let pg: TestDatabase;

beforeAll(async () => {
  pg = await createTestDatabase("penny_release_diff");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
});

beforeEach(async () => {
  holder.db = new Database(":memory:");
  runMigrations(holder.db);
  holder.db.pragma("foreign_keys = ON");
  workspaceId = createWorkspace("Release coverage").id;
  await pg.owner.query(
    `INSERT INTO workspaces (id, name, slug)
     VALUES ($1, 'Release coverage', 'release-coverage') ON CONFLICT (id) DO NOTHING`,
    [workspaceId],
  );
});

afterEach(() => holder.db.close());

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg?.close();
  await stopSharedPostgres();
});

describe("release diff coverage: server queries", () => {
  it("maps category VAT to a boolean and toggles it on an expense only", () => {
    holder.db
      .prepare(
        "INSERT INTO categories (workspace_id, name, kind, color, vat_deductible) VALUES (?, 'Release Food', 'expense', '#123456', 1)",
      )
      .run(workspaceId);
    const category = getAllCategories(workspaceId, "expense").find(
      (row) => row.name === "Release Food",
    )!;
    expect(category.vatDeductible).toBe(true);
    expect(getCategoryById(workspaceId, category.id)?.vatDeductible).toBe(true);
    expect(getCategoryByName(workspaceId, "release food")?.id).toBe(category.id);
    expect(updateCategoryVatDeductible(workspaceId, category.id, false)).toBe(true);
    expect(getCategoryById(workspaceId, category.id)?.vatDeductible).toBe(false);
    expect(getCategoryById(workspaceId, 9999)).toBeNull();
    expect(getCategoryByName(workspaceId, "missing")).toBeNull();
  });

  it("deletes a legacy rule whose value normalizes to nothing", () => {
    holder.db
      .prepare(
        "INSERT INTO rules (workspace_id, field, op, value, category_id, kind) VALUES (?, 'merchant', 'contains', '  ', NULL, 'expense')",
      )
      .run(workspaceId);
    holder.db
      .prepare(
        "INSERT INTO rules (workspace_id, field, op, value, category_id, kind) VALUES (?, 'merchant', 'contains', 'Cafe', NULL, 'expense')",
      )
      .run(workspaceId);
    const rules = listRules(workspaceId);
    expect(rules).toHaveLength(1);
    expect(rules[0].value).toBe("Cafe");
  });

  it("reads and updates the base currency setting", () => {
    expect(getAppSettings(workspaceId).baseCurrency).toBe("ILS");
    setGlobalSetting("base_currency", "USD");
    expect(getAppSettings(workspaceId).baseCurrency).toBe("USD");
    updateAppSettings(workspaceId, { baseCurrency: "eur" });
    expect(getAppSettings(workspaceId).baseCurrency).toBe("EUR");
    expect(() => updateAppSettings(workspaceId, { baseCurrency: "x" })).toThrow(
      "baseCurrency must be a three-letter code",
    );
  });

  it("excludes hidden account numbers from cashBetween", async () => {
    const id = await createManualTransaction(
      workspaceId,
      { kind: "expense", date: "2026-12-01", amount: 20, description: "Cash" },
      [],
      pg.owner,
    );
    await copyPgTransactionToSqlite(pg.owner, holder.db, workspaceId, id);
    expect((await cashBetween(pg.owner, workspaceId, "2026-12-01", "2026-12-31")).spend).toBe(20);
    expect(
      (await cashBetween(pg.owner, workspaceId, "2026-12-01", "2026-12-31", ["cash"])).spend,
    ).toBe(0);
  });
});

describe("release diff coverage: aggregate exclusions", () => {
  it("removes a hidden account from every aggregate", async () => {
    const id = await createManualTransaction(
      workspaceId,
      { kind: "expense", date: "2026-12-02", amount: 30, description: "Hidden cafe" },
      [],
      pg.owner,
    );
    await copyPgTransactionToSqlite(pg.owner, holder.db, workspaceId, id);
    expect(getUncategorizedSpend(workspaceId, "2026-12-01", "2026-12-31", ["cash"]).count).toBe(0);
    expect(getMonthlySummary(workspaceId, 2, ["cash"])).toEqual([]);
    expect(getTopMerchants(workspaceId, "2026-12-01", "2026-12-31", 10, ["cash"])).toEqual([]);
    expect(getCategoryBreakdown(workspaceId, "2026-12-01", "2026-12-31", ["cash"])).toEqual([]);
    expect(
      getTransactionsSummary(workspaceId, "2026-12-01", "2026-12-31", {
        excludeAccountNumbers: ["cash"],
      }).expense.total,
    ).toBe(0);
  });
});
