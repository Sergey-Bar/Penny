import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { goalReachMonth } from "@/lib/plan";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

let plan: typeof import("@/app/api/plan/route");
let db: TestDatabase;

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-goals-"));
  db = await createTestDatabase("penny_custom_goals");
  process.env.PENNY_DATABASE_URL = db.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await db.owner.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
  plan = await import("@/app/api/plan/route");
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await db?.close();
  await stopSharedPostgres();
});

const post = (item: Record<string, unknown>) =>
  plan.POST(
    new Request("http://x/api/plan", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ kind: "goal", item }),
    }),
  );

describe("goalReachMonth", () => {
  it("counts whole months of saving from now", () => {
    expect(goalReachMonth(10_000, 1_000, 1_000, new Date(2026, 10, 14))).toBe("2027-08");
    expect(goalReachMonth(10_000, 0, 0, new Date(2026, 10, 14))).toBeNull();
  });
});

describe("custom goals API", () => {
  it("saves icon, color and monthly; derives the month when there is no date", async () => {
    expect(
      (
        await post({
          name: "Car",
          targetAmount: 12_000,
          savedAmount: 0,
          monthly: 1_000,
          icon: "🚗",
          color: "green",
          dated: false,
        })
      ).status,
    ).toBe(200);
    const goal = (await (await plan.GET(new Request("http://x/api/plan"))).json()).goals.find(
      (g: { name: string }) => g.name === "Car",
    );
    expect(goal).toMatchObject({ icon: "🚗", color: "green", monthly: 1_000, dated: false });
    expect(goal.targetDate).toMatch(/^\d{4}-\d{2}$/);
  });
  it("rejects a goal with neither a date nor a monthly amount, a bad color or a negative monthly", async () => {
    expect((await post({ name: "X", targetAmount: 100 })).status).toBe(400);
    expect(
      (await post({ name: "X", targetAmount: 100, targetDate: "2030-01", color: "neon" })).status,
    ).toBe(400);
    expect(
      (await post({ name: "X", targetAmount: 100, targetDate: "2030-01", monthly: -5 })).status,
    ).toBe(400);
  });
});
