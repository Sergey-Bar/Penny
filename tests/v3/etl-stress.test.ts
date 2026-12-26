import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPgClient, runPostgresMigrations, type SqlClient } from "../../packages/db/src";
import { etlAll } from "../../tools/legacy-sqlite-import/etl";
import { verifyAll } from "../../tools/legacy-sqlite-import/verify";
import { createDatabase, dropDatabase, startTestPostgres, type TestPostgres } from "./pg-container";
import { openSqliteFixture } from "./fixture";

/**
 * The release gate sets PENNY_V3_ETL_ROWS to "100000,1000000". A normal unit run skips this file so
 * a laptop is not asked to move a million rows; CI still covers the same path at 100k.
 */
const sizes = (process.env.PENNY_V3_ETL_ROWS ?? "")
  .split(",")
  .map((value) => Number(value.trim()))
  .filter((value) => Number.isInteger(value) && value > 0);

describe.runIf(sizes.length > 0)("ETL large fixtures", () => {
  let postgres: TestPostgres;
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "penny-v3-etl-large-"));

  beforeAll(async () => {
    postgres = await startTestPostgres();
  });

  afterAll(async () => {
    await postgres?.stop();
    fs.rmSync(work, { recursive: true, force: true, maxRetries: 3 });
  });

  for (const size of sizes) {
    it(`moves ${size.toLocaleString("en-US")} transactions without truncation`, async () => {
      const dbName = `penny_v3_large_${size}_${Date.now()}`;
      const url = await createDatabase(postgres.adminUrl, dbName);
      const client: SqlClient = createPgClient({ connectionString: url, max: 4 });
      await runPostgresMigrations(client);
      const file = path.join(work, `fixture-${size}.db`);
      const sqlite = openSqliteFixture(file, { transactions: size });
      const rssBefore = process.memoryUsage().rss;
      const started = Date.now();
      try {
        const report = await etlAll(client, sqlite, {
          source: `sqlite:fixture-${size}`,
          batchSize: 1000,
        });
        const transactions = report.tables.find((table) => table.table === "transactions");
        expect(transactions?.sourceRows).toBe(size);
        expect(transactions?.inserted).toBe(size);

        const verification = await verifyAll(client, sqlite);
        expect(verification.mismatches).toEqual([]);
        expect(verification.ok).toBe(true);
        const count = verification.counts.find((entry) => entry.table === "transactions");
        expect(count).toMatchObject({ sqlite: size, postgres: size, equal: true });

        const durationMs = Date.now() - started;
        const database = await client.get<{ size: string }>(
          "SELECT pg_database_size(current_database())::text AS size",
        );
        const stressReport = {
          etl: size,
          durationMs,
          rssDeltaMb: Math.round((process.memoryUsage().rss - rssBefore) / 1024 / 1024),
          databaseMb: database ? Math.round(Number(database.size) / 1024 / 1024) : 0,
          at: new Date().toISOString(),
        };
        fs.mkdirSync(path.join(process.cwd(), "qa", "reports"), { recursive: true });
        fs.writeFileSync(
          path.join(process.cwd(), "qa", "reports", `v3-etl-${size}.json`),
          `${JSON.stringify(stressReport, null, 2)}\n`,
        );
        console.log(JSON.stringify(stressReport));
      } finally {
        sqlite.close();
        await client.close();
        await dropDatabase(postgres.adminUrl, dbName);
        fs.rmSync(file, { force: true });
      }
    }, 1_200_000);
  }
});
