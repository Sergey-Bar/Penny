import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

vi.mock("@/server/insights/suggestion-feed", () => ({
  buildSuggestionFeed: vi.fn(async () => ({
    suggestions: [],
    insights: [
      {
        id: "insight:1",
        dedupeKey: "insight:1",
        title: "Move cash",
        why: "It sits idle",
        impactIls: 120,
        confidence: 0.8,
        evidence: [{ label: "Checking" }],
        action: { kind: "navigate", label: "Open", href: "/accounts" },
      },
    ],
    coverage: { score: 80, complete: false, domains: [], missing: ["pension"] },
    dismissed: [],
    stageHints: [],
    donations: [],
  })),
}));

let coach: typeof import("@/server/coach/digest");
let reminders: typeof import("@/server/calendar/reminders");
let testDb: TestDatabase;

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-coach-feed-"));
  testDb = await createTestDatabase("penny_coach_insights");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await testDb.owner.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
  const db = await import("@/server/db");
  const { runMigrations } = await import("@/server/db/migrate");
  runMigrations(db.getDb());
  coach = await import("@/server/coach/digest");
  reminders = await import("@/server/calendar/reminders");
  await reminders.addReminder(1, { title: "Overdue", date: "2026-11-20" });
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await testDb?.close();
  await stopSharedPostgres();
});

describe("coach digest with an insight", () => {
  it("exposes the next action and overdue events", async () => {
    const payload = await coach.buildCoachDigest(1, "2026-11-30");
    expect(payload.nextAction).toMatchObject({ key: "insight:1", title: "Move cash" });
    expect(payload.overdue.some((event) => event.title === "Overdue")).toBe(true);
  });
});
