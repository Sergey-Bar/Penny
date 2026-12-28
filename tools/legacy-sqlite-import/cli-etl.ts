#!/usr/bin/env tsx
import { createPgClient } from "../../packages/db/src/client";
import { etlAll, openSqlite } from "./etl";
import { verifyCounts } from "./verify";

async function main(): Promise<void> {
  const source = process.argv[2] ?? process.env.PENNY_SQLITE_PATH;
  const url = process.argv[3] ?? process.env.PENNY_DATABASE_URL;
  if (!source || !url) {
    console.error("usage: tsx packages/db/src/cli/etl.ts <sqlite-path> <postgres-url>");
    process.exitCode = 2;
    return;
  }
  const sqlite = openSqlite(source, process.env.PENNY_SQLITE_KEY);
  const client = createPgClient({ connectionString: url, max: 4, applicationName: "penny-etl" });
  try {
    const report = await etlAll(client, sqlite, { source, target: url });
    const counts = await verifyCounts(client, sqlite);
    const mismatches = counts.filter((row) => !row.equal);
    console.log(
      JSON.stringify(
        {
          runId: report.runId,
          tables: report.tables.length,
          inserted: report.tables.reduce((total, table) => total + table.inserted, 0),
          missingSourceTables: report.missingSourceTables,
          extraSourceTables: report.extraSourceTables,
          countMismatches: mismatches,
        },
        null,
        2,
      ),
    );
    if (mismatches.length > 0) process.exitCode = 1;
  } finally {
    sqlite.close();
    await client.close();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
