import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { israelToday } from "@penny/core/dates";
import {
  createAccount,
  createPgClient,
  ensureWorkspace,
  getTodaySummary,
  listTransactions,
  runPostgresMigrations,
  withWorkspace,
  type SqlClient,
} from "../../packages/db/src";
import { createDatabase, dropDatabase, startTestPostgres, type TestPostgres } from "./pg-container";

/**
 * Release/nightly evidence, not a PR gate:
 *   PENNY_V3_SCALE_ROWS=36000,100000,1000000 npx vitest run --project v3 tests/v3/scale.test.ts
 */
const sizes = (process.env.PENNY_V3_SCALE_ROWS ?? "")
  .split(",")
  .map((value) => Number(value.trim()))
  .filter((value) => Number.isInteger(value) && value > 0);

function p95(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.max(0, Math.ceil(sorted.length * 0.95) - 1);
  return Math.round((sorted[index] ?? 0) * 10) / 10;
}

async function measure<T>(runs: number, fn: () => Promise<T>): Promise<{ p95: number; value: T }> {
  const timings: number[] = [];
  let value: T | undefined;
  await fn();
  for (let index = 0; index < runs; index += 1) {
    const started = performance.now();
    value = await fn();
    timings.push(performance.now() - started);
  }
  return { p95: p95(timings), value: value as T };
}

async function plan(client: SqlClient, sql: string, params: (string | number)[]) {
  const rows = await client.all<{ "QUERY PLAN": unknown }>(
    `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ${sql}`,
    params,
  );
  return rows[0]?.["QUERY PLAN"] ?? null;
}

describe.runIf(sizes.length > 0)("v3 scale evidence", () => {
  for (const size of sizes) {
    it(`keeps the app queries under budget at ${size.toLocaleString("en-US")} rows`, async () => {
      let postgres: TestPostgres | undefined;
      let dbName = "";
      let client: SqlClient | undefined;
      try {
        postgres = await startTestPostgres();
        dbName = `penny_v3_scale_${size}_${Date.now()}`;
        const url = await createDatabase(postgres.adminUrl, dbName);
        client = createPgClient({ connectionString: url, max: 4 });
        await runPostgresMigrations(client);
        const home = await ensureWorkspace(client, { name: "Home", slug: "home" });
        const account = await createAccount(client, home.workspaceId, { label: "Bench" });
        const run = await withWorkspace(client, home.workspaceId, (tx) =>
          tx.get<{ id: string }>(
            `INSERT INTO sync_runs
                 (workspace_id, provider, started_at, status, scrape_from_date, completed_at)
               VALUES ($1, 'bench', now(), 'completed', CURRENT_DATE - 400, now())
               RETURNING id::text AS id`,
            [home.workspaceId],
          ),
        );
        const started = Date.now();
        await withWorkspace(client, home.workspaceId, (tx) =>
          tx.query(
            `INSERT INTO transactions
                 (workspace_id, account_number, date, processed_date, original_amount,
                  original_currency, charged_amount, description, type, status, provider,
                  sync_run_id, dedup_hash, flow_type, kind)
               SELECT $1, $2, CURRENT_DATE - (g % 365), CURRENT_DATE - (g % 365),
                      (g % 1000) + 1, 'ILS', (g % 1000) + 1, 'Bench ' || g,
                      'normal', 'completed', 'bench', $3, 'bench-' || g, 'expense', 'expense'
                 FROM generate_series(1, $4) AS g`,
            [home.workspaceId, account.number, run?.id ?? "", size],
          ),
        );
        await client.query("ANALYZE transactions");
        const seedMs = Date.now() - started;

        const today = israelToday();
        const monthStart = `${today.slice(0, 8)}01`;
        const todayQuery = () =>
          getTodaySummary(client as SqlClient, home.workspaceId, {
            from: monthStart,
            to: today,
          });
        const listQuery = () =>
          listTransactions(client as SqlClient, home.workspaceId, {
            from: "2020-01-01",
            to: today,
            limit: 100,
          });

        const todayResult = await measure(10, todayQuery);
        const listResult = await measure(10, listQuery);
        const total = listResult.value.total;
        const pageLength = listResult.value.transactions.length;
        expect(total).toBe(size);
        expect(pageLength).toBe(100);
        if (size <= 36_000) {
          expect(todayResult.p95).toBeLessThanOrEqual(500);
          expect(listResult.p95).toBeLessThanOrEqual(500);
        }

        const countPlan = await plan(
          client,
          `SELECT count(*) FROM transactions
              WHERE workspace_id = $1 AND deleted_at IS NULL AND date >= $2 AND date <= $3`,
          [home.workspaceId, "2020-01-01", today],
        );
        const listPlan = await plan(
          client,
          `SELECT t.id, t.date, t.description, a.label
               FROM transactions t
               LEFT JOIN accounts a
                 ON a.workspace_id = t.workspace_id AND a.number = t.account_number
              WHERE t.workspace_id = $1 AND t.deleted_at IS NULL
              ORDER BY t.date DESC, t.id DESC
              LIMIT 100`,
          [home.workspaceId],
        );
        const database = await client.get<{ size: string }>(
          "SELECT pg_database_size(current_database())::text AS size",
        );
        const report = {
          rows: size,
          seedMs,
          todayP95Ms: todayResult.p95,
          listP95Ms: listResult.p95,
          total,
          pageLength,
          databaseMb: database ? Math.round(Number(database.size) / 1024 / 1024) : 0,
          plans: { countPlan, listPlan },
          at: new Date().toISOString(),
        };
        fs.mkdirSync(path.join(process.cwd(), "qa", "reports"), { recursive: true });
        fs.writeFileSync(
          path.join(process.cwd(), "qa", "reports", `v3-scale-${size}.json`),
          `${JSON.stringify(report, null, 2)}\n`,
        );
        console.log(JSON.stringify({ ...report, plans: undefined }));
      } finally {
        await client?.close();
        if (postgres && dbName) await dropDatabase(postgres.adminUrl, dbName);
        await postgres?.stop();
      }
    }, 1_500_000);
  }
});
