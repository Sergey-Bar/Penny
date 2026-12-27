import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type Database from "better-sqlite3";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-v3-widgets-"));

import { israelToday } from "@penny/core/dates";
import { closeV3Databases } from "@/server/v3/db";
import {
  createPgClient,
  getTrackerSpend,
  getWellbeingHistory,
  recordWellbeing,
  runPostgresMigrations,
  type SqlClient,
} from "../../packages/db/src";
import { etlAll } from "../../tools/legacy-sqlite-import/etl";
import { createDatabase, dropDatabase, startTestPostgres, type TestPostgres } from "./pg-container";

let postgres: TestPostgres;
let dbName = "";
let client: SqlClient;
let sqlite: Database.Database;
let legacyTracker: typeof import("@/server/db/queries/tracker-spend");
let ws = 0;

const request = (url: string, init?: RequestInit) =>
  new Request(`http://localhost${url}`, {
    headers: { host: "localhost", "x-workspace-id": String(ws) },
    ...init,
  });

function addTxn(runId: number, date: string, amount: number, payeeId: number | null, hash: string) {
  return Number(
    sqlite
      .prepare(
        `INSERT INTO transactions
           (workspace_id, account_number, date, processed_date, original_amount, original_currency,
            charged_amount, charged_currency, description, type, status, provider, sync_run_id,
            dedup_hash, kind, payee_id)
         VALUES (?, '1001', ?, ?, ?, 'ILS', ?, 'ILS', 'Widget', 'normal', 'completed', 'leumi',
                 ?, ?, 'expense', ?)`,
      )
      .run(ws, date, date, amount, amount, runId, hash, payeeId).lastInsertRowid,
  );
}

async function seed(): Promise<void> {
  const { createWorkspace } = await import("@/server/db/queries/workspaces");
  ws = createWorkspace("Widgets v3").id;
  const payeeId = Number(
    sqlite.prepare("INSERT INTO payees (workspace_id, name) VALUES (?, 'Wolt')").run(ws)
      .lastInsertRowid,
  );
  const runId = Number(
    sqlite
      .prepare(
        `INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date)
         VALUES (?, 'leumi', '2026-01-01', 'completed', '2026-01-01')`,
      )
      .run(ws).lastInsertRowid,
  );
  const first = addTxn(runId, "2026-02-10", -100, payeeId, "widget-1");
  addTxn(runId, "2026-02-11", -40, null, "widget-2");
  sqlite
    .prepare(
      "INSERT INTO transaction_tags (workspace_id, transaction_id, tag) VALUES (?, ?, 'trip')",
    )
    .run(ws, first);
  sqlite
    .prepare(
      "INSERT INTO workspace_settings (workspace_id, key, value) VALUES (?, 'wellbeing_history', ?)",
    )
    .run(ws, JSON.stringify([{ date: "2026-01-01", score: 50 }]));
}

describe("v3 summary widgets parity", () => {
  beforeAll(async () => {
    postgres = await startTestPostgres();
    dbName = `penny_v3_widgets_${Date.now()}`;
    const url = await createDatabase(postgres.adminUrl, dbName);
    client = createPgClient({ connectionString: url, max: 4 });
    await runPostgresMigrations(client);
    process.env.PENNY_DATABASE_URL = url;
    delete process.env.PENNY_DATABASE_APP_URL;
    sqlite = (await import("@/server/db")).getDb();
    legacyTracker = await import("@/server/db/queries/tracker-spend");
    await seed();
    await etlAll(client, sqlite, { source: "sqlite:widgets-fixture" });
  });

  afterAll(async () => {
    await closeV3Databases();
    delete process.env.PENNY_DATABASE_URL;
    delete process.env.PENNY_DATABASE_APP_URL;
    await client?.close();
    if (postgres && dbName) await dropDatabase(postgres.adminUrl, dbName);
    await postgres?.stop();
    sqlite?.close();
  });

  it("matches the legacy tracker spend per dimension", async () => {
    for (const [dimension, target] of [
      ["tag", "trip"],
      ["account", "1001"],
      ["payee", "wolt"],
      ["category", "anything"],
      ["tag", ""],
    ] as const) {
      expect(
        await getTrackerSpend(client, String(ws), "2026-02-01", "2026-02-28", dimension, target),
      ).toBe(await legacyTracker.trackerSpend(ws, "2026-02-01", "2026-02-28", dimension, target));
    }
    expect(
      await getTrackerSpend(client, String(ws), "2026-02-01", "2026-02-28", "tag", "trip"),
    ).toBe(100);
    expect(
      await getTrackerSpend(client, String(ws), "2026-02-01", "2026-02-28", "account", "1001"),
    ).toBe(140);
    expect(
      await getTrackerSpend(client, String(ws), "2026-02-01", "2026-02-28", "payee", "WOLT"),
    ).toBe(100);
  });

  it("reads and records wellbeing like v2.2", async () => {
    const route = await import("@/app/api/wellbeing/route");
    const legacyGet = await (await route.GET(request("/api/wellbeing"))).json();
    expect(await getWellbeingHistory(client, String(ws))).toEqual(legacyGet);

    const answers = [0, 1, 2, 3, 4];
    const legacyPost = await (
      await route.POST(
        request("/api/wellbeing", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            host: "localhost",
            "x-workspace-id": String(ws),
          },
          body: JSON.stringify({ answers }),
        }),
      )
    ).json();
    const actual = await recordWellbeing(client, String(ws), answers, israelToday());
    expect(actual).toEqual(legacyPost);
    expect(actual!.at(-1)).toEqual({
      date: israelToday(),
      score: 40,
    });
    expect(await recordWellbeing(client, String(ws), [9], israelToday())).toBeNull();
    const audit = await client.get<{ action: string }>(
      "SELECT action FROM audit_log WHERE workspace_id = $1 AND action = 'wellbeing.update' LIMIT 1",
      [String(ws)],
    );
    expect(audit?.action).toBe("wellbeing.update");
  });

  it("stays empty for another workspace", async () => {
    expect(await getTrackerSpend(client, "999999", "2026-02-01", "2026-02-28", "tag", "trip")).toBe(
      0,
    );
    expect(await getWellbeingHistory(client, "999999")).toEqual([]);
  });
});
