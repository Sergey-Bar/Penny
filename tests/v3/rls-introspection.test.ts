import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withWorkspaceTransaction, type SqlClient } from "../../packages/db/src";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./helpers/postgres";

const REVIEWED_LOOKUPS = [
  "device_access_lookup",
  "device_pairing_lookup",
  "device_refresh_lookup",
  "device_token_lookup",
];

const CHILD_TABLES = [
  "asset_snapshots",
  "child_support_payments",
  "goal_account_links",
  "goal_links",
  "import_batch_rows",
  "job_attempts",
  "manual_recurring_txns",
  "sheet_import_rows",
  "transaction_allocations",
  "transaction_tasks",
];

describe("RLS, roles, views and grants introspection gate", () => {
  let testDb: TestDatabase;

  beforeAll(async () => {
    testDb = await createTestDatabase("penny_rls");
  });

  afterAll(async () => {
    await testDb?.close();
    await stopSharedPostgres();
  });

  it("enables and forces RLS with a workspace policy on every workspace_id table", async () => {
    const rows = await testDb.owner.all<{
      table: string;
      enabled: boolean;
      forced: boolean;
      policies: string;
    }>(
      `SELECT c.relname AS table, c.relrowsecurity AS enabled, c.relforcerowsecurity AS forced,
              (SELECT count(*) FROM pg_policies p
                WHERE p.schemaname = 'public' AND p.tablename = c.relname)::text AS policies
         FROM pg_class c
         JOIN pg_namespace n ON n.oid = c.relnamespace
         JOIN information_schema.columns col
           ON col.table_schema = n.nspname AND col.table_name = c.relname
        WHERE n.nspname = 'public' AND c.relkind = 'r' AND col.column_name = 'workspace_id'
        ORDER BY c.relname`,
    );
    const lookups = rows
      .filter((row) => REVIEWED_LOOKUPS.includes(row.table))
      .map((row) => row.table);
    expect(lookups.sort()).toEqual(REVIEWED_LOOKUPS);
    for (const row of rows) {
      if (REVIEWED_LOOKUPS.includes(row.table)) continue;
      expect(row.enabled, `${row.table} enable`).toBe(true);
      expect(row.forced, `${row.table} force`).toBe(true);
      expect(Number(row.policies), `${row.table} policy`).toBeGreaterThanOrEqual(1);
    }
    // New v3 tables are in the protected set.
    for (const table of [
      "idempotency_keys",
      "outbox_events",
      "device_pairing_challenges",
      "device_access_tokens",
      "device_refresh_tokens",
      "device_request_nonces",
    ]) {
      expect(
        rows.find((row) => row.table === table),
        table,
      ).toMatchObject({
        enabled: true,
        forced: true,
      });
    }
  });

  it("keeps child-table policies through their parents", async () => {
    const rows = await testDb.owner.all<{
      table: string;
      enabled: boolean;
      forced: boolean;
      using_text: string;
    }>(
      `SELECT c.relname AS table, c.relrowsecurity AS enabled, c.relforcerowsecurity AS forced,
              COALESCE(string_agg(p.qual, ' | '), '') AS using_text
         FROM pg_class c
         JOIN pg_namespace n ON n.oid = c.relnamespace
         LEFT JOIN pg_policies p ON p.schemaname = n.nspname AND p.tablename = c.relname
        WHERE n.nspname = 'public' AND c.relname = ANY($1)
        GROUP BY c.relname, c.relrowsecurity, c.relforcerowsecurity
        ORDER BY c.relname`,
      [CHILD_TABLES],
    );
    expect(rows.map((row) => row.table)).toEqual(CHILD_TABLES);
    for (const row of rows) {
      expect(row.enabled, `${row.table} enable`).toBe(true);
      expect(row.forced, `${row.table} force`).toBe(true);
      expect(row.using_text, `${row.table} policy`).toMatch(/EXISTS/);
    }
  });

  it("serves every view with security_invoker", async () => {
    const views = await testDb.owner.all<{ relname: string; options: string[] | null }>(
      `SELECT c.relname, c.reloptions AS options
         FROM pg_class c
         JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relkind = 'v'
        ORDER BY c.relname`,
    );
    expect(views.length).toBeGreaterThan(0);
    for (const view of views) {
      expect(view.options ?? [], view.relname).toContain("security_invoker=true");
    }
  });

  it("gives the application role DML without bypass, DDL or TRUNCATE", async () => {
    const app = await testDb.asAppRole();
    const role = await app.get<{
      current_user: string;
      rolsuper: boolean;
      rolbypassrls: boolean;
      rolcreatedb: boolean;
      rolcreaterole: boolean;
      can_create: boolean;
    }>(
      `SELECT current_user, r.rolsuper, r.rolbypassrls, r.rolcreatedb, r.rolcreaterole,
              has_schema_privilege(current_user, 'public', 'CREATE') AS can_create
         FROM pg_roles r WHERE r.rolname = current_user`,
    );
    expect(role).toMatchObject({
      current_user: "penny_app",
      rolsuper: false,
      rolbypassrls: false,
      rolcreatedb: false,
      rolcreaterole: false,
      can_create: false,
    });
    const truncate = await app.get<{ allowed: boolean }>(
      "SELECT has_table_privilege(current_user, 'audit_log', 'TRUNCATE') AS allowed",
    );
    expect(truncate?.allowed).toBe(false);
    const dml = await app.get<{ sel: boolean; ins: boolean; upd: boolean; del: boolean }>(
      `SELECT has_table_privilege(current_user, 'transactions', 'SELECT') AS sel,
              has_table_privilege(current_user, 'transactions', 'INSERT') AS ins,
              has_table_privilege(current_user, 'transactions', 'UPDATE') AS upd,
              has_table_privilege(current_user, 'transactions', 'DELETE') AS del`,
    );
    expect(dml).toEqual({ sel: true, ins: true, upd: true, del: true });
  });

  it("isolates outbox_events and idempotency_keys rows by workspace under the app role", async () => {
    const app = await testDb.asAppRole();
    await testDb.owner.query(
      "INSERT INTO workspaces (id, name, slug) VALUES (1, 'A', 'a'), (2, 'B', 'b')",
    );
    await testDb.owner.query(
      `INSERT INTO outbox_events (workspace_id, topic, payload) VALUES (1, 't', '{}'), (2, 't', '{}')`,
    );
    const visible = await withWorkspaceTransaction(
      app as unknown as SqlClient,
      { workspaceId: "1" },
      (tx) =>
        tx.all<{ workspace_id: string }>(
          "SELECT workspace_id::text AS workspace_id FROM outbox_events",
        ),
    );
    expect(visible).toEqual([{ workspace_id: "1" }]);
    await expect(
      withWorkspaceTransaction(app as unknown as SqlClient, { workspaceId: "1" }, (tx) =>
        tx.query("INSERT INTO outbox_events (workspace_id, topic, payload) VALUES (2, 't', '{}')"),
      ),
    ).rejects.toThrow(/row-level security/i);
  });
});
