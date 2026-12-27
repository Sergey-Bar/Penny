import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type Database from "better-sqlite3";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-v3-preferences-"));

import {
  createPgClient,
  getPreference,
  preferenceProfile,
  PreferenceError,
  runPostgresMigrations,
  setPreference,
  type SqlClient,
} from "../../packages/db/src";
import { etlAll } from "../../tools/legacy-sqlite-import/etl";
import { createDatabase, dropDatabase, startTestPostgres, type TestPostgres } from "./pg-container";

let postgres: TestPostgres;
let dbName = "";
let client: SqlClient;
let sqlite: Database.Database;
let ws = 0;
let legacyGet: typeof import("@/app/api/preferences/route").GET;
let legacyPut: typeof import("@/app/api/preferences/route").PUT;

const request = (url: string, init?: RequestInit) =>
  new Request(`http://localhost${url}`, {
    headers: { host: "localhost", "x-workspace-id": String(ws) },
    ...init,
  });

async function seed(): Promise<void> {
  const { createWorkspace } = await import("@/server/db/queries/workspaces");
  ws = createWorkspace("Preferences v3").id;
  sqlite
    .prepare(
      "INSERT INTO synced_preferences (workspace_id, profile, key, value, revision) VALUES (?, 'local', 'studio', ?, 3)",
    )
    .run(ws, JSON.stringify({ theme: "dark" }));
}

describe("v3 preferences parity and writes", () => {
  beforeAll(async () => {
    postgres = await startTestPostgres();
    dbName = `penny_v3_preferences_${Date.now()}`;
    const url = await createDatabase(postgres.adminUrl, dbName);
    process.env.PENNY_DATABASE_URL = url;
    delete process.env.PENNY_DATABASE_APP_URL;
    client = createPgClient({ connectionString: url, max: 4 });
    await runPostgresMigrations(client);
    sqlite = (await import("@/server/db")).getDb();
    await seed();
    await etlAll(client, sqlite, { source: "sqlite:preferences-fixture" });
    legacyGet = (await import("@/app/api/preferences/route")).GET;
    legacyPut = (await import("@/app/api/preferences/route")).PUT;
  });

  afterAll(async () => {
    const { closeV3Databases } = await import("@/server/v3/db");
    await closeV3Databases();
    delete process.env.PENNY_DATABASE_URL;
    await client?.close();
    if (postgres && dbName) await dropDatabase(postgres.adminUrl, dbName);
    await postgres?.stop();
    sqlite?.close();
  });

  it("reads the same value and revision as v2.2", async () => {
    const legacy = await (await legacyGet(request("/api/preferences?key=studio"))).json();
    expect(legacy).toEqual({ value: { theme: "dark" }, revision: 3 });
    expect(await getPreference(client, String(ws), "local", "studio")).toEqual(legacy);
    expect(await getPreference(client, String(ws), "local", "a11y")).toEqual({
      value: null,
      revision: 0,
    });
  });

  it("increments revisions, rejects stale writes and audits", async () => {
    const legacyResponse = await legacyPut(
      request("/api/preferences", {
        method: "PUT",
        headers: { "content-type": "application/json", host: "localhost" },
        body: JSON.stringify({ key: "a11y", revision: 0, value: { layout: "compact" } }),
      }),
    );
    expect(legacyResponse.status).toBe(200);
    const legacyBody = await legacyResponse.json();
    expect(legacyBody).toEqual({ revision: 1 });
    expect(await setPreference(client, String(ws), "local", "a11y", 0, { layout: "compact" })).toBe(
      1,
    );
    expect(await getPreference(client, String(ws), "local", "a11y")).toEqual({
      value: { layout: "compact" },
      revision: 1,
    });
    await expect(
      setPreference(client, String(ws), "local", "a11y", 0, { layout: "wide" }),
    ).rejects.toMatchObject({ code: "conflict" });
    const legacyConflict = await legacyPut(
      request("/api/preferences", {
        method: "PUT",
        headers: { "content-type": "application/json", host: "localhost" },
        body: JSON.stringify({ key: "a11y", revision: 0, value: { layout: "wide" } }),
      }),
    );
    expect(legacyConflict.status).toBe(409);

    const audit = await client.get<{ action: string }>(
      "SELECT action FROM audit_log WHERE workspace_id = $1 AND action = 'preference.set' ORDER BY id DESC LIMIT 1",
      [String(ws)],
    );
    expect(audit?.action).toBe("preference.set");
  });

  it("resolves the household key and rejects oversized values", async () => {
    expect(await preferenceProfile(client, String(ws), "activation", 1)).toBe("household");
    expect(await preferenceProfile(client, String(ws), "studio", null)).toBe("local");
    await expect(
      setPreference(client, String(ws), "local", "studio", 3, { blob: "x".repeat(64001) }),
    ).rejects.toBeInstanceOf(PreferenceError);
    expect(await getPreference(client, "999999", "local", "studio")).toEqual({
      value: null,
      revision: 0,
    });
  });
});
