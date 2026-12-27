import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

// L3: price alerts keep a row per threshold and flip it inactive when a quote crosses it. These
// cases pin the symbol/number validation, the re-arm upsert and the quote branches the Markets
// route relies on.
let db: TestDatabase;
let p: typeof import("@/server/db/queries/price-alerts");
let ws = 0;
let other = 0;

beforeAll(async () => {
  db = await createTestDatabase("penny_price_alerts_queries");
  process.env.PENNY_DATABASE_URL = db.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  const inserted = await db.owner.get<{ id: string }>(
    "INSERT INTO workspaces (name, slug) VALUES ('Alerts', 'alerts') RETURNING id::text AS id",
  );
  ws = Number(inserted!.id);
  const otherRow = await db.owner.get<{ id: string }>(
    "INSERT INTO workspaces (name, slug) VALUES ('Other alerts', 'other-alerts') RETURNING id::text AS id",
  );
  other = Number(otherRow!.id);
  p = await import("@/server/db/queries/price-alerts");
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await db?.close();
  await stopSharedPostgres();
});

describe("price alert queries", () => {
  it("returns no alerts for a workspace without any", async () => {
    expect(await p.listPriceAlerts(ws)).toEqual([]);
  });

  it("normalizes symbols and accepts the separators Yahoo uses", async () => {
    expect(await p.createPriceAlert(ws, " aapl ", "above", 200)).toMatchObject({
      symbol: "AAPL",
      direction: "above",
      price: 200,
      active: true,
      triggeredAt: null,
    });
    for (const symbol of ["BTC-USD", "GC=F", "^GSPC", "TEVA.TA", "BRK.B"]) {
      expect(await p.createPriceAlert(ws, symbol, "below", 1)).toMatchObject({ symbol });
    }
  });

  it("rejects symbols, prices and directions the schema cannot represent", async () => {
    expect(await p.createPriceAlert(ws, "", "above", 10)).toBeNull();
    expect(await p.createPriceAlert(ws, "   ", "above", 10)).toBeNull();
    expect(await p.createPriceAlert(ws, "BAD SYMBOL", "above", 10)).toBeNull();
    expect(await p.createPriceAlert(ws, "TOOLONGSYMBOL0123456789", "above", 10)).toBeNull();
    expect(await p.createPriceAlert(ws, "AAPL", "above", 0)).toBeNull();
    expect(await p.createPriceAlert(ws, "AAPL", "above", -1)).toBeNull();
    expect(await p.createPriceAlert(ws, "AAPL", "above", Number.NaN)).toBeNull();
    expect(await p.createPriceAlert(ws, "AAPL", "above", Number.POSITIVE_INFINITY)).toBeNull();
    expect(await p.createPriceAlert(ws, "AAPL", "sideways" as "above", 10)).toBeNull();
  });

  it("lists active alerts before triggered ones, then by symbol", async () => {
    for (const [symbol, direction, price] of [
      ["ZZZ", "above", 50],
      ["AAA", "above", 50],
      ["MMM", "above", 50],
    ] as const) {
      await p.createPriceAlert(ws, symbol, direction, price);
    }
    await db.owner.query(
      "UPDATE price_alerts SET active = false, triggered_at = now() WHERE workspace_id = $1 AND symbol = 'AAA'",
      [ws],
    );

    const symbols = (await p.listPriceAlerts(ws)).map((a) => a.symbol);
    expect(symbols.indexOf("MMM")).toBeLessThan(symbols.indexOf("ZZZ"));
    expect(symbols.at(-1)).toBe("AAA");
  });

  it("re-arms the same threshold after it triggered", async () => {
    const before = (await p.createPriceAlert(ws, "REARM", "above", 100))!;
    await p.evaluatePriceAlerts(ws, new Map([["REARM", { price: 120 }]]));
    expect((await p.listPriceAlerts(ws)).find((a) => a.id === before.id)).toMatchObject({
      active: false,
      triggeredAt: expect.any(String),
    });

    const rearmed = (await p.createPriceAlert(ws, "REARM", "above", 100))!;
    expect(rearmed).toMatchObject({ id: before.id, active: true, triggeredAt: null });
  });

  it("only triggers a crossed threshold with a finite quote for this workspace", async () => {
    const above = (await p.createPriceAlert(ws, "ABOVE", "above", 100))!;
    const below = (await p.createPriceAlert(ws, "BELOW", "below", 100))!;
    const otherAlert = (await p.createPriceAlert(other, "ABOVE", "above", 100))!;

    const noQuote = await p.evaluatePriceAlerts(ws, new Map());
    expect(noQuote).toEqual([]);
    expect(
      await p.evaluatePriceAlerts(
        ws,
        new Map([["ABOVE", null]]) as Map<string, { price: number } | null>,
      ),
    ).toEqual([]);
    expect(await p.evaluatePriceAlerts(ws, new Map([["ABOVE", { price: Number.NaN }]]))).toEqual(
      [],
    );

    const notCrossed = await p.evaluatePriceAlerts(
      ws,
      new Map([
        ["ABOVE", { price: 99 }],
        ["BELOW", { price: 101 }],
      ]),
    );
    expect(notCrossed).toEqual([]);

    const triggered = await p.evaluatePriceAlerts(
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
    expect((await p.listPriceAlerts(other)).find((a) => a.id === otherAlert.id)?.active).toBe(true);
  });

  it("deletes only from the requested workspace and reports a missing row", async () => {
    const alert = (await p.createPriceAlert(ws, "DELETE", "above", 10))!;
    expect(await p.deletePriceAlert(other, alert.id)).toBe(false);
    expect((await p.listPriceAlerts(ws)).some((a) => a.id === alert.id)).toBe(true);
    expect(await p.deletePriceAlert(ws, alert.id)).toBe(true);
    expect(await p.deletePriceAlert(ws, alert.id)).toBe(false);
  });
});
