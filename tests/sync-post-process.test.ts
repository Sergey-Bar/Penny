import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getDb } from "@/server/db";
import { completeSyncRun, createSyncRun } from "@/server/db/queries/sync-runs";
import { setWorkspaceSetting } from "@/server/db/queries/settings";
import { saveSyncTransactions } from "@/server/db/queries/transactions";
import { registerAllJobHandlers } from "@/server/jobs/handlers";
import { runLaneOnce } from "@/server/jobs/worker";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

let testDb: TestDatabase;

async function reset() {
  const db = getDb();
  db.prepare("DELETE FROM transaction_allocations").run();
  db.prepare("DELETE FROM flow_matches").run();
  db.prepare("DELETE FROM transactions").run();
  db.prepare("DELETE FROM bank_credentials").run();
  db.prepare("DELETE FROM sync_runs").run();
  db.prepare("DELETE FROM jobs").run();
  db.prepare("DELETE FROM job_attempts").run();
  db.prepare("DELETE FROM runtime_locks").run();
  db.prepare("DELETE FROM workspace_settings WHERE key = 'backend_v2'").run();
  await testDb.owner.query("DELETE FROM flow_matches");
  await testDb.owner.query("DELETE FROM transactions");
  await testDb.owner.query("DELETE FROM sync_runs");
  await testDb.owner.query("DELETE FROM jobs");
  await testDb.owner.query("DELETE FROM runtime_locks");
}

function credential(): number {
  return Number(
    getDb()
      .prepare(
        `INSERT INTO bank_credentials (workspace_id, provider, label, credentials_encrypted, iv, auth_tag)
         VALUES (1, 'leumi', 'Leumi', X'00', X'00', X'00')`,
      )
      .run().lastInsertRowid,
  );
}

async function seedPostgresRun(id: number): Promise<void> {
  await testDb.owner.query(
    `INSERT INTO sync_runs
       (id, workspace_id, provider, started_at, completed_at, status, scrape_from_date,
        post_processing_status)
     VALUES ($1, 1, 'leumi', '2026-01-01', '2026-01-01', 'completed', '2026-01-01', 'pending')`,
    [id],
  );
}

async function postgresRunStatus(id: number): Promise<string | null> {
  const row = await testDb.owner.get<{ status: string | null }>(
    "SELECT post_processing_status AS status FROM sync_runs WHERE id = $1",
    [id],
  );
  return row?.status ?? null;
}

const row = {
  accountNumber: "123",
  date: "2026-01-01",
  processedDate: "2026-01-01",
  originalAmount: -10,
  originalCurrency: "ILS",
  chargedAmount: -10,
  description: "Spotify",
  type: "normal" as const,
  status: "completed" as const,
};

beforeAll(async () => {
  testDb = await createTestDatabase("penny_post_process_jobs");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await testDb.owner.query(
    "INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home') ON CONFLICT (id) DO NOTHING",
  );
});

afterAll(async () => {
  delete process.env.PENNY_DATABASE_URL;
  await closeV3Databases();
  await testDb?.close();
  await stopSharedPostgres();
});

beforeEach(reset);

describe("durable sync post-processing", () => {
  it("enqueues post_process atomically with the save and the worker completes it", async () => {
    const cred = credential();
    const syncRunId = createSyncRun(1, "leumi", cred, "2026-01-01");
    await seedPostgresRun(syncRunId);
    const saved = await saveSyncTransactions(1, [row], "leumi", cred, syncRunId, ["123"], {
      enabled: true,
      shadow: false,
    });
    setWorkspaceSetting(1, "backend_v2", "on");
    completeSyncRun(syncRunId, saved.added, saved.updated, "pending");
    expect(saved.added).toBe(1);
    setWorkspaceSetting(1, "backend_v2", "shadow");
    completeSyncRun(syncRunId, saved.added, saved.updated, "pending");
    expect(saved.postProcessJobId).toBeGreaterThan(0);
    expect(await postgresRunStatus(syncRunId)).toBe("pending");

    registerAllJobHandlers();
    await runLaneOnce("critical");

    expect(await postgresRunStatus(syncRunId)).toBe("completed");
    const job = await testDb.owner.get<{ status: string }>(
      "SELECT status FROM jobs WHERE id = $1",
      [saved.postProcessJobId],
    );
    expect(job?.status).toBe("succeeded");
  });

  it("records shadow predictions without applying child jobs", async () => {
    const cred = credential();
    const syncRunId = createSyncRun(1, "leumi", cred, "2026-01-01");
    await seedPostgresRun(syncRunId);
    const saved = await saveSyncTransactions(1, [row], "leumi", cred, syncRunId, ["123"], {
      enabled: true,
      shadow: true,
    });
    setWorkspaceSetting(1, "backend_v2", "shadow");
    completeSyncRun(syncRunId, saved.added, saved.updated, "pending");
    expect(saved.postProcessJobId).toBeGreaterThan(0);
    registerAllJobHandlers();
    await runLaneOnce("critical");
    const job = await testDb.owner.get<{ shadow: number; status: string }>(
      "SELECT shadow::int AS shadow, status FROM jobs WHERE id = $1",
      [saved.postProcessJobId],
    );
    expect(job).toEqual({ shadow: 1, status: "succeeded" });
    const audit = await testDb.owner.get<{ n: string }>(
      "SELECT COUNT(*)::text AS n FROM audit_log WHERE action = 'sync.post_process.shadow'",
    );
    expect(Number(audit!.n)).toBe(1);
  });
});
