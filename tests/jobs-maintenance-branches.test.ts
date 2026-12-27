import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  registerJobHandler: vi.fn(),
  getDb: vi.fn(),
  checkIntegrity: vi.fn(),
  repairIntegrity: vi.fn(),
  client: {},
  runHourlySnapshot: vi.fn(),
  backupDue: vi.fn(),
  getAutoBackupConfig: vi.fn(),
  runAutoBackup: vi.fn(),
  pruneIdempotencyKeys: vi.fn(),
  pruneTwoFactorChallenges: vi.fn(),
  pruneExpiredLocks: vi.fn(),
  logEvent: vi.fn(),
  prunePipRetention: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/server/jobs/registry", () => ({ registerJobHandler: mocks.registerJobHandler }));
vi.mock("@/server/db", () => ({ getDb: mocks.getDb }));
vi.mock("@/server/finance/integrity", () => ({
  checkIntegrity: mocks.checkIntegrity,
  repairIntegrity: mocks.repairIntegrity,
}));
vi.mock("@/server/v3/db", () => ({ requireV3Database: () => mocks.client }));
vi.mock("@/server/lib/hourly-backup", () => ({
  runHourlySnapshot: mocks.runHourlySnapshot,
}));
vi.mock("@/server/lib/auto-backup", () => ({
  backupDue: mocks.backupDue,
  getAutoBackupConfig: mocks.getAutoBackupConfig,
  runAutoBackup: mocks.runAutoBackup,
}));
vi.mock("@/server/lib/http/idempotency", () => ({
  pruneIdempotencyKeys: mocks.pruneIdempotencyKeys,
}));
vi.mock("@/server/lib/two-factor", () => ({
  pruneTwoFactorChallenges: mocks.pruneTwoFactorChallenges,
}));
vi.mock("@/server/jobs/locks", () => ({ pruneExpiredLocks: mocks.pruneExpiredLocks }));
vi.mock("@/server/lib/log", () => ({ logEvent: mocks.logEvent }));
vi.mock("@/server/pip/repository", () => ({ prunePipRetention: mocks.prunePipRetention }));

type Handler = { run: (context: unknown) => Promise<void> };

let handlers: Map<string, Handler>;

const baseConfig = {
  enabled: false,
  frequency: "daily" as const,
  dir: "/tmp/backups",
  defaultDir: "/tmp/backups",
  hasPassphrase: true,
  lastAt: null,
  lastFile: null,
  status: null,
  error: null,
  errorAt: null,
};

const integrityReport = (ok: boolean) => ({
  ok,
  workspaceId: null,
  checkedAt: "2026-12-05T00:00:00.000Z",
  foreignKeyViolations: 0,
  duplicateGroups: 0,
  splitSumMismatches: 0,
  splitOnNonExpense: 0,
  categoryKindMismatches: 0,
  accountMismatches: 0,
  orphanImportRows: 0,
  orphanJobs: 0,
  stalePending: 0,
  balanceDrift: 0,
  flowTotals: {},
  flowTotalsMatch: true,
  transactionTotal: 0,
  viewTotal: 0,
  viewDifference: 0,
});

beforeEach(async () => {
  vi.clearAllMocks();
  mocks.runHourlySnapshot.mockReturnValue({ status: "ok" });
  mocks.getAutoBackupConfig.mockReturnValue({ ...baseConfig });
  mocks.backupDue.mockReturnValue(true);
  mocks.runAutoBackup.mockReturnValue({ ...baseConfig, status: "ok" });
  mocks.checkIntegrity.mockReturnValue(integrityReport(true));
  mocks.repairIntegrity.mockReturnValue({
    accountIds: 1,
    categoryClears: 2,
    stalePending: 3,
    orphanJobs: 4,
    orphanAttempts: 5,
  });
  mocks.pruneIdempotencyKeys.mockReturnValue(11);
  mocks.pruneTwoFactorChallenges.mockResolvedValue(18);
  mocks.pruneExpiredLocks.mockReturnValue(12);
  mocks.prunePipRetention.mockReturnValue({
    messages: 13,
    memory: 14,
    runs: 15,
    briefings: 16,
    evaluations: 17,
  });
  mocks.getDb.mockReturnValue({
    prepare: (sql: string) => ({
      run: () => ({
        changes: sql.includes("metrics_daily") ? 21 : sql.includes("audit_log") ? 22 : 23,
      }),
    }),
  });

  if (!handlers) {
    const mod = await import("@/server/jobs/handlers/maintenance");
    mod.registerMaintenanceJobHandlers();
    handlers = new Map(
      mocks.registerJobHandler.mock.calls.map(([name, handler]) => [
        name as string,
        handler as Handler,
      ]),
    );
  }
});

