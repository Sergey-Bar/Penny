import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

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

let getDb: typeof import("@/server/db").getDb;
let alerts: typeof import("@/server/db/queries/price-alerts");
let run: typeof import("@/server/markets/price-alerts-run");

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-price-alert-"));
  getDb = (await import("@/server/db")).getDb;
  alerts = await import("@/server/db/queries/price-alerts");
  run = await import("@/server/markets/price-alerts-run");
});

beforeEach(() => {
  getDb().prepare("DELETE FROM price_alerts").run();
  quotePrice.value = 90;
  sendResult.value = true;
});

describe("scheduled price alerts", () => {
  it("does not need a screen request to fire, and records delivery", async () => {
    const ws = (getDb().prepare("SELECT id FROM workspaces LIMIT 1").get() as { id: number }).id;
    const alert = alerts.createPriceAlert(ws, "AAPL", "above", 100);
    expect(alert).not.toBeNull();

    const quiet = await run.evaluateWorkspacePriceAlerts(ws);
    expect(quiet).toMatchObject({ evaluated: 1, triggered: 0, delivered: false });

    quotePrice.value = 110;
    const fired = await run.evaluateWorkspacePriceAlerts(ws);
    expect(fired).toMatchObject({ evaluated: 1, triggered: 1, delivered: true });

    const stored = alerts.listPriceAlerts(ws).find((row) => row.id === alert!.id)!;
    expect(stored.active).toBe(false);
    expect(stored.triggeredAt).not.toBeNull();
    expect(stored.deliveredAt).not.toBeNull();

    const again = await run.evaluateWorkspacePriceAlerts(ws);
    expect(again).toMatchObject({ evaluated: 0, triggered: 0, delivered: false });
  });

  it("keeps the alert triggered and undelivered when Telegram cannot send", async () => {
    sendResult.value = false;
    const ws = (getDb().prepare("SELECT id FROM workspaces LIMIT 1").get() as { id: number }).id;
    alerts.createPriceAlert(ws, "MSFT", "above", 100);
    quotePrice.value = 120;

    const result = await run.evaluateWorkspacePriceAlerts(ws);
    expect(result).toMatchObject({ triggered: 1, delivered: false });
    const stored = alerts.listPriceAlerts(ws).find((row) => row.symbol === "MSFT");
    expect(stored).toMatchObject({
      active: false,
      triggeredAt: expect.any(String),
      deliveredAt: null,
    });
  });
});
