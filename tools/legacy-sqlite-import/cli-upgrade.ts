#!/usr/bin/env tsx
import path from "node:path";
import { UpgradeRunner } from "./runner";
import { createToken, startUpgradeService } from "../../packages/db/src/upgrade/server";

async function main(): Promise<void> {
  const sourcePath = process.env.PENNY_SQLITE_PATH;
  const targetUrl = process.env.PENNY_DATABASE_URL;
  if (!sourcePath || !targetUrl) {
    console.error("set PENNY_SQLITE_PATH and PENNY_DATABASE_URL");
    process.exitCode = 2;
    return;
  }
  const backupDir = process.env.PENNY_BACKUP_DIR ?? path.join(process.cwd(), "backups", "upgrade");
  const stateDir =
    process.env.PENNY_UPGRADE_STATE_DIR ?? path.join(process.cwd(), ".penny-upgrade");
  const token = process.env.PENNY_UPGRADE_TOKEN ?? createToken();
  const runner = new UpgradeRunner({
    sourcePath,
    sourceKey: process.env.PENNY_SQLITE_KEY,
    targetUrl,
    backupDir,
    stateDir,
    mode: process.env.PENNY_UPGRADE_MODE === "live" ? "live" : "dry-run",
  });
  const service = await startUpgradeService({
    runner,
    token,
    port: process.env.PENNY_UPGRADE_PORT ? Number(process.env.PENNY_UPGRADE_PORT) : 0,
  });
  console.log(`Penny upgrade service: ${service.url}?token=${token}`);
  console.log(
    "The token is one-time for this launch; keep this terminal closed after the upgrade.",
  );
  const shutdown = async () => {
    await service.close();
    await runner.close();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
