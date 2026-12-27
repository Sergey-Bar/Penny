import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type Database from "better-sqlite3";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-v3-planning-"));

import {
  createPgClient,
  getPlanningInputs,
  runPostgresMigrations,
  sanitizeOverrides,
  savePlanningOverrides,
  type SqlClient,
} from "../../packages/db/src";
import { etlAll } from "../../tools/legacy-sqlite-import/etl";
import { createDatabase, dropDatabase, startTestPostgres, type TestPostgres } from "./pg-container";

let postgres: TestPostgres;
let dbName = "";
let client: SqlClient;
let sqlite: Database.Database;
let ws = 0;
let other = 0;

async function seed(): Promise<void> {
  const { createWorkspace } = await import("@/server/db/queries/workspaces");
  ws = createWorkspace("Planning v3").id;
  other = createWorkspace("Planning other").id;
  const categoryId = Number(
    (
      sqlite
        .prepare("SELECT id FROM categories WHERE workspace_id = ? AND name = 'Salary'")
        .get(ws) as { id: number }
    ).id,
  );
  const runId = Number(
    sqlite
      .prepare(
        `INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date)
         VALUES (?, 'leumi', '2026-01-01', 'completed', '2026-01-01')`,
      )
      .run(ws).lastInsertRowid,
  );
  for (const date of ["2026-10-01", "2026-11-01", "2026-12-01"]) {
    sqlite
      .prepare(
        `INSERT INTO transactions
           (workspace_id, account_number, date, processed_date, original_amount, original_currency,
            charged_amount, charged_currency, description, type, status, provider, sync_run_id,
            dedup_hash, kind, category_id)
         VALUES (?, '1001', ?, ?, 16000, 'ILS', 16000, 'ILS', 'Salary', 'normal', 'completed', 'leumi', ?, ?, 'income', ?)`,
      )
      .run(ws, date, date, runId, `plan-${date}`, categoryId);
  }
  sqlite
    .prepare(
      `INSERT INTO assets (workspace_id, name, type, currency, manual_value, monthly_deposit)
       VALUES (?, 'Pension', 'pension', 'ILS', 250000, 3000), (?, 'Broker', 'fund', 'ILS', 50000, 0)`,
    )
    .run(ws, ws);
  sqlite
    .prepare(
      `INSERT INTO assets (workspace_id, name, type, currency, manual_value)
       VALUES (?, 'Other Pension', 'pension', 'ILS', 999999)`,
    )
    .run(other);
}

describe("v3 planning inputs", () => {
  beforeAll(async () => {
    postgres = await startTestPostgres();
    dbName = `penny_v3_planning_${Date.now()}`;
    const url = await createDatabase(postgres.adminUrl, dbName);
    client = createPgClient({ connectionString: url, max: 4 });
    await runPostgresMigrations(client);
    sqlite = (await import("@/server/db")).getDb();
    await seed();
    await etlAll(client, sqlite, { source: "sqlite:planning-fixture" });
  });

  afterAll(async () => {
    await client?.close();
    if (postgres && dbName) await dropDatabase(postgres.adminUrl, dbName);
    await postgres?.stop();
    sqlite?.close();
  });

  it("derives values from the workspace and records their source", async () => {
    const inputs = await getPlanningInputs(client, String(ws), "2026-12-20");
    expect(inputs.values.salary.grossMonthly).toBeGreaterThan(16000);
    expect(inputs.sources.salary).toEqual({ source: "ledger", asOf: "2026-12-20" });
    expect(inputs.values.pension.currentBalance).toBe(250000);
    expect(inputs.values.pension.employeeMonthly + inputs.values.pension.employerMonthly).toBe(
      3000,
    );
    expect(inputs.values.simulation.initial).toBe(300000);
    expect(inputs.sources.pension.source).toBe("assets");
    expect(inputs.missing).toContain("retirement.desiredMonthly");
    expect(inputs.observed.salaryNetMonthly).toBe(16000);

    const isolated = await getPlanningInputs(client, String(other), "2026-12-20");
    expect(isolated.values.pension.currentBalance).toBe(999999);
    expect(isolated.missing).toContain("salary");
    expect(isolated.sources.salary.source).toBe("missing");
  });

  it("saves overrides with an as-of date and an audit row", async () => {
    const saved = await savePlanningOverrides(
      client,
      String(ws),
      {
        salary: { grossMonthly: 22000 },
        retirement: { desiredMonthly: 14000 },
        unknown: 1,
      },
      "2026-12-20",
    );
    expect(saved.values.salary.grossMonthly).toBe(22000);
    expect(saved.sources.salary).toEqual({ source: "override", asOf: "2026-12-20" });
    expect(saved.overrideAsOf).toBe("2026-12-20");
    expect(saved.values.pension.currentBalance).toBe(250000);
    expect(saved.missing).not.toContain("retirement.desiredMonthly");
    const audit = await client.get<{ action: string }>(
      "SELECT action FROM audit_log WHERE workspace_id = $1 AND action = 'planning.overrides.update'",
      [String(ws)],
    );
    expect(audit?.action).toBe("planning.overrides.update");
  });

  it("drops invalid override fields instead of writing zero", () => {
    expect(sanitizeOverrides({ salary: { grossMonthly: "abc", pensionPct: 500 } })).toEqual({
      salary: { pensionPct: 100 },
    });
    expect(sanitizeOverrides({ pension: { years: -4 } })).toEqual({ pension: { years: 0 } });
  });
});
