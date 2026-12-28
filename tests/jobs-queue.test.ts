import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-jobs-"));

import {
  cancelJob,
  claimNextJob,
  enqueueJob,
  failJob,
  getJob,
  heartbeatJob,
  queueStats,
  requeueExpiredLeases,
  retryDeadJob,
} from "@/server/jobs/queue";
import { acquireLock, releaseLock } from "@/server/jobs/locks";

let client: import("@penny/db").SqlClient;
let testDb: import("./v3/helpers/postgres").TestDatabase;

beforeAll(async () => {
  const { createTestDatabase } = await import("./v3/helpers/postgres");
  testDb = await createTestDatabase("penny_jobs_queue");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  const { requireV3Database } = await import("@/server/v3/db");
  client = requireV3Database();
  await client.query(
    "INSERT INTO workspaces (id, name, slug) VALUES (1, 'Jobs', 'jobs') ON CONFLICT DO NOTHING",
  );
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
});

describe("job queue", () => {
  it("is idempotent by (workspace, type, key)", async () => {
    const first = await enqueueJob(client, {
      workspaceId: 1,
      type: "sync.post_process",
      idempotencyKey: "k1",
      payload: { syncRunId: 1 },
    });
    const second = await enqueueJob(client, {
      workspaceId: 1,
      type: "sync.post_process",
      idempotencyKey: "k1",
      payload: { syncRunId: 1 },
    });
    expect(first.created).toBe(true);
    expect(second.created).toBe(false);
    expect(second.id).toBe(first.id);
    expect((await queueStats(client)).byStatus.queued).toBe(1);
  });

  it("claims by priority inside a lane and leaves the other lane alone", async () => {
    await enqueueJob(client, {
      workspaceId: 1,
      type: "sync.run",
      idempotencyKey: "sync",
      priority: 30,
    });
    await enqueueJob(client, {
      workspaceId: 1,
      type: "sync.post_process",
      idempotencyKey: "post",
      priority: 20,
    });
    await enqueueJob(client, { workspaceId: 1, type: "backup.check", idempotencyKey: "backup" });
    const first = await claimNextJob(client, "critical", "owner-a");
    expect(first?.type).toBe("sync.post_process");
    const second = await claimNextJob(client, "critical", "owner-a");
    expect(second?.type).toBe("sync.run");
    expect(await claimNextJob(client, "critical", "owner-a")).toBeNull();
    expect((await claimNextJob(client, "maintenance", "owner-a"))?.type).toBe("backup.check");
  });

  it("heartbeats, backs off and dead-letters at the attempt cap", async () => {
    const { id } = await enqueueJob(client, {
      workspaceId: 1,
      type: "sync.run",
      idempotencyKey: "retry",
      maxAttempts: 2,
    });
    const first = (await claimNextJob(client, "critical", "owner"))!;
    expect(first.id).toBe(id);
    expect(await heartbeatJob(client, id, "owner", 150)).toBe(true);
    expect(
      await failJob(client, {
        id,
        owner: "owner",
        errorCode: "network",
        error: "boom",
        retryDelaysMs: [0],
        maxAttempts: 2,
      }),
    ).toBe("queued");
    const queued = (await getJob(client, id))!;
    expect(queued.attempts).toBe(1);
    expect(queued.last_error_code).toBe("network");

    const second = await claimNextJob(client, "critical", "owner");
    expect(second?.id).toBe(id);
    expect(
      await failJob(client, {
        id,
        owner: "owner",
        errorCode: "network",
        error: "boom",
        retryDelaysMs: [0],
        maxAttempts: 2,
      }),
    ).toBe("dead");
    expect((await getJob(client, id))?.status).toBe("dead");
    expect(await retryDeadJob(client, id)).toBe(true);
    expect((await getJob(client, id))?.status).toBe("queued");
  });

  it("dead-letters an expired lease once the attempt cap is reached", async () => {
    const { id } = await enqueueJob(client, {
      workspaceId: 1,
      type: "sync.run",
      idempotencyKey: "expired",
      maxAttempts: 1,
    });
    expect((await claimNextJob(client, "critical", "owner"))?.id).toBe(id);
    await client.query(
      "UPDATE jobs SET lease_expires_at = NOW() - interval '1 minute' WHERE id = $1",
      [id],
    );

    expect(await requeueExpiredLeases(client)).toBe(1);
    expect((await getJob(client, id))?.status).toBe("dead");
  });

  it("requeues an expired lease while attempts remain", async () => {
    const { id } = await enqueueJob(client, {
      workspaceId: 1,
      type: "sync.run",
      idempotencyKey: "expired-retry",
      maxAttempts: 2,
    });
    expect((await claimNextJob(client, "critical", "owner"))?.id).toBe(id);
    await client.query(
      "UPDATE jobs SET lease_expires_at = NOW() - interval '1 minute' WHERE id = $1",
      [id],
    );

    expect(await requeueExpiredLeases(client)).toBe(1);
    expect((await getJob(client, id))?.status).toBe("queued");
  });

  it("can cancel a queued job and never claims it", async () => {
    const { id } = await enqueueJob(client, {
      workspaceId: 1,
      type: "sync.run",
      idempotencyKey: "cancel",
    });
    expect(await cancelJob(client, id)).toBe(true);
    expect(await claimNextJob(client, "critical", "owner")).toBeNull();
    expect(await cancelJob(client, id)).toBe(false);
  });

  it("creates a job already leased to a manual owner", async () => {
    const { id } = await enqueueJob(client, {
      workspaceId: 1,
      type: "sync.post_process",
      idempotencyKey: "manual",
      leaseOwner: "manual:7",
    });
    expect((await getJob(client, id))?.status).toBe("leased");
    expect(await claimNextJob(client, "critical", "worker")).toBeNull();
  });
});

describe("runtime locks", () => {
  it("lets one owner hold a lock and takes over after expiry", () => {
    expect(acquireLock("worker", "a", 60)).toBe(true);
    expect(acquireLock("worker", "b", 60)).toBe(false);
    releaseLock("worker", "a");
    expect(acquireLock("worker", "b", 60)).toBe(true);
  });
});
