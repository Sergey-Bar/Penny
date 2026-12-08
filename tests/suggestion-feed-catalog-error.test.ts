import { beforeAll, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

vi.mock("@/server/benefits/catalog", () => ({
  getBenefitCatalog: () => {
    throw new Error("invalid catalog");
  },
}));

let feed: typeof import("@/server/insights/suggestion-feed");

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-benefits-bad-"));
  const db = await import("@/server/db");
  const { runMigrations } = await import("@/server/db/migrate");
  runMigrations(db.getDb());
  const manual = await import("@/server/db/queries/manual-transactions");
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
  feed = await import("@/server/insights/suggestion-feed");
});

describe("suggestion feed with a broken benefits catalog", () => {
  it("keeps suggestions working and omits only the offer matches", async () => {
    const payload = await feed.buildSuggestionFeed(1, "2026-11-30");
    expect(payload.suggestions.some((suggestion) => suggestion.type === "fees")).toBe(true);
    expect(payload.benefitMatches).toEqual([]);
  });
});
