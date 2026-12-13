import type { SqlClient } from "./client";

export interface BootstrapOptions {
  role?: string;
}

/**
 * Creates the non-superuser application role and grants only the DML it needs. Run once as an
 * administrator after the schema migrations. The role never owns the schema, cannot bypass RLS and
 * has no CREATEDB/CREATEROLE.
 */
export async function bootstrapAppRole(
  client: SqlClient,
  options: BootstrapOptions = {},
): Promise<void> {
  const role = options.role ?? "penny_app";
  if (!/^[a-z_][a-z0-9_]*$/.test(role)) throw new Error(`[db] invalid role name: ${role}`);
  await client.query(`
    DO $$
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${role}') THEN
        CREATE ROLE ${role} NOLOGIN;
      END IF;
    END
    $$;
  `);
  await client.query(
    `ALTER ROLE ${role} NOBYPASSRLS NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE`,
  );
  await client.query(
    `GRANT CONNECT ON DATABASE ${quoteLiteral(await currentDatabase(client))} TO ${role}`,
  );
  await client.query(`GRANT USAGE ON SCHEMA public TO ${role}`);
  await client.query(
    `GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${role}`,
  );
  await client.query(`GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ${role}`);
  await client.query(
    `ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ${role}`,
  );
  await client.query(
    `ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO ${role}`,
  );
  await client.query(`ALTER ROLE ${role} SET search_path = public`);
}

async function currentDatabase(client: SqlClient): Promise<string> {
  const row = await client.get<{ name: string }>("SELECT current_database() AS name");
  if (!row) throw new Error("[db] could not read the current database name");
  return row.name;
}

function quoteLiteral(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}
