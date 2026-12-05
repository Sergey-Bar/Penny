import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { JobHandler, JobRow } from "@/server/jobs/types";

const mocks = vi.hoisted(() => ({
  logEvent: vi.fn(),
  logError: vi.fn(),
  redactError: vi.fn(),
  isBackendActive: vi.fn(),
  recordJobMetric: vi.fn(),
  getDb: vi.fn(),
  claimNextJob: vi.fn(),
  claimSpecificJob: vi.fn(),
  completeJob: vi.fn(),
  failJob: vi.fn(),
  getJob: vi.fn(),
  heartbeatJob: vi.fn(),
  reconcileOrphanAttempts: vi.fn(),
  releaseJobLease: vi.fn(),
  requeueExpiredLeases: vi.fn(),
  saveJobState: vi.fn(),
  acquireLock: vi.fn(),
  heartbeatLock: vi.fn(),
  releaseLock: vi.fn(),
  getJobHandler: vi.fn(),
}));

vi.mock("@/server/lib/log", () => ({ logEvent: mocks.logEvent, logError: mocks.logError }));
vi.mock("@/server/lib/redact", () => ({ redactError: mocks.redactError }));
vi.mock("@/server/lib/backend-mode", () => ({ isBackendActive: mocks.isBackendActive }));
vi.mock("@/server/observability/metrics", () => ({ recordJobMetric: mocks.recordJobMetric }));
vi.mock("@/server/db", () => ({ getDb: mocks.getDb }));
vi.mock("@/server/jobs/queue", () => ({
  claimNextJob: mocks.claimNextJob,
  claimSpecificJob: mocks.claimSpecificJob,
  completeJob: mocks.completeJob,
  failJob: mocks.failJob,
  getJob: mocks.getJob,
  heartbeatJob: mocks.heartbeatJob,
  reconcileOrphanAttempts: mocks.reconcileOrphanAttempts,
  releaseJobLease: mocks.releaseJobLease,
  requeueExpiredLeases: mocks.requeueExpiredLeases,
  saveJobState: mocks.saveJobState,
}));
vi.mock("@/server/jobs/locks", () => ({
  acquireLock: mocks.acquireLock,
  heartbeatLock: mocks.heartbeatLock,
  releaseLock: mocks.releaseLock,
}));
vi.mock("@/server/jobs/registry", () => ({ getJobHandler: mocks.getJobHandler }));

import * as worker from "@/server/jobs/worker";

function resetMocks(): void {
  for (const value of Object.values(mocks)) {
    (value as { mockReset?: () => void }).mockReset?.();
  }
}

function job(overrides: Partial<JobRow> = {}): JobRow {
  return {
    id: 1,
    workspace_id: 1,
    type: "test",
    lane: "critical",
    idempotency_key: null,
    payload_version: 1,
    payload_json: "{}",
    state_json: "{}",
    status: "leased",
    priority: 50,
    run_after: "2026-12-05 00:00:00",
    attempts: 1,
    max_attempts: 3,
    lease_owner: "owner",
    lease_expires_at: null,
    heartbeat_at: null,
    shadow: 0,
    last_error_code: null,
    last_error: null,
    created_at: "2026-12-05 00:00:00",
    updated_at: "2026-12-05 00:00:00",
    completed_at: null,
    ...overrides,
  };
}

function handler(run: JobHandler["run"], overrides: Partial<JobHandler> = {}): JobHandler {
  return { lane: "critical", priority: 50, run, ...overrides };
}

async function runOne(
  h: JobHandler | null,
  overrides: Partial<JobRow> = {},
  lane: "critical" | "maintenance" = "critical",
) {
  mocks.getJobHandler.mockReturnValue(h);
  mocks.claimNextJob.mockReturnValueOnce(job(overrides)).mockReturnValue(null);
  await worker.runLaneOnce(lane);
}

