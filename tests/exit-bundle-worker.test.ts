import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  markExportJobRunning: vi.fn(),
  buildExitBundle: vi.fn(),
  completeExportJob: vi.fn(),
  failExportJob: vi.fn(),
  listExportJobs: vi.fn(),
  sha256Hex: vi.fn((value: string | Uint8Array) =>
    crypto.createHash("sha256").update(value).digest("hex"),
  ),
  sendTypedJobFromConnection: vi.fn(),
  exportBundleJob: { name: "export_bundle" },
}));

vi.mock("@penny/db", () => ({
  markExportJobRunning: db.markExportJobRunning,
  buildExitBundle: db.buildExitBundle,
  completeExportJob: db.completeExportJob,
  failExportJob: db.failExportJob,
  listExportJobs: db.listExportJobs,
  sha256Hex: db.sha256Hex,
  sendTypedJobFromConnection: db.sendTypedJobFromConnection,
  exportBundleJob: db.exportBundleJob,
}));

import { ApiError } from "@/server/lib/api-error";
import { sendExportBundleJob } from "@/server/v3/jobs";
import {
  exitBundleFileName,
  exportFilePath,
  exportStorageDir,
  runExitBundleJob,
} from "@/server/v3/exit-bundle";

const manifest = {
  format: "penny-exit-v1" as const,
  version: 1,
  exportedAt: "2026-12-22T10:00:00.000Z",
  workspaceId: "1",
  requestedBy: "owner",
  tables: { transactions: 1 },
  totalRows: 1,
  documents: 0,
  excluded: ["bank_credentials"],
  dataSha256: "a".repeat(64),
};

const job = (id: number) => ({
  id,
  workspaceId: "1",
  requestedBy: "owner",
  status: "running",
  format: "penny-exit-v1",
  fileName: null,
  sizeBytes: null,
  sha256: null,
  manifest: null,
  error: null,
  createdAt: "2026-12-22T10:00:00.000Z",
  startedAt: "2026-12-22T10:00:00.000Z",
  finishedAt: null,
});

describe("Exit bundle worker module", () => {
  let dataDir = "";

  beforeEach(() => {
    dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "penny-exit-worker-"));
    process.env.PENNY_DATA_DIR = dataDir;
    for (const fn of Object.values(db)) {
      if (typeof fn === "function" && "mockReset" in fn) fn.mockReset();
    }
    db.sha256Hex.mockImplementation((value: string | Uint8Array) =>
      crypto.createHash("sha256").update(value).digest("hex"),
    );
    db.listExportJobs.mockResolvedValue([]);
  });

  afterEach(() => {
    delete process.env.PENNY_DATA_DIR;
    fs.rmSync(dataDir, { recursive: true, force: true });
  });

  it("keeps bundle files and names inside the export directory", () => {
    expect(exportStorageDir()).toBe(path.join(dataDir, "exports", "v3"));
    expect(exitBundleFileName("1", 7, "2026-12-22")).toBe("penny-exit-1-2026-12-22-7.json");
    expect(exportFilePath("penny-exit-1-2026-12-22-7.json")).toBe(
      path.join(dataDir, "exports", "v3", "penny-exit-1-2026-12-22-7.json"),
    );
    expect(exportFilePath("../escape.json")).toBeNull();
    expect(exportFilePath("penny-exit-1-2026-12-22-7.json.tmp")).toBeNull();
  });

  it("does nothing when the job was already claimed or finished", async () => {
    db.markExportJobRunning.mockResolvedValue(null);
    await expect(runExitBundleJob({} as never, { jobId: 1, workspaceId: "1" })).resolves.toBeNull();
    expect(db.buildExitBundle).not.toHaveBeenCalled();
  });

  it("writes the bundle atomically, records its checksum and prunes old files", async () => {
    db.markExportJobRunning.mockResolvedValue(job(5));
    const bundle = {
      format: "penny-exit-v1" as const,
      version: 1 as const,
      manifest,
      data: { format: "penny-workspace-v3" as const, version: 1 as const, tables: {} },
    };
    db.buildExitBundle.mockResolvedValue(bundle);
    db.completeExportJob.mockImplementation(
      async (_c: unknown, _w: unknown, _id: unknown, result: Record<string, unknown>) => ({
        ...job(5),
        status: "done",
        ...result,
      }),
    );

    const dir = exportStorageDir();
    fs.mkdirSync(dir, { recursive: true });
    const oldFiles = [
      "penny-exit-1-2026-12-01-1.json",
      "penny-exit-1-2026-12-02-2.json",
      "penny-exit-1-2026-12-03-3.json",
    ];
    for (const name of oldFiles) fs.writeFileSync(path.join(dir, name), "old");
    db.listExportJobs.mockResolvedValue([
      { ...job(5), status: "done", fileName: "current.json" },
      { ...job(4), status: "done", fileName: oldFiles[0] },
      { ...job(3), status: "done", fileName: oldFiles[1] },
      { ...job(2), status: "done", fileName: oldFiles[2] },
      { ...job(1), status: "done", fileName: "../outside.json" },
      { ...job(0), status: "done", fileName: null },
      { ...job(-1), status: "failed", fileName: oldFiles[0] },
    ]);

    const result = await runExitBundleJob({} as never, {
      jobId: 5,
      workspaceId: "1",
      requestedBy: "owner",
    });
    expect(result?.status).toBe("done");
    expect(db.buildExitBundle).toHaveBeenCalledWith({}, "1", "owner");
    const expectedBody = JSON.stringify(bundle);
    const expectedSha = crypto.createHash("sha256").update(expectedBody).digest("hex");
    expect(db.completeExportJob).toHaveBeenCalledWith({}, "1", 5, {
      fileName: "penny-exit-1-2026-12-22-5.json",
      sizeBytes: Buffer.byteLength(expectedBody, "utf8"),
      sha256: expectedSha,
      manifest,
      actor: "owner",
    });
    const written = path.join(dir, "penny-exit-1-2026-12-22-5.json");
    expect(fs.readFileSync(written, "utf8")).toBe(expectedBody);
    expect(fs.existsSync(`${written}.tmp`)).toBe(false);
    // The newest two old bundles stay next to the new one; the third oldest is removed.
    expect(fs.existsSync(path.join(dir, oldFiles[0]))).toBe(true);
    expect(fs.existsSync(path.join(dir, oldFiles[1]))).toBe(true);
    expect(fs.existsSync(path.join(dir, oldFiles[2]))).toBe(false);
  });

  it("defaults the actor to system and redacts the failure message", async () => {
    db.markExportJobRunning.mockResolvedValue(job(6));
    db.buildExitBundle.mockResolvedValue({
      format: "penny-exit-v1",
      version: 1,
      manifest,
      data: {},
    });
    db.completeExportJob.mockResolvedValue(null);
    await runExitBundleJob({} as never, { jobId: 6, workspaceId: "1" });
    expect(db.buildExitBundle).toHaveBeenCalledWith({}, "1", "system");

    db.markExportJobRunning.mockResolvedValue(job(7));
    db.buildExitBundle.mockRejectedValue(new Error("failed for user@example.com"));
    db.failExportJob.mockResolvedValue(job(7));
    await expect(runExitBundleJob({} as never, { jobId: 7, workspaceId: "1" })).rejects.toThrow(
      "failed for user@example.com",
    );
    expect(db.failExportJob).toHaveBeenCalledWith(
      {},
      "1",
      7,
      expect.not.stringContaining("user@example.com"),
    );
  });
});

