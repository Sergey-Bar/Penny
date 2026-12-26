import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { closeV3Databases } from "@/server/v3/db";
import { runPostProcess } from "@/server/sync/post-process";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

let testDb: TestDatabase;
let credentialId = 0;

async function reset() {
  await testDb.owner.query("DELETE FROM jobs");
  await testDb.owner.query("DELETE FROM goal_links");
  await testDb.owner.query("DELETE FROM flow_matches");
  await testDb.owner.query("DELETE FROM transactions");
  await testDb.owner.query("DELETE FROM excluded_merchants");
  await testDb.owner.query("DELETE FROM sync_runs");
  await testDb.owner.query("DELETE FROM bank_credentials");
  await testDb.owner.query("DELETE FROM settings WHERE key = 'ai_provider'");
  const row = await testDb.owner.get<{ id: string }>(
    `INSERT INTO bank_credentials (workspace_id, provider, label, credentials_encrypted, iv, auth_tag)
     VALUES (1, 'leumi', 'Leumi', $1, $2, $3) RETURNING id::text AS id`,
    [Buffer.from([0]), Buffer.from([0]), Buffer.from([0])],
  );
  credentialId = Number(row!.id);
}

async function createSyncRun(): Promise<number> {
  const row = await testDb.owner.get<{ id: string }>(
    `INSERT INTO sync_runs
       (workspace_id, provider, credential_id, started_at, completed_at, status, scrape_from_date)
     VALUES (1, 'leumi', $1, now(), now(), 'running', '2026-01-01')
     RETURNING id::text AS id`,
    [credentialId],
  );
  return Number(row!.id);
}

async function runStatus(runId: number): Promise<string | null> {
  const row = await testDb.owner.get<{ status: string | null }>(
    "SELECT post_processing_status AS status FROM sync_runs WHERE id = $1",
    [runId],
  );
  return row?.status ?? null;
}

async function uncategorizedTransaction(): Promise<number> {
  const run = await createSyncRun();
  await testDb.owner.query(
    `INSERT INTO transactions
       (workspace_id, account_number, date, processed_date, original_amount, original_currency,
        charged_amount, charged_currency, description, type, status, provider, sync_run_id, dedup_hash, kind)
     VALUES (1, '123', '2026-01-01', '2026-01-01', -50, 'ILS', -50, 'ILS', 'Mystery Shop',
       'normal', 'completed', 'leumi', $1, 'post-edge', 'expense')`,
    [run],
  );
  return run;
}

function context(syncRunId: number | null, shadow = false, state: Record<string, unknown> = {}) {
  const events: { event: string; data: Record<string, unknown> }[] = [];
  return {
    events,
    ctx: {
      workspaceId: 1,
      syncRunId,
      shadow,
      state,
      saveState: (patch: Record<string, unknown>) => Object.assign(state, patch),
      emit: (event: string, data: Record<string, unknown>) => events.push({ event, data }),
    },
  };
}

beforeAll(async () => {
  testDb = await createTestDatabase("penny_post_process");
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

describe("post-process checkpoints", () => {
  it("runs every step once and completes the sync run", async () => {
    const runId = await createSyncRun();
    const { ctx, events } = context(runId);
    const result = await runPostProcess(ctx);
    expect(result.stepsDone).toEqual([
      "merchant-rules",
      "rules",
      "flow-pairing",
      "local-categorization",
      "goal-rules",
    ]);
    expect(await runStatus(runId)).toBe("completed");
    expect(events.filter((event) => event.data.done === false)).toHaveLength(5);
  });

  it("skips steps already in state", async () => {
    const runId = await createSyncRun();
    const { ctx, events } = context(runId, false, {
      stepsDone: ["merchant-rules", "rules"],
      counts: { rules: 2 },
    });
    const result = await runPostProcess(ctx);
    expect(result.counts.rules).toBe(2);
    expect(events).toHaveLength(6);
  });

  it("marks the run failed when a step throws", async () => {
    const runId = await createSyncRun();
    await testDb.owner.query("ALTER TABLE transactions RENAME TO transactions_offline");
    try {
      const { ctx } = context(runId);
      await expect(runPostProcess(ctx)).rejects.toThrow();
      expect(await runStatus(runId)).toBe("failed");
    } finally {
      await testDb.owner.query("ALTER TABLE transactions_offline RENAME TO transactions");
    }
  });

  it("records shadow predictions without marking the run", async () => {
    const runId = await createSyncRun();
    await testDb.owner.query(
      "UPDATE sync_runs SET post_processing_status = 'pending' WHERE id = $1",
      [runId],
    );
    const { ctx } = context(runId, true);
    await runPostProcess(ctx);
    expect(await runStatus(runId)).toBe("pending");
    const audit = await testDb.owner.get<{ n: string }>(
      `SELECT COUNT(*)::text AS n FROM audit_log
        WHERE action = 'sync.post_process.shadow' AND entity_id = $1`,
      [String(runId)],
    );
    expect(Number(audit!.n)).toBe(1);
  });
});

describe("post-process children and edge cases", () => {
  it("enqueues AI and intelligence children when unresolved rows exist", async () => {
    await testDb.owner.query(
      `INSERT INTO settings (key, value) VALUES ('ai_provider', 'ollama')
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
    );
    const runId = await uncategorizedTransaction();
    const { ctx } = context(runId);
    await runPostProcess(ctx);
    const rows = await testDb.owner.all<{ type: string }>("SELECT type FROM jobs ORDER BY type");
    const types = rows.map((row) => row.type);
    expect(types).toContain("ai.categorize");
    expect(types).toContain("intelligence.refresh");
  });

  it("tolerates a failed shadow audit and a null run id", async () => {
    await testDb.owner.query("ALTER TABLE audit_log RENAME TO audit_log_offline");
    try {
      const { ctx } = context(null, true);
      await expect(runPostProcess(ctx)).resolves.toBeDefined();
    } finally {
      await testDb.owner.query("ALTER TABLE audit_log_offline RENAME TO audit_log");
    }
  });

  it("runs every step without a sync run", async () => {
    const { ctx } = context(null);
    const result = await runPostProcess(ctx);
    expect(result.stepsDone).toHaveLength(5);
  });
});
