import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

const quotePrice = vi.hoisted(() => ({ value: 90 }));
const sendResult = vi.hoisted(() => ({ value: true }));
vi.mock("@/server/markets/quotes", () => ({
  getQuotes: vi.fn(async (symbols: string[]) => {
    const out = new Map();
    for (const symbol of symbols) {
      out.set(symbol.toUpperCase(), { symbol, price: quotePrice.value });
    }
    return out;
  }),
}));
vi.mock("@/server/bot/index", () => ({
  sendPriceAlerts: vi.fn(async () => sendResult.value),
}));

let db: TestDatabase;
let alerts: typeof import("@/server/db/queries/price-alerts");
let run: typeof import("@/server/markets/price-alerts-run");
const ws = 1;

beforeAll(async () => {
  db = await createTestDatabase("penny_price_alert_run");
  process.env.PENNY_DATABASE_URL = db.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await db.owner.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
  alerts = await import("@/server/db/queries/price-alerts");
  run = await import("@/server/markets/price-alerts-run");
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await db?.close();
  await stopSharedPostgres();
});

beforeEach(async () => {
  await db.owner.query("DELETE FROM price_alerts");
  quotePrice.value = 90;
  sendResult.value = true;
});

describe("scheduled price alerts", () => {
  it("does not need a screen request to fire, and records delivery", async () => {
    const alert = await alerts.createPriceAlert(ws, "AAPL", "above", 100);
    expect(alert).not.toBeNull();

    const quiet = await run.evaluateWorkspacePriceAlerts(ws);
    expect(quiet).toMatchObject({ evaluated: 1, triggered: 0, delivered: false });

    quotePrice.value = 110;
    const fired = await run.evaluateWorkspacePriceAlerts(ws);
    expect(fired).toMatchObject({ evaluated: 1, triggered: 1, delivered: true });

    const stored = (await alerts.listPriceAlerts(ws)).find((row) => row.id === alert!.id)!;
    expect(stored.active).toBe(false);
    expect(stored.triggeredAt).not.toBeNull();
    expect(stored.deliveredAt).not.toBeNull();

    const again = await run.evaluateWorkspacePriceAlerts(ws);
    expect(again).toMatchObject({ evaluated: 0, triggered: 0, delivered: false });
  });

  it("keeps the alert triggered and undelivered when Telegram cannot send", async () => {
    sendResult.value = false;
    await alerts.createPriceAlert(ws, "MSFT", "above", 100);
    quotePrice.value = 120;

    const result = await run.evaluateWorkspacePriceAlerts(ws);
    expect(result).toMatchObject({ triggered: 1, delivered: false });
    const stored = (await alerts.listPriceAlerts(ws)).find((row) => row.symbol === "MSFT");
    expect(stored).toMatchObject({
      active: false,
      triggeredAt: expect.any(String),
      deliveredAt: null,
    });
  });
});