beforeEach(() => {
  resetMocks();
  delete globalThis.__pennyJobWorker;
  mocks.logEvent.mockReturnValue(undefined);
  mocks.logError.mockReturnValue(undefined);
  mocks.redactError.mockImplementation((error: unknown) => String(error));
  mocks.isBackendActive.mockReturnValue(true);
  mocks.recordJobMetric.mockReturnValue(undefined);
  mocks.claimNextJob.mockReturnValue(null);
  mocks.claimSpecificJob.mockReturnValue(null);
  mocks.getJob.mockReturnValue(null);
  mocks.heartbeatJob.mockReturnValue(true);
  mocks.reconcileOrphanAttempts.mockReturnValue(0);
  mocks.requeueExpiredLeases.mockReturnValue(0);
  mocks.acquireLock.mockReturnValue(true);
  mocks.heartbeatLock.mockReturnValue(true);
  mocks.failJob.mockReturnValue("queued");
  mocks.getJobHandler.mockReturnValue(null);
});

afterEach(() => {
  vi.restoreAllMocks();
  delete globalThis.__pennyJobWorker;
});

describe("worker job execution", () => {
  it("runs a handler with parsed payload, state, saveState and emit", async () => {
    const seen: Record<string, unknown> = {};
    const h = handler(async (ctx) => {
      Object.assign(seen, {
        payload: ctx.payload,
        state: { ...ctx.state },
        shadow: ctx.shadow,
        signal: ctx.signal,
      });
      ctx.saveState({ step: 1 });
      ctx.emit("progress", { step: 1 });
    });
    await runOne(h, {
      payload_json: '{"n":2}',
      state_json: '{"step":0}',
      shadow: 1,
    });
    expect(seen.payload).toEqual({ n: 2 });
    expect(seen.state).toEqual({ step: 0 });
    expect(seen.shadow).toBe(true);
    expect(seen.signal).toBeInstanceOf(AbortSignal);
    expect(mocks.saveJobState).toHaveBeenCalledWith(1, { step: 1 });
    expect(mocks.completeJob).toHaveBeenCalledWith(1, expect.any(String));
    expect(mocks.recordJobMetric).toHaveBeenCalledWith("test", "succeeded", expect.any(Number));
    expect(mocks.logEvent).toHaveBeenCalledWith(
      "job.succeeded",
      expect.objectContaining({ jobId: 1, type: "test" }),
    );
  });

  it("passes emit through executeLeasedJob and parses non-object payloads as empty", async () => {
    const h = handler(async (ctx) => {
      expect(ctx.payload).toEqual({});
      ctx.emit("step", { at: 1 });
    });
    mocks.getJobHandler.mockReturnValue(h);
    mocks.getJob.mockReturnValueOnce(job()).mockReturnValue(job({ status: "succeeded" }));
    mocks.claimSpecificJob.mockReturnValue(job());
    const emit = vi.fn();
    const result = await worker.executeLeasedJob(1, "inline", emit);
    expect(result?.status).toBe("succeeded");
    expect(emit).toHaveBeenCalledWith("step", { at: 1 });

    for (const payload of ["", "{", "null", "[]", '"text"', "5"]) {
      const seen: unknown[] = [];
      await runOne(
        handler(async (ctx) => {
          seen.push(ctx.payload);
        }),
        { payload_json: payload },
      );
      expect(seen[0]).toEqual({});
    }
  });

  it("accepts and rejects payload schemas", async () => {
    const run = vi.fn(async () => undefined);
    await runOne(
      handler(run, { payloadSchema: { safeParse: () => ({ success: true, data: {} }) } }),
    );
    expect(run).toHaveBeenCalled();

    await runOne(
      handler(run, {
        payloadSchema: { safeParse: () => ({ success: false, error: { message: "bad payload" } }) },
      }),
    );
    expect(mocks.failJob).toHaveBeenLastCalledWith(
      expect.objectContaining({
        errorCode: "bad_payload",
        error: "bad payload",
        retryDelaysMs: [],
        maxAttempts: 0,
      }),
    );
    expect(mocks.logEvent).toHaveBeenCalledWith("job.dead", {
      jobId: 1,
      type: "test",
      code: "bad_payload",
    });
  });

  it("fails an unknown job type without running anything", async () => {
    const runner = vi.fn();
    mocks.getJobHandler.mockReturnValue(null);
    mocks.claimNextJob.mockReturnValueOnce(job({ type: "unknown.kind" })).mockReturnValue(null);
    await worker.runLaneOnce("critical");
    expect(runner).not.toHaveBeenCalled();
    expect(mocks.failJob).toHaveBeenCalledWith(
      expect.objectContaining({
        errorCode: "unknown_type",
        error: "No handler registered for unknown.kind",
        retryDelaysMs: [],
        maxAttempts: 0,
      }),
    );
  });

  it("classifies thrown errors, retry delay and no-retry caps", async () => {
    await runOne(
      handler(async () => {
        throw Object.assign(new Error("auth expired"), { code: "auth" });
      }),
    );
    expect(mocks.failJob).toHaveBeenCalledWith(
      expect.objectContaining({
        errorCode: "auth",
        retryDelaysMs: [15_000, 60_000, 300_000],
        maxAttempts: 3,
      }),
    );
    expect(mocks.redactError).toHaveBeenCalled();
    expect(mocks.recordJobMetric).toHaveBeenCalledWith("test", "queued", expect.any(Number));

    mocks.failJob.mockClear();
    await runOne(
      handler(
        async () => {
          throw new Error("plain");
        },
        { retryDelaysMs: [1] },
      ),
    );
    expect(mocks.failJob).toHaveBeenCalledWith(
      expect.objectContaining({ errorCode: "exception", retryDelaysMs: [1] }),
    );

    mocks.failJob.mockClear();
    await runOne(
      handler(async () => {
        throw Object.assign(new Error("give up"), { noRetry: true });
      }),
    );
    expect(mocks.failJob).toHaveBeenCalledWith(expect.objectContaining({ maxAttempts: 0 }));
  });

  it("writes a dead-letter audit row, and logs when that write fails", async () => {
    mocks.failJob.mockReturnValue("dead");
    const run = vi.fn();
    const prepare = vi.fn(() => ({ run }));
    mocks.getDb.mockReturnValue({ prepare });
    await runOne(
      handler(async () => {
        throw Object.assign(new Error("dead"), { code: "boom" });
      }),
    );
    expect(mocks.getDb).toHaveBeenCalled();
    expect(prepare).toHaveBeenCalledWith(expect.stringContaining("INSERT INTO audit_log"));
    expect(run).toHaveBeenCalledWith(1, "1", '{"type":"test","code":"boom"}');
    expect(mocks.logEvent).toHaveBeenCalledWith(
      "job.failed",
      expect.objectContaining({ status: "dead" }),
    );

    const audit = vi.fn(() => {
      throw new Error("audit down");
    });
    mocks.getDb.mockReturnValue({ prepare: vi.fn(() => ({ run: audit })) });
    await runOne(
      handler(async () => {
        throw new Error("dead again");
      }),
    );
    expect(mocks.logError).toHaveBeenCalledWith(
      "jobs/audit",
      expect.any(Error),
      expect.objectContaining({ jobId: 1 }),
    );
  });

  it("heartbeats the lease, warns when it is lost and logs heartbeat errors", async () => {
    let beat: (() => void) | undefined;
    const timer = { unref: vi.fn() };
    const set = vi.spyOn(globalThis, "setInterval").mockImplementation(((
      callback: () => void,
      ms: number,
    ) => {
      if (ms === 30_000) beat = callback;
      return timer as never;
    }) as never);
    const clear = vi
      .spyOn(globalThis, "clearInterval")
      .mockImplementation((() => undefined) as never);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    mocks.heartbeatJob
      .mockReturnValueOnce(true)
      .mockReturnValueOnce(false)
      .mockImplementationOnce(() => {
        throw new Error("heartbeat down");
      });

    await runOne(
      handler(async () => {
        beat!();
        beat!();
        beat!();
      }),
    );
    expect(warn).toHaveBeenCalledWith("[jobs] lease lost for job 1");
    expect(mocks.logError).toHaveBeenCalledWith(
      "jobs/heartbeat",
      expect.any(Error),
      expect.objectContaining({ jobId: 1 }),
    );
    expect(clear).toHaveBeenCalledWith(timer);
    set.mockRestore();
    clear.mockRestore();
    warn.mockRestore();
  });
});

