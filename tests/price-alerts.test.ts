import { NextRequest } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

import {
  createPriceAlert,
  deletePriceAlert,
  evaluatePriceAlerts,
  listPriceAlerts,
} from "@/server/db/queries/price-alerts";

let db: TestDatabase;
const ws = 1;

beforeAll(async () => {
  db = await createTestDatabase("penny_price_alerts");
  process.env.PENNY_DATABASE_URL = db.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await db.owner.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await db?.close();
  await stopSharedPostgres();
});

beforeEach(async () => {
  await db.owner.query("DELETE FROM price_alerts");
});

describe("price alerts", () => {
  it("creates, lists and deletes one alert", async () => {
    const alert = await createPriceAlert(ws, "aapl", "above", 200);
    expect(alert).toMatchObject({ symbol: "AAPL", direction: "above", price: 200, active: true });
    expect(await listPriceAlerts(ws)).toHaveLength(1);
    expect(await deletePriceAlert(ws, alert!.id)).toBe(true);
    expect(await listPriceAlerts(ws)).toEqual([]);
  });

  it("triggers above and below thresholds once", async () => {
    const above = (await createPriceAlert(ws, "AAPL", "above", 200))!;
    const below = (await createPriceAlert(ws, "AAPL", "below", 100))!;
    const quotes = new Map([["AAPL", { price: 210 }]]);
    expect((await evaluatePriceAlerts(ws, quotes)).map((a) => a.id)).toEqual([above.id]);
    expect((await listPriceAlerts(ws)).find((a) => a.id === above.id)?.active).toBe(false);
    expect((await listPriceAlerts(ws)).find((a) => a.id === below.id)?.active).toBe(true);
    expect(await evaluatePriceAlerts(ws, quotes)).toEqual([]);
  });

  it("requires an Origin on the GET route that evaluates alerts", async () => {
    const { proxy } = await import("@/proxy");
    const response = await proxy(
      new NextRequest("http://127.0.0.1:3000/api/markets", {
        headers: { host: "127.0.0.1:3000" },
      }),
    );
    expect(response.status).toBe(403);
  });

  it("re-arms a duplicate alert and rejects invalid input", async () => {
    await createPriceAlert(ws, "AAPL", "above", 200);
    const a = (await createPriceAlert(ws, "AAPL", "above", 200))!;
    await evaluatePriceAlerts(ws, new Map([["AAPL", { price: 250 }]]));
    expect((await listPriceAlerts(ws))[0].active).toBe(false);
    const rearmed = (await createPriceAlert(ws, "AAPL", "above", 200))!;
    expect(rearmed.id).toBe(a.id);
    expect(rearmed.active).toBe(true);
    expect(await createPriceAlert(ws, "BAD SYMBOL", "above", 10)).toBeNull();
    expect(await createPriceAlert(ws, "AAPL", "above", 0)).toBeNull();
  });
});
