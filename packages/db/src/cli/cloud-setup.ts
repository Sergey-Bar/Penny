#!/usr/bin/env tsx
/**
 * Idempotent one-time cloud setup. Runs with a direct owner URL from the shell only; the Vercel
 * web runtime never receives owner credentials. No secret is accepted in argv.
 *
 *   PENNY_OWNER_DATABASE_URL="postgresql://owner:...@ep-xxx.region.aws.neon.tech/penny" npm run cloud:setup
 */
import readline from "node:readline";
import {
  bootstrapAppRole,
  createPgClient,
  createPlatformUser,
  ensureWorkspace,
  runPostgresMigrations,
} from "../index";
import type { SqlClient } from "../runtime/types";

function maskUrl(raw: string): string {
  try {
    const url = new URL(raw);
    if (url.password) url.password = "****";
    return url.toString();
  } catch {
    return "postgresql://****";
  }
}

function pooledUrl(ownerUrl: URL, appPassword: string): URL {
  const pooled = new URL(ownerUrl.toString());
  pooled.username = "penny_app";
  pooled.password = appPassword;
  if (!pooled.hostname.includes("-pooler")) {
    const [first, ...rest] = pooled.hostname.split(".");
    pooled.hostname = [`${first}-pooler`, ...rest].join(".");
  }
  pooled.searchParams.set("sslmode", "verify-full");
  return pooled;
}

function validateOwnerUrl(raw: string | undefined): URL {
  if (!raw) {
    throw Object.assign(
      new Error("PENNY_OWNER_DATABASE_URL is required (direct owner URL, no pooler)"),
      {
        code: "owner_url_missing",
      },
    );
  }
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw Object.assign(new Error("PENNY_OWNER_DATABASE_URL is not a valid URL"), {
      code: "owner_url_invalid",
    });
  }
  if (url.protocol !== "postgres:" && url.protocol !== "postgresql:") {
    throw Object.assign(new Error("PENNY_OWNER_DATABASE_URL must be a PostgreSQL URL"), {
      code: "owner_url_invalid",
    });
  }
  if (url.hostname.includes("-pooler")) {
    throw Object.assign(new Error("Use the direct (non-pooler) Neon URL for setup"), {
      code: "owner_url_pooled",
    });
  }
  if ((url.username || "").toLowerCase() === "penny_app") {
    throw Object.assign(new Error("Setup needs the owner URL, not penny_app"), {
      code: "owner_url_not_owner",
    });
  }
  return url;
}

function question(query: string, envValue?: string): Promise<string> {
  if (envValue !== undefined) return Promise.resolve(envValue);
  if (!process.stdin.isTTY) {
    return new Promise((resolve) => {
      const rl = readline.createInterface({ input: process.stdin, terminal: false });
      rl.once("line", (line) => {
        rl.close();
        resolve(line);
      });
    });
  }
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(query, (answer) => {
      rl.close();
      resolve(answer);
    });
  });
}

function validatePassword(label: string, value: string): string {
  if (value.length < 12 || value.length > 200) {
    throw Object.assign(new Error(`${label} must be 12-200 characters`), {
      code: "weak_password",
    });
  }
  return value;
}

