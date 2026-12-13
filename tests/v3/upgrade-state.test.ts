import { describe, expect, it } from "vitest";
import { createInitialState, reduce, type UpgradeState } from "../../packages/db/src/upgrade/state";

const at = "2026-12-13T00:00:00.000Z";
const backup = { path: "/backups/penny.dump", sha256: "a".repeat(64), size: 1024, createdAt: at };

function apply(state: UpgradeState, ...events: Parameters<typeof reduce>[1][]): UpgradeState {
  return events.reduce(reduce, state);
}

describe("upgrade state machine", () => {
  it("walks the happy path to done", () => {
    const state = apply(
      createInitialState(),
      { type: "START", at },
      { type: "PREFLIGHT_OK", at, rowsTotal: 1000 },
      { type: "BACKUP_OK", at, backup },
      { type: "PREPARE_OK", at },
      {
        type: "COPY_PROGRESS",
        at,
        table: "transactions",
        rowsCopied: 500,
        rowsTotal: 1000,
        rowsPerSecond: 100,
      },
      { type: "COPY_OK", at },
      { type: "VERIFY_OK", at, report: { counts: "ok" } },
      { type: "CUTOVER_OK", at },
      { type: "WAKE_OK", at },
    );
    expect(state.phase).toBe("done");
    expect(state.status).toBe("completed");
    expect(state.progress.percent).toBe(100);
    expect(state.error).toBeNull();
    expect(state.rollbackAvailable).toBe(true);
  });

  it("computes a real percent and ETA from rows", () => {
    const state = apply(
      createInitialState(),
      { type: "START", at },
      { type: "PREFLIGHT_OK", at, rowsTotal: 1000 },
      { type: "BACKUP_OK", at, backup },
      { type: "PREPARE_OK", at },
      {
        type: "COPY_PROGRESS",
        at,
        table: "transactions",
        rowsCopied: 250,
        rowsTotal: 1000,
        rowsPerSecond: 50,
      },
    );
    expect(state.progress.percent).toBe(25);
    expect(state.progress.etaSeconds).toBe(15);
  });

  it("does not offer rollback before a backup exists", () => {
    const state = apply(
      createInitialState(),
      { type: "START", at },
      { type: "PREFLIGHT_OK", at, rowsTotal: 10 },
      {
        type: "BACKUP_FAILED",
        at,
        error: { code: "BACKUP_FAILED", message: "disk full", retryable: true, resumable: false },
      },
    );
    expect(state.status).toBe("failed");
    expect(state.rollbackAvailable).toBe(false);
    expect(state.error?.retryable).toBe(true);
  });

  it("resumes a failed copy from the checkpoint after a backup", () => {
    const copied = apply(
      createInitialState(),
      { type: "START", at },
      { type: "PREFLIGHT_OK", at, rowsTotal: 100 },
      { type: "BACKUP_OK", at, backup },
      { type: "PREPARE_OK", at },
      {
        type: "COPY_FAILED",
        at,
        error: {
          code: "COPY_FAILED",
          message: "connection lost",
          retryable: false,
          resumable: true,
        },
      },
    );
    expect(copied.resumeAvailable).toBe(true);
    expect(copied.rollbackAvailable).toBe(true);

    const resumed = reduce(copied, { type: "RESUME", at });
    expect(resumed.status).toBe("running");
    expect(resumed.phase).toBe("copy");
    expect(resumed.error).toBeNull();
  });

  it("rolls back a failed verify and reaches rolled_back", () => {
    const failed = apply(
      createInitialState(),
      { type: "START", at },
      { type: "PREFLIGHT_OK", at, rowsTotal: 100 },
      { type: "BACKUP_OK", at, backup },
      { type: "PREPARE_OK", at },
      { type: "COPY_OK", at },
      {
        type: "VERIFY_FAILED",
        at,
        error: {
          code: "CHECKSUM_MISMATCH",
          message: "one table differs",
          retryable: false,
          resumable: true,
        },
      },
    );
    expect(failed.phase).toBe("verify");
    expect(failed.status).toBe("failed");

    const rolled = apply(failed, { type: "ROLLBACK_STARTED", at }, { type: "ROLLBACK_OK", at });
    expect(rolled.phase).toBe("rolled_back");
    expect(rolled.status).toBe("rolled_back");
    expect(rolled.rollbackAvailable).toBe(true);
  });

  it("ignores an event that does not belong to the current phase", () => {
    const initial = createInitialState();
    expect(reduce(initial, { type: "COPY_OK", at })).toBe(initial);
    expect(reduce(initial, { type: "ROLLBACK_STARTED", at })).toBe(initial);
  });
});
