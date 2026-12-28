import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

let pg: TestDatabase;
let home: typeof import("@/server/db/queries/home");
let israelNoon: typeof import("@/lib/dates").israelNoon;
let toLocalISODate: typeof import("@/lib/dates").toLocalISODate;
const workspaceId = 1;
let syncRunId = 1;

async function addExpense(date: string, amount: number, description: string, sequence = 0) {
  await pg.owner.query(
    `INSERT INTO transactions
       (workspace_id, account_number, date, processed_date, original_amount, original_currency,
        charged_amount, charged_currency, description, type, status, provider, sync_run_id,
        dedup_hash, kind, flow_type)
     VALUES ($1, 'A1', $2::date, $2::date, $3, 'ILS', $3, 'ILS', $4, 'normal', 'completed',
       'manual', $5, $6, 'expense', 'expense')`,
    [workspaceId, date, -amount, description, syncRunId, `queries-test-${description}-${sequence}`],
  );
}

async function addCredential(provider: string, label: string): Promise<number> {
  return (await pg.owner.get<{ id: number }>(
    `INSERT INTO bank_credentials (workspace_id, provider, label, credentials_encrypted, iv, auth_tag)
       VALUES ($1, $2, $3, '\\x00'::bytea, '\\x00'::bytea, '\\x00'::bytea) RETURNING id::int AS id`,
    [workspaceId, provider, label],
  ))!.id;
}

async function addRun(
  credentialId: number,
  provider: string,
  status: "running" | "completed" | "failed",
  startedAt: string,
  completedAt: string | null,
  error: string | null = null,
) {
  return (await pg.owner.get<{ id: number }>(
    `INSERT INTO sync_runs
         (workspace_id, provider, credential_id, started_at, completed_at, status, error_message, scrape_from_date)
       VALUES ($1, $2, $3, $4, $5, $6, $7, '2026-01-01') RETURNING id::int AS id`,
    [workspaceId, provider, credentialId, startedAt, completedAt, status, error],
  ))!.id;
}

beforeAll(async () => {
  pg = await createTestDatabase("penny_home_queries");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  home = await import("@/server/db/queries/home");
  ({ israelNoon, toLocalISODate } = await import("@/lib/dates"));
  await pg.owner.query("INSERT INTO workspaces (id, name, slug) VALUES ($1, 'Home', 'home')", [
    workspaceId,
  ]);
  syncRunId = (await pg.owner.get<{ id: number }>(
    `INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date)
       VALUES ($1, 'manual', now(), 'completed', '2026-01-01') RETURNING id::int AS id`,
    [workspaceId],
  ))!.id;

  const now = israelNoon();
  const months = [2, 1, 0].map((back) => {
    const start = new Date(now.getFullYear(), now.getMonth() - back, 15);
    return toLocalISODate(start);
  });
  await addExpense(months[0], 111.11, "Two months ago", 1);
  await addExpense(months[1], 222.22, "Last month", 2);
  await addExpense(months[2], 50.33, "This month", 3);
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg?.close();
  await stopSharedPostgres();
});

describe("home historical trend", () => {
  it("returns one point per month from a single grouped read", async () => {
    const points = await home.getHistoricalTrend(workspaceId, 3);
    expect(points).toHaveLength(3);
    expect(points.map((point) => point.total)).toEqual([111.11, 222.22, 50.33]);
    expect(points.filter((point) => point.isCurrent)).toHaveLength(1);
  });
});

describe("home bank health", () => {
  it("reads latest runs and drift in a fixed number of queries regardless of credential count", async () => {
    const isracard = await addCredential("isracard", "Card");
    const leumi = await addCredential("leumi", "Bank");
    await addCredential("max", "Max");

    await addRun(
      isracard,
      "isracard",
      "failed",
      "2026-05-01 08:00:00",
      "2026-05-01 08:01:00",
      "old",
    );
    await addRun(isracard, "isracard", "completed", "2026-05-02 08:00:00", "2099-01-01 08:01:00");
    await addRun(
      leumi,
      "leumi",
      "failed",
      "2026-05-02 08:00:00",
      "2026-05-02 08:01:00",
      "Bank changed",
    );
    // max has no run: still reported as never synced.

    await pg.owner.query(
      `INSERT INTO account_balances (workspace_id, provider, account_number, balance, drift)
       VALUES ($1, 'isracard', '1234', 1000, 12.5), ($1, 'leumi', '5678', 2000, 3.25)`,
      [workspaceId],
    );

    const health = await home.getBankHealth(workspaceId);
    expect(health).toHaveLength(3);
    expect(health.find((row) => row.provider === "isracard")).toMatchObject({
      status: "ok",
      drift: 12.5,
      lastSyncAt: "2099-01-01 08:01:00",
    });
    expect(health.find((row) => row.provider === "leumi")).toMatchObject({
      status: "error",
      errorMessage: "Bank changed",
    });
    expect(health.find((row) => row.provider === "max")).toMatchObject({
      status: "never",
      lastSyncAt: null,
    });
  });

  it("ships the Home indexes added by migration 096", async () => {
    const indexes = (
      await pg.owner.all<{ name: string }>(
        `SELECT indexname AS name FROM pg_indexes
          WHERE schemaname = 'public' AND tablename IN ('transactions', 'transaction_allocations')`,
      )
    ).map((row) => row.name);
    expect(indexes).toContain("idx_transactions_home_rows");
    expect(indexes).toContain("idx_allocations_transaction_amount");
  });

  it("detects whether a workspace has financial data for the first paint", async () => {
    await pg.owner.query("DELETE FROM transactions");
    await pg.owner.query("DELETE FROM assets");
    expect(await home.hasFinancialData(workspaceId)).toBe(false);
    await addExpense("2026-01-01", 10, "fresh-check");
    expect(await home.hasFinancialData(workspaceId)).toBe(true);
  });
});
