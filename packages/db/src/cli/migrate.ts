#!/usr/bin/env tsx
import { assertDatabase, createPgClient, runPostgresMigrations } from "../index";

async function main(): Promise<void> {
  const url = process.argv[2] ?? process.env.PENNY_DATABASE_URL;
  if (!url) {
    console.error("usage: tsx packages/db/src/cli/migrate.ts <postgres-url>");
    process.exitCode = 2;
    return;
  }
  const client = createPgClient({
    connectionString: url,
    max: 2,
    applicationName: "penny-migrate",
  });
  try {
    const info = await assertDatabase(client);
    const result = await runPostgresMigrations(client);
    console.log(
      JSON.stringify(
        {
          database: info.database,
          version: info.version,
          applied: result.applied,
          skipped: result.skipped,
        },
        null,
        2,
      ),
    );
  } finally {
    await client.close();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
