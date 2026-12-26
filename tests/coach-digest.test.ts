import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

let coach: typeof import("@/server/coach/digest");
let decisions: typeof import("@/server/coach/decisions");
let digest: typeof import("@/server/bot/digest");
let testDb: TestDatabase;

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-coach-"));
  testDb = await createTestDatabase("penny_coach_digest");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await testDb.owner.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
  const dbModule = await import("@/server/db");
  const { runMigrations } = await import("@/server/db/migrate");
  runMigrations(dbModule.getDb());
  coach = await import("@/server/coach/digest");
  decisions = await import("@/server/coach/decisions");
  digest = await import("@/server/bot/digest");
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await testDb?.close();
  await stopSharedPostgres();
});

describe("coach digest", () => {
  it("builds the Today payload from an empty workspace", async () => {
    const payload = await coach.buildCoachDigest(1, "2026-11-30", 30);
    expect(payload.today).toBe("2026-11-30");
    expect(payload.inboxCount).toBe(0);
    expect(payload.coverage?.score).toBeGreaterThanOrEqual(0);
    expect(Array.isArray(payload.agenda)).toBe(true);
    expect(Array.isArray(payload.businessTasks)).toBe(true);
  });

  it("records a decision with its review date", async () => {
    await decisions.recordDecision(1, {
      insightKey: "insight:1",
      action: "done",
      expectedImpact: 100,
    });
    const row = await testDb.owner.get<Record<string, unknown>>(
      `SELECT insight_key, action, expected_impact::text AS expected_impact, review_at::text AS review_at
         FROM decision_log WHERE workspace_id = $1`,
      [1],
    );
    expect(row).toMatchObject({ insight_key: "insight:1", action: "done" });
    expect(Number(row?.expected_impact)).toBe(100);
    expect(row?.review_at).toBeTruthy();
  });

  it("stores digest settings", () => {
    const saved = digest.setDigestSettings(1, {
      daily: { enabled: false, time: "08:30" },
      weekly: { enabled: true, weekday: 3, time: "19:00" },
    });
    expect(saved.daily).toEqual({ enabled: false, time: "08:30" });
    expect(digest.getDigestSettings(1)).toEqual(saved);
  });
});
