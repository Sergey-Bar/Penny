#!/usr/bin/env tsx
import { createPgClient } from "../../packages/db/src/client";
import { openSqlite } from "./etl";
import { verifyAll } from "./verify";

async function main(): Promise<void> {
  const source = process.argv[2] ?? process.env.PENNY_SQLITE_PATH;
  const url = process.argv[3] ?? process.env.PENNY_DATABASE_URL;
  if (!source || !url) {
    console.error("usage: tsx packages/db/src/cli/verify.ts <sqlite-path> <postgres-url>");
    process.exitCode = 2;
    return;
  }
  const sqlite = openSqlite(source, process.env.PENNY_SQLITE_KEY);
  const client = createPgClient({ connectionString: url, max: 4, applicationName: "penny-verify" });
  try {
    const report = await verifyAll(client, sqlite);
    console.log(
      JSON.stringify(
        {
          ok: report.ok,
          counts: report.counts.length,
          checksums: report.checksums.length,
          mismatches: report.mismatches,
        },
        null,
        2,
      ),
    );
    if (!report.ok) process.exitCode = 1;
  } finally {
    sqlite.close();
    await client.close();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
