#!/usr/bin/env node
// Cloud profile verification gate: configuration, role/TLS rules, forbidden modules, unsupported
// behaviour, chunk limits, env contract and guide links. Runs offline in CI; a live staging smoke is
// recorded separately in docs/qa/final-release.md.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const problems = [];
const fail = (message) => problems.push(message);
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));

function requireFile(rel) {
  if (!exists(rel)) fail(`missing ${rel}`);
  return exists(rel) ? read(rel) : "";
}

// 1. Vercel configuration: production branch only, previews off, protected cron, bounded function.
let vercel = {};
try {
  vercel = JSON.parse(requireFile("vercel.json"));
} catch (error) {
  fail(`vercel.json is not valid JSON: ${error.message}`);
}
const deployment = vercel.git?.deploymentEnabled ?? {};
if (deployment["*"] !== false) fail('vercel.json must set git.deploymentEnabled["*"] = false');
if (deployment.main !== true) fail('vercel.json must enable production for "main" only');
if (!Array.isArray(vercel.crons) || !vercel.crons.some((cron) => cron.path === "/api/v3/cron"))
  fail("vercel.json must schedule the protected /api/v3/cron endpoint");
if (!vercel.functions?.["src/app/api/v3/cron/route.ts"]?.maxDuration)
  fail("vercel.json must bound the cron route duration");

// 2. Required cloud modules and routes.
const profileLib = requireFile("src/lib/runtime-profile.ts");
const profileServer = requireFile("src/server/runtime/profile.ts");
const storage = requireFile("src/server/storage/port.ts");
const storageIndex = requireFile("src/server/storage/index.ts");
const cloudGuard = requireFile("src/server/runtime/cloud-guard.ts");
const cronRoute = requireFile("src/app/api/v3/cron/route.ts");
const capabilitiesRoute = requireFile("src/app/api/v3/capabilities/route.ts");
requireFile("packages/db/src/cli/cloud-setup.ts");
const backupCli = requireFile("packages/db/src/cli/cloud-backup.ts");
if (!backupCli.includes("backup_refused_on_vercel") || !backupCli.includes("createEncryptedBackup"))
  fail("cloud:backup must run encrypted local backups and refuse Vercel/cloud runtime");

for (const code of [
  "invalid_profile",
  "cloud_owner_url_present",
  "cloud_database_app_url_missing",
  "cloud_database_tls_required",
  "cloud_data_key_missing",
  "cloud_cron_secret_missing",
  "cloud_preview_forbidden",
  "cloud_unsupported_bank_scraping",
  "cloud_unsupported_pg_dump",
  "cloud_unsupported_local_ai",
]) {
  if (!profileLib.includes(code)) fail(`runtime-profile.ts is missing stable code ${code}`);
}
if (!profileServer.includes("runtimeProfile") || !profileServer.includes("runtimeCapabilities"))
  fail("server runtime profile resolver is incomplete");
if (!cloudGuard.includes("cloudGuard") || !cloudGuard.includes("501"))
  fail("cloud guard must return a stable unsupported response");

// 3. Storage port and migration.
if (!storage.includes("interface StoragePort")) fail("StoragePort interface is missing");
if (!storage.includes("class LocalFileStore")) fail("LocalFileStore is missing");
if (!storage.includes("class PostgresFileStore")) fail("PostgresFileStore is missing");
if (!/MAX_STORAGE_CHUNK_BYTES\s*=\s*3\s*\*\s*1024\s*\*\s*1024/.test(storage))
  fail("MAX_STORAGE_CHUNK_BYTES must be 3 MB");
if (!/MAX_STORAGE_FILE_BYTES\s*=\s*41\s*\*\s*1024\s*\*\s*1024/.test(storage))
  fail("MAX_STORAGE_FILE_BYTES must preserve the 41 MB limit");
