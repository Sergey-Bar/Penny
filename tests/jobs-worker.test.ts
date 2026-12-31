import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

// L1/L3: one worker pass. Unknown handlers, bad payloads, a thrown handler and a healthy run must
// all end in a recorded status, and a resumed attempt must see the state the previous attempt saved.
process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-worker-"));
process.env.PENNY_BACKEND_V2 = "on";

let worker: typeof import("@/server/jobs/worker");
let queue: typeof import("@/server/jobs/queue");
let registry: typeof import("@/server/jobs/registry");
let client: import("@penny/db").SqlClient;
let testDb: import("./v3/helpers/postgres").TestDatabase;
let ran: string[] = [];

beforeAll(async () => {
  const { createTestDatabase } = await import("./v3/helpers/postgres");
  testDb = await createTestDatabase("penny_jobs_worker");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  const { requireV3Database } = await import("@/server/v3/db");
  client = requireV3Database();
  worker = await import("@/server/jobs/worker");
  queue = await import("@/server/jobs/queue");
  registry = await import("@/server/jobs/registry");
});

afterAll(async () => {
  const { closeV3Databases } = await import("@/server/v3/db");
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await testDb?.close();
  const { stopSharedPostgres } = await import("./v3/helpers/postgres");
  await stopSharedPostgres();
});

beforeEach(async () => {
  await client.query("DELETE FROM job_attempts");
  await client.query("DELETE FROM jobs");
  ran = [];
});

function handler(type: string, run: (ctx: never) => Promise<void>) {
  registry.registerJobHandler(type, {
    lane: "critical",
    priority: 50,
    run: run as never,
  });
}

async function runOne(type: string, payload: Record<string, unknown> = {}) {
  const { id } = await queue.enqueueJob(client, { type, payload });
  return { id, job: await worker.executeLeasedJob(id, "test-owner") };
}

describe("executeLeasedJob", () => {
  it("runs a registered handler, saves its state and marks it succeeded", async () => {
    handler("test.ok", async (ctx: never) => {
      const c = ctx as unknown as {
        saveState: (patch: Record<string, unknown>) => void;
        emit: (event: string, data: Record<string, unknown>) => void;
        state: Record<string, unknown>;
      };
      ran.push("ok");
      c.saveState({ step: 1 });
      c.emit("progress", { step: 1 });
    });

    const { id, job } = await runOne("test.ok");
    expect(ran).toEqual(["ok"]);
    expect(job?.status).toBe("succeeded");
    expect(JSON.parse(job!.state_json)).toEqual({ step: 1 });
    expect((await queue.getJob(client, id))?.status).toBe("succeeded");
  });

  it("fails a thrown handler and keeps it retryable", async () => {
    handler("test.fail", async () => {
      throw new Error("boom");
    });

    const { job } = await runOne("test.fail");
    expect(job?.status).toBe("queued");
    expect(job?.last_error_code).toBeTruthy();
  });

  it("kills a bad payload without retrying", async () => {
    handler("test.schema", async () => {
      ran.push("should-not-run");
    });
    registry.registerJobHandler("test.schema", {
      lane: "critical",
      priority: 50,
      payloadSchema: { safeParse: () => ({ success: false, error: { message: "bad" } }) },
      run: async () => {
        ran.push("should-not-run");
      },
    });

    const { job } = await runOne("test.schema", { nope: true });
    expect(job?.status).toBe("dead");
    expect(job?.last_error_code).toBe("bad_payload");
    expect(ran).toEqual([]);
  });

  it("kills an unknown job type", async () => {
    const { job } = await runOne("test.unknown");
    expect(job?.status).toBe("dead");
    expect(job?.last_error_code).toBe("unknown_type");
  });

  it("kills a no-retry error and writes a dead-letter audit row", async () => {
    handler("test.no-retry", async () => {
      throw Object.assign(new Error("auth expired"), { code: "auth", noRetry: true });
    });
    const { id, job } = await runOne("test.no-retry");
    expect(job?.status).toBe("dead");
    expect(job?.last_error_code).toBe("auth");
    const row = await client.get<{ actor: string; action: string }>(
      `SELECT actor, action FROM audit_log WHERE entity_id = $1 ORDER BY id DESC LIMIT 1`,
      [String(id)],
    );
    expect(row).toEqual({ actor: "worker", action: "job.dead" });
  });

  it("passes the state saved by a previous attempt back to the handler", async () => {
    handler("test.resume", async (ctx: never) => {
      const c = ctx as unknown as {
        state: Record<string, unknown>;
        saveState: (patch: Record<string, unknown>) => void;
      };
      expect(c.state).toEqual({ step: 1 });
      c.saveState({ step: 2 });
    });
    const { id } = await queue.enqueueJob(client, { type: "test.resume" });
    await client.query("UPDATE jobs SET state_json = $1 WHERE id = $2", ['{"step":1}', id]);
    const job = await worker.executeLeasedJob(id, "test-owner");
    expect(JSON.parse(job!.state_json)).toEqual({ step: 2 });
  });

  it("returns null for a missing job and does not run a second pass on a leased job", async () => {
    expect(await worker.executeLeasedJob(999_999, "test-owner")).toBeNull();

    handler("test.leased", async () => {
      ran.push("leased");
    });
    const { id } = await queue.enqueueJob(client, { type: "test.leased" });
    await queue.claimSpecificJob(client, id, "worker-elsewhere", 300);
    await queue.completeJob(client, id, "worker-elsewhere");
    const job = await worker.executeLeasedJob(id, "test-owner");
    expect(job?.status).toBe("succeeded");
    expect(ran).toEqual([]);
  });
});

describe("runLaneOnce and workerStatus", () => {
  it("runs one queued job in a lane", async () => {
    handler("test.lane", async () => {
      ran.push("lane");
    });
    await queue.enqueueJob(client, { type: "test.lane", lane: "maintenance" });

    await worker.runLaneOnce("maintenance");
    expect(ran).toEqual(["lane"]);
    expect((await queue.queueStats(client)).byStatus.succeeded).toBe(1);
  });

  it("reports standby before the worker starts and off when the backend is off", async () => {
    expect(worker.workerStatus().mode).toBe("standby");

    process.env.PENNY_BACKEND_V2 = "off";
    try {
      expect(worker.workerStatus().mode).toBe("off");
    } finally {
      process.env.PENNY_BACKEND_V2 = "on";
    }
  });
});
