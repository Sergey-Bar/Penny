import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import Database from "better-sqlite3";

const holder = vi.hoisted(() => ({ db: null as unknown as Database.Database }));
vi.mock("@/server/db", () => ({ getDb: () => holder.db }));

import { runMigrations } from "@/server/db/migrate";
import { createWorkspace, getWorkspace } from "@/server/db/queries/workspaces";
import { getAppSettings, updateAppSettings } from "@/server/db/queries/settings";
import { getPlan, savePlan } from "@/server/db/queries/plan";
import { RECOMMENDED_VERSION } from "@/lib/recommended-setup";

let route: typeof import("@/app/api/setup/recommended/route");
let ws: number;

beforeEach(async () => {
  holder.db = new Database(":memory:");
  runMigrations(holder.db);
  holder.db.pragma("foreign_keys=ON");
  ws = createWorkspace("Recommended").id;
  route = await import("@/app/api/setup/recommended/route");
});
afterEach(() => holder.db.close());

const post = (body: unknown, workspaceId = ws) =>
  route.POST(
    new Request("http://localhost/api/setup/recommended", {
      method: "POST",
      headers: { "content-type": "application/json", "x-workspace-id": String(workspaceId) },
      body: JSON.stringify(body),
    }),
  );

describe("POST /api/setup/recommended", () => {
  it("applies the balanced preset from one source of truth", async () => {
    const response = await post({ riskProfile: "balanced", paydayDay: 10, monthlyTarget: 12000 });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ success: true, version: RECOMMENDED_VERSION });

    const plan = getPlan(ws);
    expect(plan.allocation).toEqual({ equity: 70, bonds: 20, cash: 10 });
    expect(plan.emergencyMonths).toBe(6);
    expect(plan.retirementAge).toBe(67);
    expect(plan.monthStartDay).toBe(10);

    const settings = getAppSettings(ws);
    expect(settings).toMatchObject({
      paydayDay: 10,
      monthlyTarget: 12000,
      monthsToSync: 6,
      autoSyncEnabled: true,
      autoSyncTime: "06:00",
      billReminderDays: 3,
      notifyQuietEnabled: true,
      notifyQuietStart: "22:00",
      notifyQuietEnd: "07:00",
      notifyDigest: true,
      notifyDesktop: true,
      recommendedSetupVersion: RECOMMENDED_VERSION,
    });
  });

  it("maps the chosen risk profile instead of hardcoding balanced", async () => {
    const response = await post({ riskProfile: "growth" });
    expect(response.status).toBe(200);
    const plan = getPlan(ws);
    expect(plan.allocation).toEqual({ equity: 85, bonds: 10, cash: 5 });
    expect(plan.emergencyMonths).toBe(6);

    await post({ riskProfile: "conservative" });
    expect(getPlan(ws).allocation).toEqual({ equity: 50, bonds: 35, cash: 15 });
    expect(getPlan(ws).emergencyMonths).toBe(9);
  });

  it("leaves unchecked groups alone", async () => {
    const beforePlan = getPlan(ws);
    beforePlan.monthStartDay = 15;
    savePlan(ws, beforePlan);
    updateAppSettings(ws, {
      monthsToSync: 24,
      autoSyncTime: "23:00",
      billReminderDays: 9,
      paydayDay: 10,
    });
    const before = getPlan(ws);
    const response = await post({
      riskProfile: "balanced",
      options: {
        allocation: false,
        emergencyFund: false,
        retirement: false,
        moneyMonth: false,
        sync: false,
        reminders: false,
      },
    });
    expect(response.status).toBe(200);
    expect(getPlan(ws).allocation).toEqual(before.allocation);
    expect(getPlan(ws).emergencyMonths).toBe(before.emergencyMonths);
    expect(getPlan(ws).monthStartDay).toBe(15);
    expect(getAppSettings(ws)).toMatchObject({
      monthsToSync: 24,
      autoSyncTime: "23:00",
      billReminderDays: 9,
      recommendedSetupVersion: RECOMMENDED_VERSION,
    });
  });

  it("refuses a demo workspace", async () => {
    holder.db.prepare("UPDATE workspaces SET is_demo = 1 WHERE id = ?").run(ws);
    expect((await post({ riskProfile: "balanced" })).status).toBe(403);
    expect(getAppSettings(ws).recommendedSetupVersion).toBe(0);
  });

  it("rejects an invalid monthly target without applying anything", async () => {
    const before = getAppSettings(ws).monthlyTarget;
    expect((await post({ riskProfile: "balanced", monthlyTarget: -5 })).status).toBe(400);
    for (const monthlyTarget of ["0x10", "1e2", " "])
      expect(
        (await post({ riskProfile: "balanced", monthlyTarget })).status,
        String(monthlyTarget),
      ).toBe(400);
    expect(getAppSettings(ws).monthlyTarget).toBe(before);
    expect(getAppSettings(ws).recommendedSetupVersion).toBe(0);
  });

  it("rejects an invalid stored recommended version", () => {
    expect(() => updateAppSettings(ws, { recommendedSetupVersion: -1 })).toThrow(
      /non-negative integer/,
    );
  });

  it("does not use the createWorkspace helper as a hidden side effect", () => {
    expect(getWorkspace(ws)?.isDemo).toBe(false);
  });
});
