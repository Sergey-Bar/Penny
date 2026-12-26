import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type Database from "better-sqlite3";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-v3-settings-"));

import {
  createPgClient,
  getAppSettings,
  runPostgresMigrations,
  SettingsError,
  updateAppSettings,
  type SqlClient,
} from "../../packages/db/src";
import { etlAll } from "../../tools/legacy-sqlite-import/etl";
import { createDatabase, dropDatabase, startTestPostgres, type TestPostgres } from "./pg-container";

let postgres: TestPostgres;
let dbName = "";
let client: SqlClient;
let sqlite: Database.Database;
let legacyRoute: typeof import("@/app/api/settings/route");
let ws = 0;

const request = (url: string, init?: RequestInit) =>
  new Request(`http://localhost${url}`, {
    headers: { host: "localhost", "x-workspace-id": String(ws) },
    ...init,
  });

async function seed(): Promise<void> {
  const { createWorkspace } = await import("@/server/db/queries/workspaces");
  ws = createWorkspace("Settings v3").id;
}

const PATCH = {
  monthsToSync: 6,
  baseCurrency: "EUR",
  aiProvider: "none",
  showBrowser: true,
  billReminderDays: 5,
  notifyQuietEnabled: true,
  notifyQuietStart: "21:30",
  notifyQuietEnd: "06:30",
  notifyTelegram: false,
  notifyDigest: false,
  notifyDesktop: true,
  benefitPersonalization: false,
  categorizationMode: "review",
  paydayDay: 15,
  monthlyTarget: 1234,
  autoSyncTime2: "",
  language: "he",
  displayName: "Home",
  mcpWrite: true,
  recommendedSetupVersion: 2,
} as const;

describe("v3 settings parity and writes", () => {
  beforeAll(async () => {
    postgres = await startTestPostgres();
    dbName = `penny_v3_settings_${Date.now()}`;
    const url = await createDatabase(postgres.adminUrl, dbName);
    client = createPgClient({ connectionString: url, max: 4 });
    await runPostgresMigrations(client);
    sqlite = (await import("@/server/db")).getDb();
    legacyRoute = await import("@/app/api/settings/route");
    await seed();
    await etlAll(client, sqlite, { source: "sqlite:settings-fixture" });
  });

  afterAll(async () => {
    await client?.close();
    if (postgres && dbName) await dropDatabase(postgres.adminUrl, dbName);
    await postgres?.stop();
    sqlite?.close();
  });

  it("reads the same defaults as v2.2", async () => {
    const legacy = await (await legacyRoute.GET(request("/api/settings"))).json();
    const actual = await getAppSettings(client, String(ws));
    expect(actual).toEqual(legacy);
  });

  it("applies the same patch and returns the same settings", async () => {
    const response = await legacyRoute.PUT(
      request("/api/settings", {
        method: "PUT",
        headers: {
          "content-type": "application/json",
          host: "localhost",
          "x-workspace-id": String(ws),
        },
        body: JSON.stringify(PATCH),
      }),
    );
    expect(response.status).toBe(200);
    const legacy = await response.json();
    const actual = await updateAppSettings(client, String(ws), { ...PATCH });
    expect(actual).toEqual(legacy);
    expect(actual).toMatchObject({
      monthsToSync: 6,
      baseCurrency: "EUR",
      showBrowser: true,
      billReminderDays: 5,
      paydayDay: 15,
      monthlyTarget: 1234,
      categorizationMode: "review",
      language: "he",
      displayName: "Home",
      mcpWrite: true,
      recommendedSetupVersion: 2,
    });
    const audit = await client.get<{ action: string }>(
      "SELECT action FROM audit_log WHERE workspace_id = $1 AND action = 'settings.update' ORDER BY id DESC LIMIT 1",
      [String(ws)],
    );
    expect(audit?.action).toBe("settings.update");
  });

  it("rejects an impossible patch and an unreachable Ollama URL", async () => {
    await expect(
      updateAppSettings(client, String(ws), { monthsToSync: 99 }),
    ).rejects.toBeInstanceOf(SettingsError);
    await expect(
      updateAppSettings(client, String(ws), { ollamaUrl: "http://192.0.2.10:11434" }),
    ).rejects.toBeInstanceOf(SettingsError);
    const legacy = await legacyRoute.PUT(
      request("/api/settings", {
        method: "PUT",
        headers: {
          "content-type": "application/json",
          host: "localhost",
          "x-workspace-id": String(ws),
        },
        body: JSON.stringify({ monthsToSync: 99 }),
      }),
    );
    expect(legacy.status).toBe(400);
    expect(await getAppSettings(client, "999999")).toMatchObject({ monthsToSync: 3 });
  });
});
