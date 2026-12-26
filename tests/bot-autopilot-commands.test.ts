import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

let commands: typeof import("@/server/bot/commands");
let testDb: TestDatabase;

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-bot-cmd-"));
  testDb = await createTestDatabase("penny_bot_commands");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await testDb.owner.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
  const db = await import("@/server/db");
  const { runMigrations } = await import("@/server/db/migrate");
  runMigrations(db.getDb());
  commands = await import("@/server/bot/commands");
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await testDb?.close();
  await stopSharedPostgres();
});

const cfg = { chatId: 1, billingDay: 15, hideAmounts: true };
const deps = {
  workspaceId: 1,
  today: "2026-11-30",
  runSync: async () => "ok",
};

describe("autopilot bot commands", () => {
  it("answers the new tabs and business commands", async () => {
    for (const command of [
      "/today",
      "/agenda",
      "/coverage",
      "/inbox",
      "/more",
      "/vat",
      "/deadlines",
      "/business",
      "/accountant",
    ]) {
      const out = await commands.handleCommand(command, 1, cfg, deps);
      expect(typeof out).toBe("string");
      expect(out).toBeTruthy();
    }
  });

  it("answers ask and find with a useful fallback", async () => {
    expect(await commands.handleCommand("/ask", 1, cfg, deps)).toContain("/ask");
    expect(await commands.handleCommand("/ask how much did I spend", 1, cfg, deps)).toBeTruthy();
    expect(await commands.handleCommand("/find", 1, cfg, deps)).toContain("/find");
    expect(await commands.handleCommand("/find nothing", 1, cfg, deps)).toContain("לא נמצאו");
  });

  it("keeps the old commands reachable from More", async () => {
    expect(await commands.handleCommand("/month", 1, cfg, deps)).toBeTruthy();
    expect(await commands.handleCommand("/short", 1, cfg, deps)).toBeTruthy();
  });
});
