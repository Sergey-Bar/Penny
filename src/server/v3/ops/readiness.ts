import "server-only";

import {
  checkPostgresMigrations,
  latestBackupAgeSeconds,
  latestWorkerHeartbeat,
  outboxStats,
  readMigrations,
  type SqlClient,
} from "@penny/db";
import { dbReady, v3Database } from "@/server/v3/db";

function positiveInt(raw: string | undefined, fallback: number): number {
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

interface ReadinessChecks {
  database: { ok: boolean; latencyMs?: number; code?: string };
  migrations: { ok: boolean; pending: number; changed: number; unknown: number };
  schema: { ok: boolean; version: string | null; expected: string | null };
  role: { ok: boolean; limited: boolean; code?: string };
  indexes: { ok: boolean; invalid: number };
  worker: { ok: boolean; ageSeconds: number | null; required: boolean };
  backup: { ok: boolean; ageSeconds: number | null; required: boolean };
  outbox: { pending: number; dead: number; oldestPendingSeconds: number | null };
}

export interface ReadinessResult {
  ok: boolean;
  code: string;
  checks: ReadinessChecks;
}

/**
 * The v3 readiness probe. Secret-free: no connection string, filesystem path, SQL text or row
 * content. Every sub-check reports a stable code so a deploy gate can wait for the exact cause.
 */
export async function checkV3Readiness(): Promise<ReadinessResult> {
  const db = v3Database();
  if (!db) {
    return {
      ok: false,
      code: "postgres_not_configured",
      checks: {
        database: { ok: false, code: "postgres_not_configured" },
        migrations: { ok: false, pending: 0, changed: 0, unknown: 0 },
        schema: { ok: false, version: null, expected: null },
        role: { ok: false, limited: false },
        indexes: { ok: false, invalid: 0 },
        worker: { ok: false, ageSeconds: null, required: false },
        backup: { ok: false, ageSeconds: null, required: false },
        outbox: { pending: 0, dead: 0, oldestPendingSeconds: null },
      },
    };
  }
  const checks: ReadinessChecks = {
    database: { ok: false },
    migrations: { ok: false, pending: 0, changed: 0, unknown: 0 },
    schema: { ok: false, version: null, expected: null },
    role: { ok: false, limited: false },
    indexes: { ok: false, invalid: 0 },
    worker: { ok: false, ageSeconds: null, required: process.env.PENNY_V3_REQUIRE_WORKER === "1" },
    backup: { ok: true, ageSeconds: null, required: process.env.PENNY_V3_REQUIRE_BACKUP === "1" },
    outbox: { pending: 0, dead: 0, oldestPendingSeconds: null },
  };

  const probe = await dbReady();
  if (!probe.ok) {
    checks.database = { ok: false, code: "db_unavailable" };
    return { ok: false, code: "db_unavailable", checks };
  }
  checks.database = { ok: true, latencyMs: probe.latencyMs };

  const migrationsDir = process.env.PENNY_V3_MIGRATIONS_DIR;
  const migrations = await checkPostgresMigrations(
    db,
    migrationsDir ? { dir: migrationsDir } : {},
  ).catch(() => null);
  if (migrations) {
    checks.migrations = {
      ok: migrations.ok,
      pending: migrations.pending.length,
      changed: migrations.changed.length,
      unknown: migrations.unknown.length,
    };
  } else {
    checks.migrations = { ok: false, pending: 0, changed: 0, unknown: 0 };
  }

  try {
    const expected =
      readMigrations(migrationsDir || undefined)
        .map((file) => file.name)
        .at(-1) ?? null;
    const row = await db.get<{ version: string | null }>(
      "SELECT max(name)::text AS version FROM _migrations",
    );
    const version = row?.version ?? null;
    checks.schema = {
      ok: Boolean(expected) && version === expected && checks.migrations.ok,
      version,
      expected,
    };
  } catch {
    checks.schema = { ok: false, version: null, expected: null };
  }

  const role = await db
    .get<{
      rolsuper: boolean;
      rolbypassrls: boolean;
      rolcreatedb: boolean;
      rolcreaterole: boolean;
      can_create: boolean;
    }>(
      `SELECT r.rolsuper, r.rolbypassrls, r.rolcreatedb, r.rolcreaterole,
              has_schema_privilege(current_user, 'public', 'CREATE') AS can_create
         FROM pg_roles r WHERE r.rolname = current_user`,
    )
    .catch(() => undefined);
  if (role) {
    const limited = !role.rolsuper && !role.rolbypassrls && !role.rolcreaterole && !role.can_create;
    checks.role = { ok: limited, limited, ...(limited ? {} : { code: "role_unsafe" }) };
  } else {
    checks.role = { ok: false, limited: false, code: "role_unknown" };
  }

  const invalid = await db
    .get<{ n: string }>("SELECT count(*)::text AS n FROM pg_index WHERE NOT indisvalid")
    .catch(() => undefined);
  const invalidCount = Number(invalid?.n ?? 0);
  checks.indexes = { ok: invalidCount === 0, invalid: invalidCount };

  const heartbeat = await latestWorkerHeartbeat(db).catch(() => null);
  const maxAge = positiveInt(process.env.PENNY_V3_WORKER_MAX_AGE_SECONDS, 60);
  const heartbeatAge = heartbeat?.ageSeconds ?? null;
  const workerFresh = heartbeatAge !== null && heartbeatAge <= maxAge;
  checks.worker = {
    ok: checks.worker.required ? workerFresh : true,
    ageSeconds: heartbeatAge,
    required: checks.worker.required,
  };

  const backupAge = await latestBackupAgeSeconds(db).catch(() => null);
  const maxBackupSeconds = positiveInt(process.env.PENNY_BACKUP_MAX_AGE_HOURS, 26) * 3600;
  const backupFresh = backupAge !== null && backupAge <= maxBackupSeconds;
  checks.backup = {
    ok: checks.backup.required ? backupFresh : true,
    ageSeconds: backupAge,
    required: checks.backup.required,
  };

  try {
    const stats = await outboxStats(db as SqlClient);
    checks.outbox = {
      pending: stats.pending,
      dead: stats.dead,
      oldestPendingSeconds: stats.oldestPendingSeconds,
    };
  } catch {
    // A missing outbox table on an older schema shows up as migrations not ok; do not mask that.
  }

  let code = "ok";
  if (!checks.migrations.ok) code = "migrations_pending";
  else if (!checks.schema.ok) code = "schema_version_mismatch";
  else if (!checks.role.ok) code = checks.role.code ?? "role_unsafe";
  else if (!checks.indexes.ok) code = "invalid_index";
  else if (!checks.worker.ok) code = "worker_stale";
  else if (!checks.backup.ok) code = "backup_stale";

  return {
    ok: code === "ok",
    code,
    checks,
  };
}
