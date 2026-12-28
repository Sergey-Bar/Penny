#!/usr/bin/env tsx
/**
 * Local encrypted PostgreSQL backup for a personal cloud household. Runs on your machine with a
 * direct database URL; it refuses Vercel/serverless and never prints secrets.
 *
 *   PENNY_OWNER_DATABASE_URL="postgresql://owner:...@ep-xxx.region.aws.neon.tech/penny" \
 *   PENNY_BACKUP_KEY="$(openssl rand -base64 32)" npm run cloud:backup
 */
import path from "node:path";
import {
  createEncryptedBackup,
  createPgClient,
  loadBackupKey,
  verifyEncryptedBackup,
} from "../index";

function validateOwnerUrl(raw: string | undefined): URL {
  if (!raw) {
    throw Object.assign(new Error("PENNY_OWNER_DATABASE_URL is required (direct owner URL)"), {
      code: "owner_url_missing",
    });
  }
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw Object.assign(new Error("PENNY_OWNER_DATABASE_URL is not valid"), {
      code: "owner_url_invalid",
    });
  }
  if (url.protocol !== "postgres:" && url.protocol !== "postgresql:") {
    throw Object.assign(new Error("PENNY_OWNER_DATABASE_URL must be a PostgreSQL URL"), {
      code: "owner_url_invalid",
    });
  }
  if (url.hostname.includes("-pooler")) {
    throw Object.assign(new Error("Use the direct (non-pooler) URL for pg_dump backups"), {
      code: "owner_url_pooled",
    });
  }
  return url;
}

async function main(): Promise<void> {
  if (process.argv.includes("--help")) {
    console.log(
      "usage: PENNY_OWNER_DATABASE_URL=<direct url> PENNY_BACKUP_KEY=<32-byte base64/hex> npm run cloud:backup\n" +
        "Optional: PENNY_BACKUP_DIR (default ./data/backups/cloud-cli), PENNY_PG_BIN_DIR.\n" +
        "Refuses to run on Vercel. Verifies the encrypted file after writing it.",
    );
    return;
  }
  if (process.env.VERCEL || process.env.PENNY_PROFILE?.trim().toLowerCase() === "cloud") {
    throw Object.assign(
      new Error("cloud:backup runs locally only; it is refused in Vercel/cloud runtime"),
      { code: "backup_refused_on_vercel" },
    );
  }
  const ownerUrl = validateOwnerUrl(process.env.PENNY_OWNER_DATABASE_URL);
  const key = loadBackupKey();
  const backupDir = path.resolve(
    process.env.PENNY_BACKUP_DIR ?? path.join(process.cwd(), "data", "backups", "cloud-cli"),
  );
  const binDir = process.env.PENNY_PG_BIN_DIR;
  const connectionString = ownerUrl.toString();
  const client = createPgClient({
    connectionString,
    max: 1,
    applicationName: "penny-cloud-backup-cli",
  });
  try {
    const result = await createEncryptedBackup({
      connectionString,
      backupDir,
      key,
      binDir,
      reason: "cloud-cli",
      client,
    });
    const verified = await verifyEncryptedBackup(result.filePath, key, { binDir });
    if (!verified.ok) {
      throw Object.assign(new Error(`backup verification failed: ${verified.error ?? "unknown"}`), {
        code: "backup_verify_failed",
      });
    }
    console.log(
      JSON.stringify(
        {
          ok: true,
          filePath: result.filePath,
          manifestPath: result.manifestPath,
          sizeBytes: result.manifest.sizeBytes,
          sha256: result.manifest.sha256,
          encrypted: true,
          verified: true,
          restoreHint:
            "Restore locally with pg_restore using the same PENNY_BACKUP_KEY; never upload the dump or key to Vercel.",
        },
        null,
        2,
      ),
    );
  } finally {
    await client.close();
  }
}

main().catch((error: unknown) => {
  const code = (error as { code?: string }).code;
  console.error(
    `cloud:backup failed${code ? ` [${code}]` : ""}: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
});