describe("worker lifecycle", () => {
  it("initializes off, recovers orphans and registers the exit hook", () => {
    const on = vi.spyOn(process, "on");
    mocks.isBackendActive.mockReturnValue(false);
    mocks.requeueExpiredLeases.mockReturnValue(2);
    mocks.reconcileOrphanAttempts.mockReturnValue(0);
    worker.initJobWorker();
    expect(mocks.logEvent).toHaveBeenCalledWith("jobs.recovered", {
      requeued: 2,
      orphanAttempts: 0,
    });
    expect(on).toHaveBeenCalledWith("exit", expect.any(Function));
    expect(worker.workerStatus().mode).toBe("off");
    on.mockRestore();
  });

  it("recovers only orphan attempts and tolerates a recovery failure", () => {
    const on = vi.spyOn(process, "on").mockImplementation((() => process) as never);
    mocks.isBackendActive.mockReturnValue(false);
    mocks.requeueExpiredLeases.mockReturnValue(0);
    mocks.reconcileOrphanAttempts.mockReturnValue(3);
    worker.initJobWorker();
    expect(mocks.logEvent).toHaveBeenCalledWith("jobs.recovered", {
      requeued: 0,
      orphanAttempts: 3,
    });

    globalThis.__pennyJobWorker!.initialized = false;
    mocks.requeueExpiredLeases.mockImplementation(() => {
      throw new Error("recovery failed");
    });
    worker.initJobWorker();
    expect(mocks.logError).toHaveBeenCalledWith("jobs/recover", expect.any(Error));
    on.mockRestore();
  });

  it("starts both pumps when the worker lock is acquired", async () => {
    const ids: { ms: number; callback: () => void }[] = [];
    const timer = { unref: vi.fn() };
    vi.spyOn(globalThis, "setInterval").mockImplementation(((callback: () => void, ms: number) => {
      ids.push({ ms, callback });
      return timer as never;
    }) as never);
    vi.spyOn(globalThis, "clearInterval").mockImplementation((() => undefined) as never);
    vi.spyOn(process, "on").mockImplementation((() => process) as never);
    mocks.acquireLock.mockReturnValue(true);

    worker.initJobWorker();
    expect(mocks.acquireLock).toHaveBeenCalledWith(
      "worker",
      expect.any(String),
      60,
      expect.objectContaining({ pid: process.pid }),
    );
    expect(ids.map((entry) => entry.ms)).toEqual([20_000, 1_000]);
    expect(worker.workerStatus().mode).toBe("active");
    ids.find((entry) => entry.ms === 1_000)!.callback();
    await Promise.resolve();

    const state = globalThis.__pennyJobWorker!;
    state.pumpTimer = null;
    worker.initJobWorker();
    expect(ids.map((entry) => entry.ms)).toEqual([20_000, 1_000, 1_000]);

    worker.initJobWorker();
    expect(ids.map((entry) => entry.ms)).toEqual([20_000, 1_000, 1_000]);
  });

  it("becomes standby when the lock is held elsewhere", () => {
    const ids: number[] = [];
    vi.spyOn(globalThis, "setInterval").mockImplementation(((callback: () => void, ms: number) => {
      ids.push(ms);
      return { unref: vi.fn(), callback } as never;
    }) as never);
    vi.spyOn(globalThis, "clearInterval").mockImplementation((() => undefined) as never);
    vi.spyOn(process, "on").mockImplementation((() => process) as never);
    mocks.acquireLock.mockReturnValue(false);

    worker.initJobWorker();
    expect(ids).toEqual([5_000]);
    expect(worker.workerStatus().mode).toBe("standby");
  });

  it("re-enters loops or standby when already initialized", () => {
    vi.spyOn(globalThis, "setInterval").mockReturnValue({ unref: vi.fn() } as never);
    vi.spyOn(globalThis, "clearInterval").mockImplementation((() => undefined) as never);
    vi.spyOn(process, "on").mockImplementation((() => process) as never);
    mocks.isBackendActive.mockReturnValue(false);
    worker.initJobWorker();
    const state = globalThis.__pennyJobWorker!;

    state.active = false;
    worker.initJobWorker();
    expect(mocks.acquireLock).not.toHaveBeenCalled();

    state.active = false;
    mocks.isBackendActive.mockReturnValue(true);
    mocks.acquireLock.mockReturnValue(true);
    worker.initJobWorker();
    expect(mocks.acquireLock).toHaveBeenCalled();

    state.active = false;
    mocks.acquireLock.mockReturnValue(false);
    worker.initJobWorker();
    expect(worker.workerStatus().mode).toBe("standby");
  });

  it("skips the exit hook when it is already registered", () => {
    const on = vi.spyOn(process, "on").mockImplementation((() => process) as never);
    mocks.isBackendActive.mockReturnValue(false);
    worker.initJobWorker();
    expect(on).toHaveBeenCalledTimes(1);

    const state = globalThis.__pennyJobWorker!;
    state.initialized = false;
    state.exitRegistered = true;
    worker.initJobWorker();
    expect(on).toHaveBeenCalledTimes(1);
    on.mockRestore();
  });

  it("heartbeats the worker lock and falls back to standby when it is lost", () => {
    const timers: { ms: number; callback: () => void }[] = [];
    vi.spyOn(globalThis, "setInterval").mockImplementation(((callback: () => void, ms: number) => {
      timers.push({ ms, callback });
      return { unref: vi.fn() } as never;
    }) as never);
    vi.spyOn(globalThis, "clearInterval").mockImplementation((() => undefined) as never);
    vi.spyOn(process, "on").mockImplementation((() => process) as never);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    mocks.heartbeatLock.mockReturnValue(true);

    worker.initJobWorker();
    const lockTick = timers.find((entry) => entry.ms === 20_000)!.callback;
    lockTick();
    expect(warn).not.toHaveBeenCalled();

    mocks.heartbeatLock.mockReturnValue(false);
    lockTick();
    expect(warn).toHaveBeenCalledWith("[jobs] worker lock lost; standing by");
    expect(globalThis.__pennyJobWorker!.active).toBe(false);

    const standbyTick = timers.find((entry) => entry.ms === 5_000)!.callback;
    mocks.isBackendActive.mockReturnValue(false);
    standbyTick();
    expect(globalThis.__pennyJobWorker!.active).toBe(false);

    mocks.isBackendActive.mockReturnValue(true);
    mocks.acquireLock.mockReturnValue(false);
    standbyTick();
    expect(globalThis.__pennyJobWorker!.active).toBe(false);

    mocks.acquireLock.mockReturnValue(true);
    standbyTick();
    expect(globalThis.__pennyJobWorker!.active).toBe(true);

    globalThis.__pennyJobWorker!.active = false;
    globalThis.__pennyJobWorker!.standbyTimer = null;
    standbyTick();
    expect(globalThis.__pennyJobWorker!.active).toBe(true);

    globalThis.__pennyJobWorker!.standbyTimer = setInterval(() => undefined, 5_000);
    lockTick();
    expect(globalThis.__pennyJobWorker!.standbyTimer).not.toBeNull();

    mocks.heartbeatLock.mockImplementation(() => {
      throw new Error("lock heartbeat failed");
    });
    lockTick();
    expect(mocks.logError).toHaveBeenCalledWith("jobs/worker-lock", expect.any(Error));
    warn.mockRestore();
  });

  it("releases active jobs and the worker lock on exit, ignoring shutdown failures", () => {
    let exit: (() => void) | undefined;
    const on = vi.spyOn(process, "on").mockImplementation(((
      event: string,
      callback: () => void,
    ) => {
      if (event === "exit") exit = callback;
      return process;
    }) as never);
    mocks.isBackendActive.mockReturnValue(false);
    worker.initJobWorker();
    const state = globalThis.__pennyJobWorker!;
    state.activeJobs.set(7, "owner-a");
    state.activeJobs.set(8, "owner-b");
    mocks.releaseJobLease.mockImplementation((id: number) => {
      if (id === 7) throw new Error("lease already gone");
    });
    mocks.releaseLock.mockImplementationOnce(() => {
      throw new Error("lock already gone");
    });

    expect(exit).toBeTypeOf("function");
    exit!();
    expect(mocks.releaseJobLease).toHaveBeenCalledTimes(2);
    expect(mocks.releaseLock).toHaveBeenCalledWith("worker", expect.any(String));
    on.mockRestore();
  });

  it("executes a claimed job, waits out a job held elsewhere and returns missing jobs", async () => {
    expect(await worker.executeLeasedJob(99, "owner")).toBeNull();

    mocks.getJobHandler.mockReturnValue(handler(async () => undefined));
    mocks.getJob.mockReturnValueOnce(job()).mockReturnValue(job({ status: "succeeded" }));
    mocks.claimSpecificJob.mockReturnValue(job());
    expect((await worker.executeLeasedJob(1, "owner"))?.status).toBe("succeeded");

    mocks.claimSpecificJob.mockReturnValue(null);
    mocks.getJob.mockReturnValueOnce(job()).mockReturnValueOnce(null);
    expect(await worker.executeLeasedJob(1, "owner")).toBeNull();

    for (const status of ["succeeded", "dead", "cancelled"] as const) {
      mocks.getJob.mockReturnValueOnce(job()).mockReturnValue({ ...job(), status });
      expect((await worker.executeLeasedJob(1, "owner"))?.status).toBe(status);
    }

    const setTimeout = vi.spyOn(globalThis, "setTimeout").mockImplementation(((
      callback: () => void,
    ) => {
      callback();
      return 0 as never;
    }) as never);
    mocks.getJob.mockReturnValueOnce(job()).mockReturnValue({ ...job(), status: "queued" });
    expect((await worker.executeLeasedJob(1, "owner"))?.status).toBe("queued");
    setTimeout.mockRestore();
  });
});