if (/from\s+["']node:fs/.test(storage) && !storage.includes("LocalFileStore"))
  fail("cloud storage must not use the filesystem");
if (!storageIndex.includes("getStoragePort")) fail("getStoragePort factory is missing");

const migration = requireFile("packages/db/migrations-postgres/0045_workspace_files.sql");
for (const needle of [
  'CREATE TABLE IF NOT EXISTS "workspace_files"',
  'CREATE TABLE IF NOT EXISTS "workspace_upload_sessions"',
  "ENABLE ROW LEVEL SECURITY",
  "FORCE ROW LEVEL SECURITY",
  "workspace_id\" = NULLIF(current_setting('app.current_workspace'",
  '"content" bytea',
]) {
  if (!migration.includes(needle)) fail(`0045_workspace_files.sql is missing: ${needle}`);
}
if (migration.charCodeAt(0) === 0xfeff) fail("0045_workspace_files.sql has a BOM");

// 4. Migration manifest consistency.
const manifestFile = requireFile("packages/db/src/generated/migrations-manifest.ts");
const manifestEntries = new Map();
for (const match of manifestFile.matchAll(
  /\{\s*name:\s*"([^"]+)",\s*checksum:\s*"([0-9a-f]{64})",?\s*\}/g,
)) {
  manifestEntries.set(match[1], match[2]);
}
const sqlFiles = fs
  .readdirSync(path.join(ROOT, "packages/db/migrations-postgres"))
  .filter((name) => name.endsWith(".sql"))
  .sort((a, b) => a.localeCompare(b));
for (const name of sqlFiles) {
  const raw = fs.readFileSync(path.join(ROOT, "packages/db/migrations-postgres", name));
  const sql = raw.toString("utf8").replace(/\r\n?/g, "\n");
  const digest = crypto.createHash("sha256").update(sql).digest("hex");
  if (manifestEntries.get(name) !== digest)
    fail(`bundled migration manifest is stale for ${name}; run npm run v3:migrations:manifest`);
  if (raw[0] === 0xef && raw[1] === 0xbb && raw[2] === 0xbf) fail(`${name} has a UTF-8 BOM`);
}
if (manifestEntries.size !== sqlFiles.length)
  fail(`manifest has ${manifestEntries.size} migrations, directory has ${sqlFiles.length}`);

// 5. Cloud route guards and forbidden module graph.
const API_V3 = path.join(ROOT, "src/app/api/v3");
function walk(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}
const cloudRoutes = fs.existsSync(API_V3) ? walk(API_V3) : [];
const forbidden =
  /from\s+["'](?:node:child_process|@\/server\/v3\/pg-dump|@\/server\/v3\/backup|puppeteer|israeli-bank-scrapers|@sergienko4\/israeli-bank-scrapers|@\/server\/scrapers\/[^"']+)["']/;
for (const file of cloudRoutes) {
  const rel = path.relative(ROOT, file).replace(/\\/g, "/");
  if (rel.endsWith("finance360/engine-preferences/route.ts")) continue;
  if (rel.endsWith("finance360/connections/[id]/preview/route.ts")) continue;
  const text = fs.readFileSync(file, "utf8");
  if (forbidden.test(text)) {
    fail(`${rel} statically imports local-only code; exclude it from cloud route bundles`);
  }
}
if (
  /from\s+["']@\/server\/v3\/(?:backup|pg-dump)["']/.test(
    requireFile("src/app/api/v3/backup/route.ts"),
  )
)
  fail("backup route must load pg_dump code only through a dynamic import");
if (
  /from\s+["']@\/server\/v3\/(?:backup|pg-dump)["']/.test(
    requireFile("src/app/api/v3/backup/restore/route.ts"),
  )
)
  fail("backup restore route must load pg_dump code only through a dynamic import");
if (!requireFile("src/server/v3/multipart-upload.ts").includes("@/server/v3/backup-error"))
  fail("multipart upload must not pull the pg_dump backup module into routes");
if (!/cloudGuard\("pg_dump_backup"\)/.test(requireFile("src/app/api/v3/backup/route.ts")))
  fail("backup route must return cloud_unsupported_pg_dump in cloud");
if (!/cloudGuard\("pg_dump_backup"\)/.test(requireFile("src/app/api/v3/backup/restore/route.ts")))
  fail("backup restore route must return cloud_unsupported_pg_dump in cloud");
if (!/cloudUnsupportedResponse\("local_ai"\)/.test(requireFile("src/app/api/v3/setup/ai/route.ts")))
  fail("AI setup route must reject local Ollama in cloud");
if (!/PENNY_CRON_SECRET/.test(cronRoute) || !/timingSafeEqual/.test(cronRoute))
  fail("cron route must compare PENNY_CRON_SECRET with a timing-safe comparison");
if (!/cron_not_supported/.test(cronRoute)) fail("cron route must refuse non-cloud profiles");
if (!/profileCapabilities|CLOUD_UNSUPPORTED/.test(capabilitiesRoute))
  fail("capabilities route must expose profile capabilities");

// 6. Auth/readiness contracts.
const proxyAuth = requireFile("src/server/v3/auth/proxy-auth.ts");
if (!/auth_not_configured/.test(proxyAuth) || !/cloud/.test(proxyAuth))
  fail("proxy auth must block cloud data routes until an admin exists");
const db = requireFile("src/server/v3/db.ts");
if (!/profile === "cloud"/.test(db) || !/tlsVerifyFull/.test(db))
  fail("db runtime must use the cloud app URL only and verify TLS");
if (!/resolveProfileName\(process\.env\) === "cloud"\) return null/.test(db))
  fail("v3OwnerDatabase must refuse owner credentials in cloud");
