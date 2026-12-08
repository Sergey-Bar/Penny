import { beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

let feed: typeof import("@/server/insights/suggestion-feed");
let db: typeof import("@/server/db");
let manual: typeof import("@/server/db/queries/manual-transactions");
let assets: typeof import("@/server/db/queries/assets");
let workspaces: typeof import("@/server/db/queries/workspaces");
let catalogModule: typeof import("@/server/benefits/catalog");
let settings: typeof import("@/server/db/queries/settings");
let emptyWorkspace = 0;

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-benefits-feed-"));
  const dbModule = await import("@/server/db");
  const { runMigrations } = await import("@/server/db/migrate");
  runMigrations(dbModule.getDb());
  db = dbModule;
  feed = await import("@/server/insights/suggestion-feed");
  manual = await import("@/server/db/queries/manual-transactions");
  assets = await import("@/server/db/queries/assets");
  workspaces = await import("@/server/db/queries/workspaces");
  catalogModule = await import("@/server/benefits/catalog");
  settings = await import("@/server/db/queries/settings");

  for (const month of ["2026-04", "2026-05", "2026-06", "2026-07", "2026-08", "2026-09"]) {
    manual.createManualTransaction(
      db.getDb(),
      1,
      {
        kind: "expense",
        amount: 30,
        date: `${month}-01`,
        description: "דמי ניהול חשבון",
        account: "cash",
      },
      [],
    );
    manual.createManualTransaction(
      db.getDb(),
      1,
      {
        kind: "income",
        amount: 12_000,
        date: `${month}-10`,
        description: "Salary",
        account: "cash",
      },
      [],
    );
  }
  assets.createAssets(1, [
    {
      name: "Checking",
      type: "cash",
      currency: "ILS",
      symbol: null,
      quantity: null,
      manualValue: 20_000,
      costBasis: null,
      liquid: true,
      note: null,
      feeDeposit: null,
      feeBalance: null,
      monthlyDeposit: null,
      interestRate: null,
      monthlyPayment: null,
    },
  ]);
  emptyWorkspace = workspaces.createWorkspace("No data").id;
});

describe("suggestion feed benefits", () => {
  it("includes data-backed benefit matches", async () => {
    const payload = await feed.buildSuggestionFeed(1, "2026-12-07");
    expect(Array.isArray(payload.benefitMatches)).toBe(true);
    expect(payload.benefitMatches.length).toBeGreaterThan(0);
    expect(payload.benefitMatches.some((match) => match.benefitId === "onezero-bank")).toBe(true);
    expect(payload.benefitPersonalization).toBe(true);
  });

  it("does not duplicate a match", async () => {
    const payload = await feed.buildSuggestionFeed(1, "2026-12-07");
    const ids = payload.benefitMatches.map((match) => match.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("hides expired offers from the feed", async () => {
    const catalog = catalogModule
      .getBenefitCatalog()
      .map((offer) =>
        offer.id === "onezero-bank" ? { ...offer, validUntil: "2026-01-01" } : offer,
      );
    const payload = await feed.buildSuggestionFeed(1, "2026-12-07", { catalog });
    expect(payload.benefitMatches.some((match) => match.benefitId === "onezero-bank")).toBe(false);
  });

  it("filters dismissed benefit matches", async () => {
    db.getDb()
      .prepare(
        "INSERT OR IGNORE INTO dismissed_suggestions (workspace_id, key) VALUES (1, 'benefit:onezero-bank')",
      )
      .run();
    const payload = await feed.buildSuggestionFeed(1, "2026-12-07");
    expect(payload.benefitMatches.some((match) => match.benefitId === "onezero-bank")).toBe(false);
    db.getDb()
      .prepare("DELETE FROM dismissed_suggestions WHERE workspace_id = 1 AND key = ?")
      .run("benefit:onezero-bank");
  });

  it("returns no matches when personalized benefits are off", async () => {
    settings.updateAppSettings(1, { benefitPersonalization: false });
    const payload = await feed.buildSuggestionFeed(1, "2026-12-07");
    expect(payload.benefitMatches).toEqual([]);
    expect(payload.benefitPersonalization).toBe(false);
    settings.updateAppSettings(1, { benefitPersonalization: true });
  });

  it("returns an empty list when there is no data", async () => {
    const payload = await feed.buildSuggestionFeed(emptyWorkspace, "2026-12-07");
    expect(payload.benefitMatches).toEqual([]);
  });
});