describe("worker status and lane loop", () => {
  it("reports active, standby and off with lane and active-job detail", () => {
    mocks.isBackendActive.mockReturnValue(true);
    expect(worker.workerStatus()).toEqual({
      mode: "standby",
      lanes: { critical: false, maintenance: false },
      activeJobs: 0,
    });

    mocks.isBackendActive.mockReturnValue(false);
    expect(worker.workerStatus().mode).toBe("off");

    const state = globalThis.__pennyJobWorker ?? {
      initialized: false,
      active: false,
      lanes: { critical: { running: false }, maintenance: { running: false } },
      pumpTimer: null,
      lockTimer: null,
      standbyTimer: null,
      activeJobs: new Map(),
      exitRegistered: false,
    };
    globalThis.__pennyJobWorker = state;
    state.initialized = true;
    state.active = false;
    mocks.isBackendActive.mockReturnValue(true);
    expect(worker.workerStatus().mode).toBe("standby");
    mocks.isBackendActive.mockReturnValue(false);
    expect(worker.workerStatus().mode).toBe("off");

    state.active = true;
    state.lanes.critical.running = true;
    state.lanes.maintenance.running = true;
    state.activeJobs.set(1, "owner");
    expect(worker.workerStatus()).toEqual({
      mode: "active",
      lanes: { critical: true, maintenance: true },
      activeJobs: 1,
    });
  });

  it("does not claim while the backend is off or the lane is already running", async () => {
    mocks.isBackendActive.mockReturnValue(false);
    await worker.runLaneOnce("critical");
    expect(mocks.claimNextJob).not.toHaveBeenCalled();

    mocks.isBackendActive.mockReturnValue(true);
    let release: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const started = Promise.withResolvers<void>();
    mocks.getJobHandler.mockReturnValue(
      handler(async () => {
        started.resolve();
        await gate;
      }),
    );
    mocks.claimNextJob.mockReturnValueOnce(job()).mockReturnValue(null);
    const first = worker.runLaneOnce("critical");
    await started.promise;
    await worker.runLaneOnce("critical");
    expect(mocks.claimNextJob).toHaveBeenCalledTimes(1);
    release!();
    await first;
  });

  it("logs a lane failure, restores the previous active flag and ends the lane", async () => {
    mocks.claimNextJob.mockImplementation(() => {
      throw new Error("queue down");
    });
    const state = globalThis.__pennyJobWorker ?? {
      initialized: false,
      active: true,
      lanes: { critical: { running: false }, maintenance: { running: false } },
      pumpTimer: null,
      lockTimer: null,
      standbyTimer: null,
      activeJobs: new Map(),
      exitRegistered: false,
    };
    globalThis.__pennyJobWorker = state;
    state.active = true;
    await worker.runLaneOnce("maintenance");
    expect(mocks.logError).toHaveBeenCalledWith("jobs/maintenance", expect.any(Error));
    expect(state.active).toBe(true);
    expect(state.lanes.maintenance.running).toBe(false);
  });
});
