import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

let db: ReturnType<typeof import("@/server/db").getDb>;
let pack: typeof import("@/server/finance/report-pack");
let settings: typeof import("@/server/db/queries/settings");
let ws = 0;

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-report-pack-"));
  db = (await import("@/server/db")).getDb();
  pack = await import("@/server/finance/report-pack");
  settings = await import("@/server/db/queries/settings");
  ws = (db.prepare("SELECT id FROM workspaces LIMIT 1").get() as { id: number }).id;
  const tax = await import("@/server/tax/center");
  tax.createTaxLot(ws, {
    name: "Acme",
    symbol: "ACME",
    acquiredAt: "2024-01-10",
    quantity: 10,
    costIls: 1000,
  });
  tax.sellTaxLots(ws, { symbol: "ACME", soldAt: "2026-02-01", quantity: 10, proceedsIls: 1500 });
  tax.createTaxDividend(ws, { name: "Acme", paidAt: "2026-03-01", grossIls: 80 });
  tax.createTaxDividend(ws, { name: "Acme", paidAt: "2025-03-01", grossIls: 999 });
  db.prepare(
    "INSERT INTO assets (workspace_id, name, type, currency, manual_value) VALUES (?, 'Fund', 'pension', 'ILS', 5000)",
  ).run(ws);
});

const year = { from: "2026-01-01", to: "2026-12-31" };

describe("report pack service", () => {
  it("reports gains and dividends of the report year", () => {
    const [table] = pack.buildReportPack(ws, { ...year, sections: ["tax"] }).sections;
    expect(table.rows).toEqual([
      ["realized_gains", 500],
      ["dividends", 80],
    ]);
  });

  it("builds every section, and falls back when the request is not usable", () => {
    const full = pack.buildReportPack(ws, { from: "x", to: "y", sections: ["nope"], locale: "en" });
    expect(full.sections).toHaveLength(8);
    expect(full.from).toMatch(/^\d{4}-01-01$/);
    expect(full.locale).toBe("en");
    expect(full.sections.find((s) => s.id === "pension")?.rows).toEqual([
      ["Fund", "", 5000, "ILS"],
    ]);
    expect(pack.buildReportPack(ws, { from: "2026-05-01", to: "2026-04-01" }).to).toBe(
      "2026-05-01",
    );
    const month = { from: "2026-11-01", to: "2026-11-30", sections: ["budget"] };
    expect(pack.buildReportPack(ws, month).sections[0].rows.length).toBeGreaterThan(0);
  });

  it("saves, replaces and deletes views, and survives a damaged setting", () => {
    const view = { id: "a", name: "Annual", ...year, sections: ["tax"] };
    expect(pack.listReportViews(ws)).toEqual([]);
    pack.saveReportView(ws, view);
    pack.saveReportView(ws, { ...view, name: "Renamed" });
    expect(pack.listReportViews(ws).map((v) => v.name)).toEqual(["Renamed"]);
    expect(() => pack.saveReportView(ws, { id: "b" })).toThrow("Invalid report view");
    expect(pack.deleteReportView(ws, "missing")).toBe(false);
    expect(pack.deleteReportView(ws, "a")).toBe(true);
    for (const bad of ["{not json", "{}"]) {
      settings.setWorkspaceSetting(ws, "report_pack_views", bad);
      expect(pack.listReportViews(ws)).toEqual([]);
    }
  });
});
