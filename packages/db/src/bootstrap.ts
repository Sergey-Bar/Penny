import crypto from "node:crypto";
import type { SqlClient } from "./client";

export interface BootstrapOptions {
  role?: string;
  /** Lets the role log in with this password; without it the role stays NOLOGIN. */
  password?: string;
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
  if (options.password !== undefined) {
    await client.query(
      `ALTER ROLE ${role} LOGIN PASSWORD '${options.password.replace(/'/g, "''")}'`,
    );
  }
}

/**
 * When the app is connected as a superuser (the desktop's embedded cluster), RLS does not apply to
 * it. This creates the limited role with a fresh password and returns a URL for it, so the app's
 * queries run under RLS. Returns null when the connection is already a non-superuser, as on a
 * server install that connects as penny_app itself. Run after migrations, on every start: the
 * password changes each time, so nothing has to store it.
 */
export async function enableAppRole(owner: SqlClient, ownerUrl: string): Promise<string | null> {
  const row = await owner.get<{ superuser: boolean }>(
    "SELECT rolsuper AS superuser FROM pg_roles WHERE rolname = current_user",
  );
  if (!row?.superuser) return null;
  const password = crypto.randomBytes(24).toString("hex");
  await bootstrapAppRole(owner, { password });
  const url = new URL(ownerUrl);
  url.username = "penny_app";
  url.password = password;
  return url.toString();
}

async function currentDatabase(client: SqlClient): Promise<string> {
  const row = await client.get<{ name: string }>("SELECT current_database() AS name");
  if (!row) throw new Error("[db] could not read the current database name");
  return row.name;
}

function quoteLiteral(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}
