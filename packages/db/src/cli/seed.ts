#!/usr/bin/env tsx
import { createPgClient, ensureWorkspace } from "../index";

async function main(): Promise<void> {
  const url = process.argv[2] ?? process.env.PENNY_DATABASE_URL;
  if (!url) {
    console.error("usage: tsx packages/db/src/cli/seed.ts <postgres-url>");
    process.exitCode = 2;
    return;
  }
  const client = createPgClient({ connectionString: url, max: 2, applicationName: "penny-seed" });
  try {
    const result = await ensureWorkspace(client, {
      name: process.env.PENNY_WORKSPACE_NAME ?? "Home",
      slug: process.env.PENNY_WORKSPACE_SLUG ?? "home",
      profileName: process.env.PENNY_PROFILE_NAME ?? "Owner",
    });
    console.log(
      JSON.stringify({ ...result, categoriesCreated: result.categoriesCreated }, null, 2),
    );
  } finally {
    await client.close();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
