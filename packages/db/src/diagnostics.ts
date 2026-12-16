import { withWorkspace, type SqlClient } from "./client";

interface DiagnosticsBundle {
  format: "penny-diagnostics-v1";
  generatedAt: string;
  version: string;
  server: { version: string; database: string; role: string };
  schema: {
    migrations: number;
    lastMigration: string | null;
    lastMigrationAt: string | null;
    tables: number;
    policies: number;
    rlsTables: number;
    forcedRlsTables: number;
  };
  workspace: {
    accounts: number;
    transactions: number;
    profiles: number;
    categories: number;
    goals: number;
    assets: number;
    budgets: number;
    devices: number;
    openConflicts: number;
    pushSubscriptions: number;
  };
  sync: {
    lastSeq: string;
    lastChangeAt: string | null;
    lastRunAt: string | null;
  };
  providers: {
    rows: number;
    failing: number;
    coolingDown: number;
    lastUpdatedAt: string | null;
  };
}

function iso(value: Date | string | null): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function count(value: string | null | undefined): number {
  return Number(value ?? 0);
}

/**
 * Builds a support bundle from counts and timestamps only. Account labels, transaction text,
 * amounts, device tokens, push endpoints, credential ids and settings never enter the bundle.
 * The read runs inside the workspace RLS transaction and writes one `diagnostics.export` audit row
 * when `audit` is true.
 */
export async function collectDiagnostics(
  client: SqlClient,
  workspaceId: string | number | bigint,
  options: { version?: string; actor?: string | null; audit?: boolean } = {},
): Promise<DiagnosticsBundle> {
  const id = String(workspaceId);
  return withWorkspace(client, workspaceId, async (tx) => {
    const server = await tx.get<{ version: string; database: string; role: string }>(
      `SELECT current_setting('server_version') AS version,
              current_database() AS database,
              current_user AS role`,
    );
    const schema = await tx.get<{
      tables: string;
      policies: string;
      rls: string;
      forced: string;
      migrations: string;
      last_migration: string | null;
      last_migration_at: Date | string | null;
    }>(
      `SELECT
         (SELECT count(*) FROM information_schema.tables
           WHERE table_schema = 'public' AND table_type = 'BASE TABLE')::text AS tables,
         (SELECT count(*) FROM pg_policies WHERE schemaname = 'public')::text AS policies,
         (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
           WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relrowsecurity)::text AS rls,
         (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
           WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relforcerowsecurity)::text AS forced,
         (SELECT count(*) FROM _migrations)::text AS migrations,
         (SELECT name FROM _migrations ORDER BY name DESC LIMIT 1) AS last_migration,
         (SELECT applied_at FROM _migrations ORDER BY name DESC LIMIT 1) AS last_migration_at`,
    );
    const workspace = await tx.get<Record<string, string>>(
      `SELECT
         (SELECT count(*) FROM accounts WHERE workspace_id = $1)::text AS accounts,
         (SELECT count(*) FROM transactions WHERE workspace_id = $1)::text AS transactions,
         (SELECT count(*) FROM profiles WHERE workspace_id = $1)::text AS profiles,
         (SELECT count(*) FROM categories WHERE workspace_id = $1)::text AS categories,
         (SELECT count(*) FROM goals WHERE workspace_id = $1)::text AS goals,
         (SELECT count(*) FROM assets WHERE workspace_id = $1)::text AS assets,
         (SELECT count(*) FROM budgets WHERE workspace_id = $1)::text AS budgets,
         (SELECT count(*) FROM devices WHERE workspace_id = $1 AND revoked_at IS NULL)::text AS devices,
         (SELECT count(*) FROM sync_conflicts WHERE workspace_id = $1 AND status = 'open')::text AS conflicts,
         (SELECT count(*) FROM push_subscriptions WHERE workspace_id = $1)::text AS pushes`,
      [id],
    );
    const sync = await tx.get<{
      last_seq: string | null;
      last_change_at: Date | string | null;
      last_run_at: Date | string | null;
    }>(
      `SELECT
         (SELECT max(seq)::text FROM sync_changes WHERE workspace_id = $1) AS last_seq,
         (SELECT max(created_at) FROM sync_changes WHERE workspace_id = $1) AS last_change_at,
         (SELECT max(started_at) FROM sync_runs WHERE workspace_id = $1) AS last_run_at`,
      [id],
    );
    const providers = await tx.get<{
      rows: string;
      failing: string;
      cooldown: string;
      updated_at: Date | string | null;
    }>(
      `SELECT count(*)::text AS rows,
              count(*) FILTER (WHERE consecutive_failures > 0)::text AS failing,
              count(*) FILTER (WHERE cooldown_until IS NOT NULL)::text AS cooldown,
              max(updated_at) AS updated_at
         FROM provider_health WHERE workspace_id = $1`,
      [id],
    );

    const bundle: DiagnosticsBundle = {
      format: "penny-diagnostics-v1",
      generatedAt: new Date().toISOString(),
      version: options.version ?? process.env.npm_package_version ?? "dev",
      server: {
        version: server?.version ?? "unknown",
        database: server?.database ?? "unknown",
        role: server?.role ?? "unknown",
      },
      schema: {
        migrations: count(schema?.migrations),
        lastMigration: schema?.last_migration ?? null,
        lastMigrationAt: iso(schema?.last_migration_at ?? null),
        tables: count(schema?.tables),
        policies: count(schema?.policies),
        rlsTables: count(schema?.rls),
        forcedRlsTables: count(schema?.forced),
      },
      workspace: {
        accounts: count(workspace?.accounts),
        transactions: count(workspace?.transactions),
        profiles: count(workspace?.profiles),
        categories: count(workspace?.categories),
        goals: count(workspace?.goals),
        assets: count(workspace?.assets),
        budgets: count(workspace?.budgets),
        devices: count(workspace?.devices),
        openConflicts: count(workspace?.conflicts),
        pushSubscriptions: count(workspace?.pushes),
      },
      sync: {
        lastSeq: sync?.last_seq ?? "0",
        lastChangeAt: iso(sync?.last_change_at ?? null),
        lastRunAt: iso(sync?.last_run_at ?? null),
      },
      providers: {
        rows: count(providers?.rows),
        failing: count(providers?.failing),
        coolingDown: count(providers?.cooldown),
        lastUpdatedAt: iso(providers?.updated_at ?? null),
      },
    };

    if (options.audit !== false) {
      await tx.query(
        `INSERT INTO audit_log
           (workspace_id, actor, action, entity_type, entity_id, before_json, after_json)
         VALUES ($1, $2, 'diagnostics.export', 'workspace', $3, '{}'::jsonb, $4)`,
        [
          id,
          options.actor ?? "user",
          id,
          JSON.stringify({
            migrations: bundle.schema.migrations,
            tables: bundle.schema.tables,
            accounts: bundle.workspace.accounts,
            transactions: bundle.workspace.transactions,
          }),
        ],
      );
    }
    return bundle;
  });
}
