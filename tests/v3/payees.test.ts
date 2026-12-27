import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type Database from "better-sqlite3";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-v3-payees-"));

import {
  addPayeeAlias,
  assignPayee,
  backfillPayees,
  createPayee,
  createPgClient,
  listPayees,
  mergePayees,
  payeeReport,
  previewPayeeMerge,
  runPostgresMigrations,
  type SqlClient,
} from "../../packages/db/src";
import { etlAll } from "../../tools/legacy-sqlite-import/etl";
import { closeV3Databases } from "@/server/v3/db";
import { createDatabase, dropDatabase, startTestPostgres, type TestPostgres } from "./pg-container";

let postgres: TestPostgres;
let dbName = "";
let client: SqlClient;
let sqlite: Database.Database;
let legacy: typeof import("@/server/db/queries/payees");
let ws = 0;

function addTxn(
  runId: number,
  description: string,
  merchantKey: string,
  payeeId: number | null,
): number {
  return Number(
    sqlite
      .prepare(
        `INSERT INTO transactions
           (workspace_id, account_number, date, processed_date, original_amount, original_currency,
            charged_amount, charged_currency, description, type, status, provider, sync_run_id,
            dedup_hash, kind, merchant_key, payee_id)
         VALUES (?, '1001', '2026-02-10', '2026-02-10', -100, 'ILS', -100, 'ILS', ?, 'normal',
                 'completed', 'leumi', ?, ?, 'expense', ?, ?)`,
      )
      .run(ws, description, runId, `payee-${description}`, merchantKey, payeeId).lastInsertRowid,
  );
}

async function seed(): Promise<void> {
  const { createWorkspace } = await import("@/server/db/queries/workspaces");
  ws = createWorkspace("Payees v3").id;
  await client.query(
    "INSERT INTO workspaces (id, name, slug) VALUES ($1, 'Payees v3', 'payees-v3') ON CONFLICT DO NOTHING",
    [ws],
  );
  const wolt = await legacy.createPayee(ws, "Wolt");
  const superPayee = await legacy.createPayee(ws, "Super");
  await legacy.addPayeeAlias(ws, wolt.id, "wolt il", "wolt");
  const insertMirrorPayee = sqlite.prepare(
    "INSERT INTO payees (id, workspace_id, name) VALUES (?, ?, ?)",
  );
  insertMirrorPayee.run(wolt.id, ws, "Wolt");
  insertMirrorPayee.run(superPayee.id, ws, "Super");
  const runId = Number(
    sqlite
      .prepare(
        `INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date)
         VALUES (?, 'leumi', '2026-01-01', 'completed', '2026-01-01')`,
      )
      .run(ws).lastInsertRowid,
  );
  addTxn(runId, "Wolt IL", "wolt", wolt.id);
  addTxn(runId, "Super", "super", superPayee.id);
  addTxn(runId, "Bakery", "bakery", null);
}

describe("v3 payees parity and writes", () => {
  beforeAll(async () => {
    postgres = await startTestPostgres();
    dbName = `penny_v3_payees_${Date.now()}`;
    const url = await createDatabase(postgres.adminUrl, dbName);
    process.env.PENNY_DATABASE_URL = url;
    delete process.env.PENNY_DATABASE_APP_URL;
    client = createPgClient({ connectionString: url, max: 4 });
    await runPostgresMigrations(client);
    sqlite = (await import("@/server/db")).getDb();
    legacy = await import("@/server/db/queries/payees");
    await seed();
    await etlAll(client, sqlite, { source: "sqlite:payees-fixture" });
  });

  afterAll(async () => {
    await closeV3Databases();
    delete process.env.PENNY_DATABASE_URL;
    await client?.close();
    if (postgres && dbName) await dropDatabase(postgres.adminUrl, dbName);
    await postgres?.stop();
    sqlite?.close();
  });

  it("matches the legacy list, report and merge preview", async () => {
    const actual = await listPayees(client, String(ws));
    expect(actual.map((payee) => payee.name)).toEqual(
      (await legacy.listPayees(ws)).map((payee) => payee.name),
    );
    expect(await payeeReport(client, String(ws), "2026-02-01", "2026-02-28")).toEqual(
      await legacy.payeeReport(ws, "2026-02-01", "2026-02-28"),
    );
    const wolt = actual.find((payee) => payee.name === "Wolt")!;
    const superPayee = actual.find((payee) => payee.name === "Super")!;
    expect(await previewPayeeMerge(client, String(ws), wolt.id, superPayee.id)).toMatchObject({
      aliases: ["wolt il"],
      transactions: 1,
    });
    expect(await legacy.previewPayeeMerge(ws, wolt.id, superPayee.id)).toMatchObject({
      aliases: ["wolt il"],
      transactions: 1,
    });
  });

  it("creates, aliases, assigns, backfills and merges with audit", async () => {
    const fresh = await createPayee(client, String(ws), "Fresh", { defaultKind: "expense" });
    expect(await addPayeeAlias(client, String(ws), fresh.id, "fresh market", null)).toBe(true);
    expect(await addPayeeAlias(client, String(ws), fresh.id, "fresh market", null)).toBe(false);
    const bakeryTxn = await client.get<{ id: string }>(
      "SELECT id::text AS id FROM transactions WHERE workspace_id = $1 AND description = 'Bakery'",
      [String(ws)],
    );
    expect(await assignPayee(client, String(ws), Number(bakeryTxn!.id), fresh.id)).toBe(true);
    expect(await backfillPayees(client, String(ws))).toEqual({ created: 0, assigned: 0 });

    const superPayee = (await listPayees(client, String(ws))).find(
      (payee) => payee.name === "Super",
    )!;
    const merged = await mergePayees(client, String(ws), fresh.id, superPayee.id);
    expect(merged).toEqual({ aliases: 1, transactions: 1 });
    const after = await listPayees(client, String(ws));
    expect(after.some((payee) => payee.name === "Fresh")).toBe(false);
    expect(after.find((payee) => payee.name === "Super")).toMatchObject({ id: superPayee.id });

    const actions = (
      await client.all<{ action: string }>(
        "SELECT action FROM audit_log WHERE workspace_id = $1 AND entity_type = 'payees' ORDER BY id",
        [String(ws)],
      )
    ).map((row) => row.action);
    expect(actions).toEqual(
      expect.arrayContaining(["payee.create", "payee.alias", "payee.assign", "payee.merge"]),
    );
    expect(await listPayees(client, "999999")).toEqual([]);
    expect(await payeeReport(client, "999999", "2026-02-01", "2026-02-28")).toEqual([]);
  });

  it("backfills a new merchant key", async () => {
    const run = await client.get<{ id: string }>(
      "SELECT id::text AS id FROM sync_runs WHERE workspace_id = $1 LIMIT 1",
      [String(ws)],
    );
    await client.query(
      `INSERT INTO transactions
         (workspace_id, account_number, date, processed_date, original_amount, original_currency,
          charged_amount, charged_currency, description, type, status, provider, sync_run_id,
          dedup_hash, kind, merchant_key)
       VALUES ($1, '1001', '2026-02-11', '2026-02-11', -20, 'ILS', -20, 'ILS', 'New bakery',
               'normal', 'completed', 'leumi', $2, 'payee-new', 'expense', 'new bakery')`,
      [String(ws), Number(run!.id)],
    );
    expect(await backfillPayees(client, String(ws))).toEqual({ created: 1, assigned: 1 });
    const payees = await listPayees(client, String(ws));
    expect(payees.find((payee) => payee.name === "new bakery")).toBeDefined();
  });
});