const readiness = requireFile("src/server/v3/ops/readiness.ts");
if (!/bundledMigrationsManifest/.test(readiness))
  fail("readiness must use the bundled migration manifest without disk coupling");
if (!/auth_not_configured/.test(readiness)) fail("readiness must report missing admin in cloud");
const accessService = requireFile("src/server/v3/auth/access-service.ts");
if (!/bootstrap_refused_in_cloud/.test(accessService) || !/cloudProfile\(\)/.test(accessService))
  fail("cloud must refuse first-admin bootstrap over HTTP");
const proxyFile = requireFile("src/proxy.ts");
if (!/resolveProfileName\(process\.env\) === "cloud"/.test(proxyFile))
  fail("proxy must send HSTS for cloud/HTTPS requests");

// 7. Bilingual cloud guide and env contract.
const cloudDoc = requireFile("docs/cloud.md");
const cloudDocHe = requireFile("docs/he/cloud.md");
if (!cloudDoc.includes("he/cloud.md")) fail("docs/cloud.md must link to docs/he/cloud.md");
if (!cloudDocHe.includes("../cloud.md")) fail("docs/he/cloud.md must link back to docs/cloud.md");
for (const envName of [
  "PENNY_PROFILE=cloud",
  "PENNY_DATABASE_APP_URL",
  "PENNY_DATA_KEY",
  "PENNY_CRON_SECRET",
  "PENNY_ALLOWED_HOSTS",
  "npm run cloud:setup",
  "npm run cloud:backup",
  "PENNY_OWNER_DATABASE_URL",
  "PENNY_BACKUP_KEY",
  "NOTICE.md",
]) {
  if (!cloudDoc.includes(envName)) fail(`docs/cloud.md is missing ${envName}`);
}
for (const code of [
  "auth_not_configured",
  "migrations_pending",
  "role_unsafe",
  "cloud_owner_url_present",
]) {
  if (!cloudDoc.includes(code)) fail(`docs/cloud.md troubleshooting is missing ${code}`);
}
const pairs = JSON.parse(requireFile("docs/i18n/pairs.json"));
if (!pairs.pairs.some((pair) => pair.en === "docs/cloud.md" && pair.he === "docs/he/cloud.md"))
  fail("docs/i18n/pairs.json must register the cloud guide pair");

if (problems.length) {
  console.error(`check:cloud failed with ${problems.length} problem(s):`);
  for (const problem of problems) console.error(`- ${problem}`);
  process.exit(1);
}
console.log(
  `check:cloud: profile, TLS/role rules, storage port, ${manifestEntries.size} bundled migrations, guarded routes and bilingual guide are clean.`,
);
