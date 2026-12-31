import type Database from "better-sqlite3";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// L3: scheduled and maintenance jobs. They run unattended, so each handler must save a result on a
// normal run, on a shadow run and on a clean database, and the scheduler must be idempotent.
process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-handlers-"));
process.env.PENNY_BACKEND_V2 = "on";

let schedule: typeof import("@/server/jobs/schedule");
let registry: typeof import("@/server/jobs/registry");
let queue: typeof import("@/server/jobs/queue");
let db: Database.Database;
let testDb: import("./v3/helpers/postgres").TestDatabase;
let ws = 1;

beforeAll(async () => {
  const { createTestDatabase } = await import("./v3/helpers/postgres");
  testDb = await createTestDatabase("penny_jobs_handlers");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  db = (await import("@/server/db")).getDb();
  schedule = await import("@/server/jobs/schedule");
  registry = await import("@/server/jobs/registry");
  queue = await import("@/server/jobs/queue");
  const maintenance = await import("@/server/jobs/handlers/maintenance");
  maintenance.registerMaintenanceJobHandlers();
  const pip = await import("@/server/jobs/handlers/pip");
  pip.registerPipJobHandlers();
  const { createWorkspace } = await import("@/server/db/queries/workspaces");
  ws = createWorkspace("Handlers").id;
  await testDb.owner.query(
    "INSERT INTO workspaces (id, name, slug) VALUES ($1, 'Handlers', $2) ON CONFLICT (id) DO NOTHING",
    [ws, `handlers-${ws}`],
  );
});

afterAll(async () => {
  if (globalThis.__pennyBackendSchedule?.timer) {
    clearInterval(globalThis.__pennyBackendSchedule.timer);
    globalThis.__pennyBackendSchedule.timer = null;
  }
  const { closeV3Databases } = await import("@/server/v3/db");
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await testDb?.close();
  const { stopSharedPostgres } = await import("./v3/helpers/postgres");
  await stopSharedPostgres();
});

function context(type: string, payload: Record<string, unknown> = {}, shadow = false) {
  const saved: Record<string, unknown>[] = [];
  const emitted: string[] = [];
  return {
    saved,
    emitted,
    ctx: {
      job: {
        id: 1,
        type,
        workspace_id: ws,
        payload_json: JSON.stringify(payload),
        state_json: "{}",
        max_attempts: 3,
        shadow: shadow ? 1 : 0,
      },
      payload,
      state: {},
      shadow,
      signal: new AbortController().signal,
      saveState: (patch: Record<string, unknown>) => saved.push(patch),
      emit: (event: string) => emitted.push(event),
    } as never,
  };
}

describe("scheduler", () => {
  it("enqueues the enablement jobs once per workspace", async () => {
    await schedule.enqueueWorkspaceEnablement(ws);
    await schedule.enqueueWorkspaceEnablement(ws);
    const types = (
      await testDb.owner.all<{ type: string }>(
        "SELECT type FROM jobs WHERE workspace_id = $1 ORDER BY type",
        [ws],
      )
    ).map((row) => row.type);
    expect(types).toEqual(["integrity.check", "intelligence.refresh", "reclassify.workspace"]);
  });

  it("waits for a reasonable hour before the daily briefing and keeps the handler attempt cap", async () => {
    const previous = process.env.PENNY_PIP_V2;
    process.env.PENNY_PIP_V2 = "on";
    try {
      await testDb.owner.query("DELETE FROM jobs WHERE type = 'pip.briefing'");
      const count = async () => {
        const row = await testDb.owner.get<{ n: string }>(
          "SELECT COUNT(*)::text AS n FROM jobs WHERE type = 'pip.briefing' AND workspace_id = $1",
          [ws],
        );
        return Number(row?.n ?? 0);
      };

      await schedule.enqueueScheduledJobs(Date.parse("2026-12-02T05:00:00Z")); // 07:00 in Israel
      expect(await count()).toBe(0);

      await schedule.enqueueScheduledJobs(Date.parse("2026-12-02T06:00:00Z")); // 08:00 in Israel
      expect(await count()).toBe(1);
      const job = await testDb.owner.get<{ max_attempts: number }>(
        "SELECT max_attempts FROM jobs WHERE type = 'pip.briefing' AND workspace_id = $1",
        [ws],
      );
      expect(job?.max_attempts).toBe(3);
    } finally {
      if (previous === undefined) delete process.env.PENNY_PIP_V2;
      else process.env.PENNY_PIP_V2 = previous;
    }
  });

  it("starts one timer and is safe to call twice", () => {
    vi.spyOn(queue, "enqueueJob");
    schedule.initBackendSchedules();
    const timer = globalThis.__pennyBackendSchedule?.timer;
    schedule.initBackendSchedules();
    expect(globalThis.__pennyBackendSchedule?.timer).toBe(timer);
    expect(timer).not.toBeNull();
  });
});

describe("maintenance handlers", () => {
  it("runs backup.check and records the local and portable results", async () => {
    const handler = registry.getJobHandler("backup.check")!;
    const { ctx, saved } = context("backup.check");
    await handler.run(ctx);
    expect(saved[0]).toMatchObject({
      local: expect.any(String),
      portable: expect.any(String),
    });
  });

  it("runs integrity.check in normal and shadow mode", async () => {
    const handler = registry.getJobHandler("integrity.check")!;
    const normal = context("integrity.check", { workspaceId: ws });
    await handler.run(normal.ctx);
    expect(normal.saved[0]).toHaveProperty("report");

    const shadow = context("integrity.check", { workspaceId: ws }, true);
    await handler.run(shadow.ctx);
    expect(shadow.saved[0]).toHaveProperty("report");
    expect(shadow.emitted).toEqual([]);
  });

  it("runs repair.data in normal and shadow mode", async () => {
    const handler = registry.getJobHandler("repair.data")!;
    const normal = context("repair.data", { workspaceId: ws });
    await handler.run(normal.ctx);
    expect(normal.saved[0]).toHaveProperty("repaired");

    const shadow = context("repair.data", {}, true);
    await handler.run(shadow.ctx);
    expect(shadow.saved[0]).toHaveProperty("shadowReport");
  });

  it("runs maintenance.cleanup and reports every pruned bucket", async () => {
    const handler = registry.getJobHandler("maintenance.cleanup")!;
    const { ctx, saved } = context("maintenance.cleanup");
    await handler.run(ctx);
    expect(saved[0]).toMatchObject({
      pruned: expect.objectContaining({
        idempotency: expect.any(Number),
        locks: expect.any(Number),
        metrics: expect.any(Number),
        audit: expect.any(Number),
        jobs: expect.any(Number),
      }),
    });
  });
});