function context(
  type: string,
  payload: Record<string, unknown> = {},
  options: { shadow?: boolean; workspaceId?: number | null } = {},
) {
  const saved: Record<string, unknown>[] = [];
  const emitted: [string, Record<string, unknown> | undefined][] = [];
  return {
    saved,
    emitted,
    ctx: {
      job: {
        id: 1,
        type,
        workspace_id: options.workspaceId === undefined ? 7 : options.workspaceId,
        payload_json: JSON.stringify(payload),
        state_json: "{}",
        max_attempts: 3,
        shadow: options.shadow ? 1 : 0,
      },
      payload,
      state: {},
      shadow: options.shadow ?? false,
      signal: new AbortController().signal,
      saveState: (patch: Record<string, unknown>) => saved.push(patch),
      emit: (event: string, data?: Record<string, unknown>) => emitted.push([event, data]),
    },
  };
}

async function run(
  type: string,
  payload: Record<string, unknown> = {},
  options: { shadow?: boolean; workspaceId?: number | null } = {},
) {
  const c = context(type, payload, options);
  await handlers.get(type)!.run(c.ctx);
  return c;
}

describe("maintenance job registration", () => {
  it("registers every maintenance handler with its lane and retry policy", () => {
    expect([...handlers.keys()].sort()).toEqual([
      "backup.check",
      "integrity.check",
      "maintenance.cleanup",
      "repair.data",
    ]);
    const backup = mocks.registerJobHandler.mock.calls.find(
      ([name]) => name === "backup.check",
    )![1];
    expect(backup).toMatchObject({
      lane: "maintenance",
      priority: 10,
      maxAttempts: 3,
      retryDelaysMs: [15_000, 60_000, 300_000],
    });
    const integrity = mocks.registerJobHandler.mock.calls.find(
      ([name]) => name === "integrity.check",
    )![1];
    expect(integrity).toMatchObject({ lane: "critical", priority: 40 });
  });
});

describe("backup.check", () => {
  it("records a disabled portable backup without checking due time", async () => {
    const { saved } = await run("backup.check");
    expect(saved[0]).toMatchObject({ local: "ok", portable: "disabled" });
    expect(mocks.backupDue).not.toHaveBeenCalled();
    expect(mocks.runAutoBackup).not.toHaveBeenCalled();
    expect(mocks.logEvent).toHaveBeenCalledWith("backup.check", {
      local: "ok",
      portable: "disabled",
    });
  });

  it("retries after a saved locked status instead of stopping backups for good", async () => {
    mocks.getAutoBackupConfig.mockReturnValue({ ...baseConfig, enabled: true, status: "locked" });
    mocks.backupDue.mockReturnValue(true);
    mocks.runAutoBackup.mockReturnValue({ ...baseConfig, status: "ok" });
    const { saved } = await run("backup.check");
    expect(saved[0]).toMatchObject({ portable: "ok" });
    expect(mocks.backupDue).toHaveBeenCalledWith(null, "daily");
    expect(mocks.runAutoBackup).toHaveBeenCalledTimes(1);
  });

  it("runs a due backup and records success", async () => {
    mocks.getAutoBackupConfig.mockReturnValue({
      ...baseConfig,
      enabled: true,
      status: "ok",
      lastAt: "2026-12-04T00:00:00.000Z",
    });
    mocks.backupDue.mockReturnValue(true);
    mocks.runAutoBackup.mockReturnValue({ ...baseConfig, status: "ok" });
    const { saved } = await run("backup.check");
    expect(saved[0]).toMatchObject({ portable: "ok" });
    expect(mocks.backupDue).toHaveBeenCalledWith("2026-12-04T00:00:00.000Z", "daily");
    expect(mocks.runAutoBackup).toHaveBeenCalledTimes(1);
  });

  it("treats a non-ok last status as never backed up", async () => {
    mocks.getAutoBackupConfig.mockReturnValue({
      ...baseConfig,
      enabled: true,
      status: "error",
      lastAt: "2026-12-04T00:00:00.000Z",
    });
    mocks.backupDue.mockReturnValue(false);
    const { saved } = await run("backup.check");
    expect(saved[0]).toMatchObject({ portable: "ok" });
    expect(mocks.backupDue).toHaveBeenCalledWith(null, "daily");
    expect(mocks.runAutoBackup).not.toHaveBeenCalled();
  });

  it("records a locked backup attempt", async () => {
    mocks.getAutoBackupConfig.mockReturnValue({ ...baseConfig, enabled: true, status: "ok" });
    mocks.backupDue.mockReturnValue(true);
    mocks.runAutoBackup.mockReturnValue({ ...baseConfig, status: "locked" });
    const { saved } = await run("backup.check");
    expect(saved[0]).toMatchObject({ portable: "locked" });
  });

  it("records a failed backup attempt", async () => {
    mocks.getAutoBackupConfig.mockReturnValue({ ...baseConfig, enabled: true, status: "ok" });
    mocks.backupDue.mockReturnValue(true);
    mocks.runAutoBackup.mockReturnValue({ ...baseConfig, status: "error" });
    const { saved } = await run("backup.check");
    expect(saved[0]).toMatchObject({ portable: "error" });
  });

  it("treats a null backup attempt status as an error", async () => {
    mocks.getAutoBackupConfig.mockReturnValue({ ...baseConfig, enabled: true, status: "ok" });
    mocks.runAutoBackup.mockReturnValue({ ...baseConfig, status: null });
    const { saved } = await run("backup.check");
    expect(saved[0]).toMatchObject({ portable: "error" });
  });
});

