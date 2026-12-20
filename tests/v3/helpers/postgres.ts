import {
  createPgClient,
  enableAppRole,
  runPostgresMigrations,
  type SqlClient,
} from "../../../packages/db/src";
import {
  createDatabase,
  dropDatabase,
  startTestPostgres,
  type TestPostgres,
} from "../pg-container";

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

/** Creates a fresh migrated database for one suite or test. */
export async function createTestDatabase(prefix = "penny_v3"): Promise<TestDatabase> {
  const postgres = await requirePostgres();
  const safe = prefix
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "_")
    .slice(0, 32);
  counter += 1;
  const name = `${safe}_${process.pid}_${Date.now()}_${counter}`;
  const url = await createDatabase(postgres.adminUrl, name);
  const owner = createPgClient({ connectionString: url, max: 6 });
  await runPostgresMigrations(owner);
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