async function main(): Promise<void> {
  if (process.argv.includes("--help")) {
    console.log(
      "usage: PENNY_OWNER_DATABASE_URL=<direct owner url> npm run cloud:setup\n" +
        "Prompts for penny_app and first admin credentials (or reads PENNY_CLOUD_*_PASSWORD env).\n" +
        "Applies migrations, creates penny_app, seeds the household and first admin. Idempotent.",
    );
    return;
  }
  const ownerUrl = validateOwnerUrl(process.env.PENNY_OWNER_DATABASE_URL);
  const appPassword = validatePassword(
    "penny_app password",
    await question("penny_app password (12+ chars): ", process.env.PENNY_CLOUD_APP_PASSWORD),
  );
  const adminName =
    (await question("Admin display name: ", process.env.PENNY_CLOUD_ADMIN_NAME)).trim() || "Owner";
  const adminUsername =
    (await question("Admin username: ", process.env.PENNY_CLOUD_ADMIN_USERNAME))
      .trim()
      .toLowerCase() || "owner";
  const adminPassword = validatePassword(
    "Admin password",
    await question("Admin password (12+ chars): ", process.env.PENNY_CLOUD_ADMIN_PASSWORD),
  );
  const workspaceName = process.env.PENNY_WORKSPACE_NAME ?? "Home";
  const workspaceSlug = process.env.PENNY_WORKSPACE_SLUG ?? "home";

  const owner = createPgClient({
    connectionString: ownerUrl.toString(),
    max: 2,
    applicationName: "penny-cloud-setup",
  });
  let app: SqlClient | null = null;
  try {
    const migrations = await runPostgresMigrations(owner);
    await bootstrapAppRole(owner, { password: appPassword });
    const workspace = await ensureWorkspace(owner, {
      name: workspaceName,
      slug: workspaceSlug,
      profileName: adminName,
    });
    const existingAdmin = await owner.get<{ id: string }>(
      "SELECT id::text AS id FROM app_users WHERE username = $1",
      [adminUsername],
    );
    let adminId: number;
    if (existingAdmin) {
      adminId = Number(existingAdmin.id);
    } else {
      adminId = await createPlatformUser(owner, {
        name: adminName,
        username: adminUsername,
        password: adminPassword,
        admin: true,
      });
    }
    const role = await owner.get<{ rolsuper: boolean; rolbypassrls: boolean; can_create: boolean }>(
      `SELECT r.rolsuper, r.rolbypassrls,
              has_schema_privilege('penny_app', 'public', 'CREATE') AS can_create
         FROM pg_roles r WHERE r.rolname = 'penny_app'`,
    );
    if (!role || role.rolsuper || role.rolbypassrls || role.can_create) {
      throw Object.assign(new Error("penny_app role is not limited; refusing to finish"), {
        code: "role_unsafe",
      });
    }
    const rls = await owner.get<{ enabled: number; forced: number }>(
      `SELECT count(*) FILTER (WHERE c.relrowsecurity)::int AS enabled,
              count(*) FILTER (WHERE c.relforcerowsecurity)::int AS forced
         FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relkind = 'r'
          AND c.relname IN ('workspace_files', 'workspace_upload_sessions')`,
    );
    if (rls?.enabled !== 2 || rls?.forced !== 2) {
      throw Object.assign(new Error("Storage RLS is not enabled/forced"), {
        code: "rls_not_enabled",
      });
    }

    const appUrl = pooledUrl(ownerUrl, appPassword);
    app = createPgClient({
      connectionString: appUrl.toString(),
      max: 1,
      applicationName: "penny-cloud-setup-verify",
      ssl: true,
    });
    const probe = await app.get<{ user: string; tables: string | null }>(
      "SELECT current_user AS user, to_regclass('public.workspace_files')::text AS tables",
    );
    if (probe?.user !== "penny_app" || !probe.tables) {
      throw Object.assign(new Error("penny_app connectivity check failed"), {
        code: "app_connection_failed",
      });
    }

    console.log(
      JSON.stringify(
        {
          ok: true,
          migrationsApplied: migrations.applied.length,
          migrationsSkipped: migrations.skipped.length,
          workspaceId: workspace.workspaceId,
          adminId,
          adminUsername,
          role: "penny_app",
          roleLimited: true,
          rlsStorageEnabled: true,
          env: {
            PENNY_PROFILE: "cloud",
            PENNY_DATABASE_APP_URL: maskUrl(appUrl.toString()),
            PENNY_DATA_KEY: "<generate 32 random bytes: openssl rand -base64 32>",
            PENNY_CRON_SECRET: "<generate: openssl rand -hex 32>",
            PENNY_ALLOWED_HOSTS: "<optional extra hosts, comma separated>",
          },
          note: "Paste the real pooled URL, data key and cron secret into Vercel Production env; never add the owner URL.",
        },
        null,
        2,
      ),
    );
  } finally {
    await app?.close();
    await owner.close();
  }
}

main().catch((error: unknown) => {
  const code = (error as { code?: string }).code;
  console.error(
    `cloud:setup failed${code ? ` [${code}]` : ""}: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
});
