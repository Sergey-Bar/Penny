import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type Database from "better-sqlite3";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-v3-currencies-"));

import {
  createPgClient,
  getBaseCurrency,
  getCurrencyUsage,
  runPostgresMigrations,
  type SqlClient,
} from "../../packages/db/src";
import { etlAll } from "../../tools/legacy-sqlite-import/etl";
import { createDatabase, dropDatabase, startTestPostgres, type TestPostgres } from "./pg-container";

let postgres: TestPostgres;
let dbName = "";
let client: SqlClient;
let sqlite: Database.Database;
let legacy: typeof import("@/server/db/queries/transactions");
let legacySettings: typeof import("@/server/db/queries/settings");
let ws = 0;

function addTxn(runId: number, currency: string, hash: string): void {
  sqlite
    .prepare(
      `INSERT INTO transactions
         (workspace_id, account_number, date, processed_date, original_amount, original_currency,
          charged_amount, charged_currency, description, type, status, provider, sync_run_id,
          dedup_hash, kind)
       VALUES (?, '1001', '2026-02-10', '2026-02-10', -10, ?, -37, 'ILS', 'Currency', 'normal',
               'completed', 'leumi', ?, ?, 'expense')`,
    )
    .run(ws, currency, runId, hash);
}

async function seed(): Promise<void> {
  const { createWorkspace } = await import("@/server/db/queries/workspaces");
  ws = createWorkspace("Currencies v3").id;
  sqlite.prepare("INSERT INTO settings (key, value) VALUES ('base_currency', 'USD')").run();
  const runId = Number(
    sqlite
      .prepare(
        `INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date)
         VALUES (?, 'leumi', '2026-01-01', 'completed', '2026-01-01')`,
      )
      .run(ws).lastInsertRowid,
  );
  addTxn(runId, "USD", "currency-usd-1");
  addTxn(runId, "USD", "currency-usd-2");
  addTxn(runId, "EUR", "currency-eur-1");
  addTxn(runId, "ILS", "currency-ils-1");
}

describe("v3 currencies parity", () => {
  beforeAll(async () => {
    postgres = await startTestPostgres();
    dbName = `penny_v3_currencies_${Date.now()}`;
    const url = await createDatabase(postgres.adminUrl, dbName);
    client = createPgClient({ connectionString: url, max: 4 });
    await runPostgresMigrations(client);
    sqlite = (await import("@/server/db")).getDb();
    legacy = await import("@/server/db/queries/transactions");
    legacySettings = await import("@/server/db/queries/settings");
    await seed();
    await etlAll(client, sqlite, { source: "sqlite:currencies-fixture" });
  });

  afterAll(async () => {
    await client?.close();
    if (postgres && dbName) await dropDatabase(postgres.adminUrl, dbName);
    await postgres?.stop();
    sqlite?.close();
  });

  it("matches the legacy currency usage and base", async () => {
    const byCurrency = (rows: { currency: string }[]) =>
      [...rows].sort((a, b) => a.currency.localeCompare(b.currency));
    expect(byCurrency(await getCurrencyUsage(client, String(ws)))).toEqual(
      byCurrency(legacy.getCurrencyUsage(ws)),
    );
    expect(await getBaseCurrency(client)).toBe(legacySettings.getGlobalSetting("base_currency"));
    expect(await getCurrencyUsage(client, "999999")).toEqual([]);
  });
});
