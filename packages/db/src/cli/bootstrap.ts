#!/usr/bin/env tsx
import { bootstrapAppRole, createPgClient } from "../index";

function quoteLiteral(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

async function main(): Promise<void> {
  const url = process.argv[2] ?? process.env.PENNY_DATABASE_URL;
  const password = process.argv[3] ?? process.env.PENNY_APP_PASSWORD;
  if (!url || !password) {
    console.error("usage: tsx packages/db/src/cli/bootstrap.ts <owner-url> <app-password>");
    process.exitCode = 2;
    return;
  }
  const client = createPgClient({
    connectionString: url,
    max: 2,
    applicationName: "penny-bootstrap",
  });
  try {
    await bootstrapAppRole(client);
    await client.query(`ALTER ROLE penny_app LOGIN PASSWORD ${quoteLiteral(password)}`);
    console.log(JSON.stringify({ role: "penny_app", login: true }, null, 2));
  } finally {
    await client.close();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