describe("integrity.check", () => {
  it("prefers the payload workspace and emits a suggestion for a broken report", async () => {
    mocks.checkIntegrity.mockReturnValue(integrityReport(false));
    const { saved, emitted } = await run("integrity.check", { workspaceId: 42 });
    expect(mocks.checkIntegrity).toHaveBeenCalledWith(mocks.client, 42);
    expect(saved[0]).toHaveProperty("report");
    expect(emitted).toEqual([["integrity-suggestions", { report: integrityReport(false) }]]);
    expect(mocks.logEvent).toHaveBeenCalledWith("integrity.check", {
      workspaceId: 42,
      ok: false,
      foreignKeys: 0,
      duplicates: 0,
      splits: 0,
    });
  });

  it("falls back to the job workspace and stays quiet in shadow mode", async () => {
    const { saved, emitted } = await run("integrity.check", {}, { shadow: true, workspaceId: 9 });
    expect(mocks.checkIntegrity).toHaveBeenCalledWith(mocks.client, 9);
    expect(saved[0]).toHaveProperty("report");
    expect(emitted).toEqual([]);
  });

  it("checks every workspace when the payload and job carry no usable workspace", async () => {
    const { saved } = await run("integrity.check", {}, { workspaceId: null });
    expect(mocks.checkIntegrity).toHaveBeenCalledWith(mocks.client, null);
    expect(saved[0]).toHaveProperty("report");
    expect(mocks.logEvent).toHaveBeenCalledWith(
      "integrity.check",
      expect.objectContaining({ workspaceId: "all" }),
    );
  });

  it.each([
    ["a string", "42"],
    ["zero", 0],
    ["a fraction", 1.5],
    ["a negative number", -3],
    ["a boolean", true],
  ])("ignores %s as a workspace id", async (_label, workspaceId) => {
    const { saved } = await run("integrity.check", { workspaceId });
    expect(mocks.checkIntegrity).toHaveBeenCalledWith(mocks.client, null);
    expect(saved[0]).toHaveProperty("report");
  });
});

describe("repair.data", () => {
  it("only checks integrity in shadow mode", async () => {
    const { saved } = await run("repair.data", { workspaceId: 4 }, { shadow: true });
    expect(mocks.checkIntegrity).toHaveBeenCalledWith(mocks.client, 4);
    expect(saved[0]).toEqual({ shadowReport: integrityReport(true) });
    expect(mocks.repairIntegrity).not.toHaveBeenCalled();
  });

  it("repairs the requested workspace and logs the changes", async () => {
    const { saved } = await run("repair.data", { workspaceId: 4 });
    expect(mocks.repairIntegrity).toHaveBeenCalledWith(mocks.client, 4);
    expect(saved[0]).toMatchObject({ repaired: expect.objectContaining({ accountIds: 1 }) });
    expect(mocks.logEvent).toHaveBeenCalledWith("integrity.repair", {
      workspaceId: 4,
      accountIds: 1,
      categoryClears: 2,
      stalePending: 3,
    });
  });

  it("repairs every workspace when no usable workspace is supplied", async () => {
    const { saved } = await run("repair.data", {}, { workspaceId: null });
    expect(mocks.repairIntegrity).toHaveBeenCalledWith(mocks.client, null);
    expect(saved[0]).toHaveProperty("repaired");
    expect(mocks.logEvent).toHaveBeenCalledWith(
      "integrity.repair",
      expect.objectContaining({ workspaceId: "all" }),
    );
  });
});

describe("maintenance.cleanup", () => {
  it("prunes every retention bucket and records the counts", async () => {
    const { saved } = await run("maintenance.cleanup");
    expect(saved[0]).toEqual({
      pruned: {
        idempotency: 11,
        locks: 12,
        pipMessages: 13,
        pipMemory: 14,
        pipRuns: 15,
        pipBriefings: 16,
        pipEvaluations: 17,
        metrics: 21,
        audit: 22,
        jobs: 23,
        trash: 23,
        parseBatches: 23,
        parseRows: 23,
      },
    });
    expect(mocks.prunePipRetention).toHaveBeenCalledTimes(1);
    expect(mocks.getDb).toHaveBeenCalledTimes(1);
    expect(mocks.logEvent).toHaveBeenCalledWith("maintenance.cleanup", expect.any(Object));
  });
});
