#!/usr/bin/env tsx
import { assertDatabase, createPgClient, startSyncApi } from "../index";

async function main(): Promise<void> {
  const url = process.env.PENNY_DATABASE_URL;
  if (!url) {
    console.error("set PENNY_DATABASE_URL");
    process.exitCode = 2;
    return;
  }
  const client = createPgClient({ connectionString: url, max: 10, applicationName: "penny-sync" });
  const info = await assertDatabase(client);
  const api = await startSyncApi({
    client,
    host: process.env.PENNY_SYNC_HOST ?? "127.0.0.1",
    port: process.env.PENNY_SYNC_PORT ? Number(process.env.PENNY_SYNC_PORT) : 41235,
  });
  console.log(`Penny sync API ${info.version} on ${api.url}`);
  const shutdown = async () => {
    await api.close();
    await client.close();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
