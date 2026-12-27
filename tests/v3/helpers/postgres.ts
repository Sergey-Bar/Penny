import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import pg from "pg";
import {
  createPgClient,
  defaultMigrationsDir,
  enableAppRole,
  runPostgresMigrations,
  type SqlClient,
} from "../../../packages/db/src";
import { dropDatabase, startTestPostgres, type TestPostgres } from "../pg-container";

let shared: TestPostgres | null = null;
let stopping: Promise<void> | null = null;

/**
 * Starts PostgreSQL 17 once per test file. Unlike the older suites this fails (never skips) when
 * neither PENNY_TEST_PG_URL nor Docker is available, so a green run proves the database ran.
 */
export async function requirePostgres(): Promise<TestPostgres> {
  if (shared) return shared;
  shared = await startTestPostgres();
  return shared;
}

export async function stopSharedPostgres(): Promise<void> {
  const running = shared;
  shared = null;
  stopping = running ? running.stop() : Promise.resolve();
  await stopping;
  stopping = null;
}

export interface TestDatabase {
  name: string;
  url: string;
  adminUrl: string;
  owner: SqlClient;
  /** Starts as the limited penny_app role and returns its client. */
  asAppRole: () => Promise<SqlClient>;
  close: () => Promise<void>;
}

let counter = 0;

function templateName(): string {
  const dir = defaultMigrationsDir();
  const hash = crypto.createHash("sha1");
  for (const file of fs
    .readdirSync(dir)
    .filter((name) => name.endsWith(".sql"))
    .sort()) {
    hash.update(file);
    hash.update(fs.readFileSync(path.join(dir, file)));
  }
  return `penny_template_${hash.digest("hex").slice(0, 10)}`;
}

function urlForDatabase(adminUrl: string, name: string): string {
  const parsed = new URL(adminUrl);
  parsed.pathname = `/${name}`;
  return parsed.toString();
}

const templates = new Map<string, string>();

async function ensureTemplate(adminUrl: string): Promise<string> {
  const name = templateName();
  const cached = templates.get(adminUrl);
  if (cached === name) return name;
  const admin = new pg.Client({ connectionString: adminUrl });
  await admin.connect();
  try {
    await admin.query("SELECT pg_advisory_lock($1)", [724_031_099]);
    const existing = await admin.query("SELECT 1 FROM pg_database WHERE datname = $1", [name]);
    if (existing.rowCount === 0) {
      await admin.query(`CREATE DATABASE "${name}"`);
      const client = createPgClient({ connectionString: urlForDatabase(adminUrl, name), max: 2 });
      try {
        await runPostgresMigrations(client);
      } finally {
        await client.close();
      }
    }
    await admin.query("SELECT pg_advisory_unlock($1)", [724_031_099]);
  } finally {
    await admin.end();
  }
  templates.set(adminUrl, name);
  return name;
}

async function cloneTemplate(adminUrl: string, name: string, template: string): Promise<void> {
  const admin = new pg.Client({ connectionString: adminUrl });
  await admin.connect();
  try {
    await admin.query(`CREATE DATABASE "${name}" TEMPLATE "${template}"`);
  } finally {
    await admin.end();
  }
}

/** Creates a fresh migrated database for one suite or test. */
export async function createTestDatabase(prefix = "penny_v3"): Promise<TestDatabase> {
  const postgres = await requirePostgres();
  const safe = prefix
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "_")
    .slice(0, 32);
  counter += 1;
  const name = `${safe}_${process.pid}_${Date.now()}_${counter}`;
  const template = await ensureTemplate(postgres.adminUrl);
  await cloneTemplate(postgres.adminUrl, name, template);
  const url = urlForDatabase(postgres.adminUrl, name);
  const owner = createPgClient({ connectionString: url, max: 6 });
  let app: SqlClient | null = null;
  return {
    name,
    url,
    adminUrl: postgres.adminUrl,
    owner,
    async asAppRole() {
      if (!app) {
        const appUrl = await enableAppRole(owner, url);
        app = createPgClient({ connectionString: appUrl ?? url, max: 4 });
      }
      return app;
    },
    async close() {
      await app?.close();
      await owner.close();
      await dropDatabase(postgres.adminUrl, name);
    },
  };
}
