import type Database from "better-sqlite3";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

// L3: price alerts keep a row per threshold and flip it inactive when a quote crosses it. These
// cases pin the symbol/number validation, the re-arm upsert and the quote branches the Markets
// route relies on.
process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-price-alerts-queries-"));

let db: Database.Database;
let p: typeof import("@/server/db/queries/price-alerts");
let ws = 0;
let other = 0;

beforeAll(async () => {
  db = (await import("@/server/db")).getDb();
  p = await import("@/server/db/queries/price-alerts");
  const { createWorkspace } = await import("@/server/db/queries/workspaces");
  ws = createWorkspace("Alerts").id;
  other = createWorkspace("Other alerts").id;
});

describe("price alert queries", () => {
  it("returns no alerts for a workspace without any", () => {
    expect(p.listPriceAlerts(ws)).toEqual([]);
  });

  it("normalizes symbols and accepts the separators Yahoo uses", () => {
    expect(p.createPriceAlert(ws, " aapl ", "above", 200)).toMatchObject({
      symbol: "AAPL",
      direction: "above",
      price: 200,
      active: true,
      triggeredAt: null,
    });
    for (const symbol of ["BTC-USD", "GC=F", "^GSPC", "TEVA.TA", "BRK.B"]) {
      expect(p.createPriceAlert(ws, symbol, "below", 1)).toMatchObject({ symbol });
    }
  });

  it("rejects symbols, prices and directions the schema cannot represent", () => {
    expect(p.createPriceAlert(ws, "", "above", 10)).toBeNull();
    expect(p.createPriceAlert(ws, "   ", "above", 10)).toBeNull();
    expect(p.createPriceAlert(ws, "BAD SYMBOL", "above", 10)).toBeNull();
    expect(p.createPriceAlert(ws, "TOOLONGSYMBOL0123456789", "above", 10)).toBeNull();
    expect(p.createPriceAlert(ws, "AAPL", "above", 0)).toBeNull();
    expect(p.createPriceAlert(ws, "AAPL", "above", -1)).toBeNull();
    expect(p.createPriceAlert(ws, "AAPL", "above", Number.NaN)).toBeNull();
    expect(p.createPriceAlert(ws, "AAPL", "above", Number.POSITIVE_INFINITY)).toBeNull();
    expect(p.createPriceAlert(ws, "AAPL", "sideways" as "above", 10)).toBeNull();
  });

  it("lists active alerts before triggered ones, then by symbol", () => {
    for (const [symbol, direction, price] of [
      ["ZZZ", "above", 50],
      ["AAA", "above", 50],
      ["MMM", "above", 50],
    ] as const) {
      p.createPriceAlert(ws, symbol, direction, price);
    }
    db.prepare(
      "UPDATE price_alerts SET active = 0, triggered_at = datetime('now') WHERE workspace_id = ? AND symbol = 'AAA'",
    ).run(ws);

    const symbols = p.listPriceAlerts(ws).map((a) => a.symbol);
    expect(symbols.indexOf("MMM")).toBeLessThan(symbols.indexOf("ZZZ"));
    expect(symbols.at(-1)).toBe("AAA");
  });

  it("re-arms the same threshold after it triggered", () => {
    const before = p.createPriceAlert(ws, "REARM", "above", 100)!;
    p.evaluatePriceAlerts(ws, new Map([["REARM", { price: 120 }]]));
    expect(p.listPriceAlerts(ws).find((a) => a.id === before.id)).toMatchObject({
      active: false,
      triggeredAt: expect.any(String),
    });

    const rearmed = p.createPriceAlert(ws, "REARM", "above", 100)!;
    expect(rearmed).toMatchObject({ id: before.id, active: true, triggeredAt: null });
  });

  it("only triggers a crossed threshold with a finite quote for this workspace", () => {
    const above = p.createPriceAlert(ws, "ABOVE", "above", 100)!;
    const below = p.createPriceAlert(ws, "BELOW", "below", 100)!;
    const otherAlert = p.createPriceAlert(other, "ABOVE", "above", 100)!;

    const noQuote = p.evaluatePriceAlerts(ws, new Map());
    expect(noQuote).toEqual([]);
    expect(
      p.evaluatePriceAlerts(
        ws,
        new Map([["ABOVE", null]]) as Map<string, { price: number } | null>,
      ),
    ).toEqual([]);
    expect(p.evaluatePriceAlerts(ws, new Map([["ABOVE", { price: Number.NaN }]]))).toEqual([]);

    const notCrossed = p.evaluatePriceAlerts(
      ws,
      new Map([
        ["ABOVE", { price: 99 }],
        ["BELOW", { price: 101 }],
      ]),
    );
    expect(notCrossed).toEqual([]);

    const triggered = p.evaluatePriceAlerts(
      ws,
      new Map([
        ["ABOVE", { price: 100 }],
        ["BELOW", { price: 100 }],
      ]),
    );
    expect(triggered.map((a) => a.id).sort()).toEqual([above.id, below.id].sort());
    expect(triggered.every((a) => a.active === false && typeof a.triggeredAt === "string")).toBe(
      true,
    );
    expect(p.listPriceAlerts(other).find((a) => a.id === otherAlert.id)?.active).toBe(true);
  });

  it("deletes only from the requested workspace and reports a missing row", () => {
    const alert = p.createPriceAlert(ws, "DELETE", "above", 10)!;
    expect(p.deletePriceAlert(other, alert.id)).toBe(false);
    expect(p.listPriceAlerts(ws).some((a) => a.id === alert.id)).toBe(true);
    expect(p.deletePriceAlert(ws, alert.id)).toBe(true);
    expect(p.deletePriceAlert(ws, alert.id)).toBe(false);
  });
});