describe("HTTP job sender", () => {
  const originalUrl = process.env.PENNY_DATABASE_URL;
  const originalAppUrl = process.env.PENNY_DATABASE_APP_URL;

  beforeEach(() => {
    delete process.env.PENNY_DATABASE_URL;
    delete process.env.PENNY_DATABASE_APP_URL;
    db.sendTypedJobFromConnection.mockReset();
    db.sendTypedJobFromConnection.mockResolvedValue("job-1");
  });

  afterEach(() => {
    if (originalUrl === undefined) delete process.env.PENNY_DATABASE_URL;
    else process.env.PENNY_DATABASE_URL = originalUrl;
    if (originalAppUrl === undefined) delete process.env.PENNY_DATABASE_APP_URL;
    else process.env.PENNY_DATABASE_APP_URL = originalAppUrl;
    vi.restoreAllMocks();
  });

  it("refuses when no database URL is configured", async () => {
    await expect(sendExportBundleJob({ jobId: 1, workspaceId: "1" })).rejects.toMatchObject({
      status: 503,
      code: "jobs_unavailable",
    });
  });

  it("sends the typed job through the owner URL with an idempotency key", async () => {
    process.env.PENNY_DATABASE_URL = "postgres://owner@localhost/penny";
    await sendExportBundleJob({ jobId: 1, workspaceId: "1", requestedBy: "owner" });
    expect(db.sendTypedJobFromConnection).toHaveBeenCalledWith("postgres://owner@localhost/penny", {
      definition: db.exportBundleJob,
      data: { jobId: 1, workspaceId: "1", requestedBy: "owner" },
      idempotencyKey: "export_bundle:1",
    });
  });

  it("maps a send failure to a service error and falls back to the app URL", async () => {
    process.env.PENNY_DATABASE_APP_URL = "postgres://app@localhost/penny";
    db.sendTypedJobFromConnection.mockRejectedValue(new Error("queue is down"));
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await expect(sendExportBundleJob({ jobId: 3, workspaceId: "1" })).rejects.toMatchObject({
      status: 503,
      code: "jobs_unavailable",
    });
    expect(db.sendTypedJobFromConnection).toHaveBeenCalledWith(
      "postgres://app@localhost/penny",
      expect.anything(),
    );
    expect(spy).toHaveBeenCalledWith(
      "[penny-jobs] could not queue export_bundle:",
      "queue is down",
    );
  });

  it("rethrows a typed ApiError unchanged", async () => {
    process.env.PENNY_DATABASE_URL = "postgres://owner@localhost/penny";
    const typed = new ApiError("already mapped", 409, "conflict");
    db.sendTypedJobFromConnection.mockRejectedValue(typed);
    await expect(sendExportBundleJob({ jobId: 4, workspaceId: "1" })).rejects.toBe(typed);
  });
});
