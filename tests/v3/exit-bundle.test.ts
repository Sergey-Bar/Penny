import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const jobs = vi.hoisted(() => ({ send: vi.fn(async () => undefined) }));
vi.mock("@/server/v3/jobs", () => ({ sendExportBundleJob: jobs.send }));

import {
  MAX_ACTIVE_EXPORT_JOBS,
  addWorkspaceMember,
  authenticatePlatformUser,
  buildExitBundle,
  completeExportJob,
  createAccount,
  createExportJob,
  createManualTransaction,
  createPlatformUser,
  failExportJob,
  getExportJob,
  listExportJobs,
  markExportJobRunning,
  previewExitBundle,
  sha256Hex,
  type SqlClient,
} from "../../packages/db/src";
import { callRoute, readJson } from "./helpers/api";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./helpers/postgres";

describe("Exit bundle export", () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "penny-exit-bundle-"));
  let testDb: TestDatabase;
  let client: SqlClient;
  let adminToken: string;
  let editorToken: string;

  const headers = (token: string, workspaceId = "1") => ({
    "content-type": "application/json",
    "x-workspace-id": workspaceId,
    "x-penny-user": "owner",
    cookie: `penny-user=${token}`,
  });

  beforeAll(async () => {
    process.env.PENNY_DATA_DIR = dataDir;
    testDb = await createTestDatabase("penny_exit_bundle");
    client = testDb.owner;
    await client.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
    await client.query("INSERT INTO workspaces (id, name, slug) VALUES (2, 'Other', 'other')");
    await client.query("INSERT INTO workspaces (id, name, slug) VALUES (3, 'Limit', 'limit')");

    await createPlatformUser(client, {
      name: "Owner",
      username: "owner",
      password: "a-long-owner-password",
      admin: true,
    });
    const editorId = await createPlatformUser(client, {
      name: "Editor",
      username: "editor",
      password: "a-long-editor-password",
    });
    await addWorkspaceMember(client, editorId, 1, "editor");
    const adminLogin = await authenticatePlatformUser(client, {
      username: "owner",
      password: "a-long-owner-password",
      ip: "10.0.3.1",
      meta: { userAgent: "test" },
    });
    const editorLogin = await authenticatePlatformUser(client, {
      username: "editor",
      password: "a-long-editor-password",
      ip: "10.0.3.2",
      meta: { userAgent: "test" },
    });
    if (!("token" in adminLogin) || !("token" in editorLogin)) throw new Error("login failed");
    adminToken = adminLogin.token;
    editorToken = editorLogin.token;

    const account = await createAccount(client, "1", { label: "Cash", kind: "bank" });
    await createManualTransaction(client, "1", {
      accountNumber: account.number,
      date: "2026-12-01",
      description: "Test purchase",
      amount: "10.00",
      kind: "expense",
    });
    await client.query(
      `INSERT INTO document_inbox
         (workspace_id, file_name, original_name, mime, size, sha256, kind, status)
       VALUES (1, 'receipt.pdf', 'receipt.pdf', 'application/pdf', 10, 'abc123', 'receipt', 'pending')`,
    );
    await client.query(
      `INSERT INTO bank_credentials (workspace_id, provider, label, credentials_encrypted, iv, auth_tag)
       VALUES (1, 'test-bank', 'leaky-secret-label', $1, $2, $3)`,
      [Buffer.from("top-secret-ciphertext"), Buffer.from("iv-1234"), Buffer.from("tag-1234")],
    );

    process.env.PENNY_DATABASE_URL = testDb.url;
    delete process.env.PENNY_DATABASE_APP_URL;
  });

  afterAll(async () => {
    const { closeV3Databases } = await import("@/server/v3/db");
    await closeV3Databases();
    delete process.env.PENNY_DATABASE_URL;
    delete process.env.PENNY_DATA_DIR;
    await testDb?.close();
    await stopSharedPostgres();
    fs.rmSync(dataDir, { recursive: true, force: true });
  });

  beforeEach(() => {
    jobs.send.mockClear();
  });

  it("previews row counts, document records and exclusions without writing", async () => {
    const preview = await previewExitBundle(client, "1");
    expect(preview.format).toBe("penny-workspace-v3");
    expect(preview.tables).toEqual(
      expect.arrayContaining([
        { table: "accounts", rows: 1 },
        { table: "transactions", rows: 1 },
        { table: "document_inbox", rows: 1 },
      ]),
    );
    expect(preview.documents).toBe(1);
    expect(preview.totalRows).toBeGreaterThanOrEqual(3);
    expect(preview.excluded).toEqual(
      expect.arrayContaining(["bank_credentials", "device_tokens", "export_jobs"]),
    );
    expect(preview.tables.some((row) => row.table === "bank_credentials")).toBe(false);
    expect(preview.tables.some((row) => row.table === "export_jobs")).toBe(false);
  });

  it("builds a manifest with counts, checksum and no secrets", async () => {
    const bundle = await buildExitBundle(client, "1", "owner");
    expect(bundle.format).toBe("penny-exit-v1");
    expect(bundle.manifest).toMatchObject({
      format: "penny-exit-v1",
      version: 1,
      workspaceId: "1",
      requestedBy: "owner",
      documents: 1,
    });
    expect(bundle.manifest.tables.transactions).toBe(1);
    expect(bundle.manifest.tables.accounts).toBe(1);
    expect(bundle.manifest.totalRows).toBeGreaterThanOrEqual(3);
    expect(bundle.manifest.dataSha256).toBe(sha256Hex(JSON.stringify(bundle.data)));
    expect(bundle.manifest.excluded).toContain("bank_credentials");
    const serialized = JSON.stringify(bundle);
    expect(serialized).not.toContain("top-secret-ciphertext");
    expect(serialized).not.toContain("leaky-secret-label");
    expect(serialized).not.toMatch(/pnd_|token_hash|public_key|encrypted/);
  });

  it("runs the export job to a signed-on-disk bundle once and audits it", async () => {
    const queued = await createExportJob(client, "1", "owner");
    expect(queued.status).toBe("queued");
    expect(await getExportJob(client, "2", queued.id)).toBeNull();
    expect((await listExportJobs(client, "2")).some((job) => job.id === queued.id)).toBe(false);

    // A job that is already running is not claimed twice by the worker.
    const alreadyRunning = await createExportJob(client, "1", "owner");
    expect((await markExportJobRunning(client, "1", alreadyRunning.id))?.status).toBe("running");
    expect(await markExportJobRunning(client, "1", alreadyRunning.id)).toBeNull();
    await failExportJob(client, "1", alreadyRunning.id, "stopped in test");

    const { runExitBundleJob, exportStorageDir, exportFilePath } =
      await import("@/server/v3/exit-bundle");
    const done = await runExitBundleJob(client, {
      jobId: queued.id,
      workspaceId: "1",
      requestedBy: "owner",
    });
    expect(done?.status).toBe("done");
    expect(done?.fileName).toMatch(/^penny-exit-1-\d{4}-\d{2}-\d{2}-\d+\.json$/);
    expect(done?.sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(done?.sizeBytes).toBeGreaterThan(0);
    expect(done?.manifest?.tables.transactions).toBe(1);
    const file = exportFilePath(done!.fileName!);
    expect(file?.startsWith(exportStorageDir())).toBe(true);
    const bytes = fs.readFileSync(file!);
    expect(sha256Hex(bytes)).toBe(done?.sha256);
    expect(Buffer.byteLength(bytes)).toBe(done?.sizeBytes);
    const parsed = JSON.parse(bytes.toString("utf8")) as { manifest: { totalRows: number } };
    expect(parsed.manifest.totalRows).toBe(done?.manifest?.totalRows);

    // A second run of the same job is a no-op.
    expect(
      await runExitBundleJob(client, {
        jobId: queued.id,
        workspaceId: "1",
        requestedBy: "owner",
      }),
    ).toBeNull();
    const auditRow = await client.get<{ actor: string; action: string }>(
      "SELECT actor, action FROM audit_log WHERE entity_type = 'export_jobs' AND entity_id = $1 ORDER BY id DESC LIMIT 1",
      [String(queued.id)],
    );
    expect(auditRow?.action).toBe("data.export_bundle");
    expect(auditRow?.actor).toBeTruthy();
  });

  it("records failures and refuses to complete a job that is not running", async () => {
    const queued = await createExportJob(client, "1", "owner");
    expect(
      await completeExportJob(client, "1", queued.id, {
        fileName: "penny-exit-1-2026-12-22-999.json",
        sizeBytes: 1,
        sha256: "x",
        manifest: {
          format: "penny-exit-v1",
          version: 1,
          exportedAt: "2026-12-22T00:00:00.000Z",
          workspaceId: "1",
          requestedBy: "owner",
          tables: {},
          totalRows: 0,
          documents: 0,
          excluded: [],
          dataSha256: "y",
        },
      }),
    ).toBeNull();
    const failed = await failExportJob(client, "1", queued.id, "boom: " + "x".repeat(600));
    expect(failed?.status).toBe("failed");
    expect(failed?.error?.length).toBeLessThanOrEqual(500);
    const done = await createExportJob(client, "1", "owner");
    await markExportJobRunning(client, "1", done.id);
    await completeExportJob(client, "1", done.id, {
      fileName: "penny-exit-1-2026-12-22-998.json",
      sizeBytes: 1,
      sha256: "a".repeat(64),
      manifest: {
        format: "penny-exit-v1",
        version: 1,
        exportedAt: "2026-12-22T00:00:00.000Z",
        workspaceId: "1",
        requestedBy: "owner",
        tables: {},
        totalRows: 0,
        documents: 0,
        excluded: [],
        dataSha256: "y",
      },
    });
    expect(await failExportJob(client, "1", done.id, "late failure")).toBeNull();
  });

  it("caps active jobs per workspace", async () => {
    for (let i = 0; i < MAX_ACTIVE_EXPORT_JOBS; i += 1) await createExportJob(client, "3", "owner");
    await expect(createExportJob(client, "3", "owner")).rejects.toMatchObject({
      code: "conflict",
      status: 409,
    });
  });

  it("serves preview, queue, status and download routes with admin roles only", async () => {
    const previewRoute = await import("@/app/api/v3/data/export/preview/route");
    const jobsRoute = await import("@/app/api/v3/data/export/jobs/route");
    const jobRoute = await import("@/app/api/v3/data/export/jobs/[id]/route");
    const downloadRoute = await import("@/app/api/v3/data/export/jobs/[id]/download/route");

    const preview = await callRoute(previewRoute.GET, "/api/v3/data/export/preview", {
      headers: headers(adminToken),
    });
    expect(preview.status).toBe(200);
    expect((await readJson<{ documents: number }>(preview)).documents).toBe(1);

    const editorPreview = await callRoute(previewRoute.GET, "/api/v3/data/export/preview", {
      headers: headers(editorToken),
    });
    expect(editorPreview.status).toBe(403);

    const editorPost = await callRoute(jobsRoute.POST, "/api/v3/data/export/jobs", {
      method: "POST",
      headers: headers(editorToken),
    });
    expect(editorPost.status).toBe(403);

    const queued = await callRoute(jobsRoute.POST, "/api/v3/data/export/jobs", {
      method: "POST",
      headers: headers(adminToken),
    });
    expect(queued.status).toBe(202);
    const created = (await readJson<{ job: { id: number; status: string } }>(queued)).job;
    expect(created.status).toBe("queued");
    expect(jobs.send).toHaveBeenCalledWith({
      jobId: created.id,
      workspaceId: "1",
      requestedBy: "owner",
    });

    const listed = await callRoute(jobsRoute.GET, "/api/v3/data/export/jobs", {
      headers: headers(adminToken),
    });
    expect(listed.status).toBe(200);
    expect(
      (await readJson<{ jobs: Array<{ id: number }> }>(listed)).jobs.some(
        (job) => job.id === created.id,
      ),
    ).toBe(true);

    const crossWorkspace = await callRoute(jobRoute.GET, `/api/v3/data/export/jobs/${created.id}`, {
      headers: headers(adminToken, "2"),
      params: { id: String(created.id) },
    });
    expect(crossWorkspace.status).toBe(404);

    const { runExitBundleJob } = await import("@/server/v3/exit-bundle");
    const done = await runExitBundleJob(client, {
      jobId: created.id,
      workspaceId: "1",
      requestedBy: "owner",
    });
    expect(done?.status).toBe("done");

    const detail = await callRoute(jobRoute.GET, `/api/v3/data/export/jobs/${created.id}`, {
      headers: headers(adminToken),
      params: { id: String(created.id) },
    });
    expect(detail.status).toBe(200);
    expect((await readJson<{ job: { status: string } }>(detail)).job.status).toBe("done");

    const download = await callRoute(
      downloadRoute.GET,
      `/api/v3/data/export/jobs/${created.id}/download`,
      { headers: headers(adminToken), params: { id: String(created.id) } },
    );
    expect(download.status).toBe(200);
    expect(download.headers.get("x-penny-export-format")).toBe("penny-exit-v1");
    expect(download.headers.get("x-penny-export-sha256")).toBe(done?.sha256);
    expect(download.headers.get("content-disposition")).toContain(done!.fileName!);
    const body = await download.text();
    expect(sha256Hex(body)).toBe(done?.sha256);
    expect((JSON.parse(body) as { format: string }).format).toBe("penny-exit-v1");

    const pendingJob = await createExportJob(client, "1", "owner");
    const notReady = await callRoute(
      downloadRoute.GET,
      `/api/v3/data/export/jobs/${pendingJob.id}/download`,
      { headers: headers(adminToken), params: { id: String(pendingJob.id) } },
    );
    expect(notReady.status).toBe(409);

    const badId = await callRoute(jobRoute.GET, "/api/v3/data/export/jobs/nope", {
      headers: headers(adminToken),
      params: { id: "nope" },
    });
    expect(badId.status).toBe(400);

    const editorDownload = await callRoute(
      downloadRoute.GET,
      `/api/v3/data/export/jobs/${created.id}/download`,
      { headers: headers(editorToken), params: { id: String(created.id) } },
    );
    expect(editorDownload.status).toBe(403);
  });

  it("marks the job failed and returns 503 when the queue is unavailable", async () => {
    const jobsRoute = await import("@/app/api/v3/data/export/jobs/route");
    const { ApiError } = await import("@/server/lib/api-error");
    jobs.send.mockRejectedValueOnce(
      new ApiError("Background jobs failed", 503, "jobs_unavailable"),
    );
    const response = await callRoute(jobsRoute.POST, "/api/v3/data/export/jobs", {
      method: "POST",
      headers: headers(adminToken, "2"),
    });
    expect(response.status).toBe(503);
    const list = await listExportJobs(client, "2");
    expect(list[0]).toMatchObject({
      status: "failed",
      error: "Could not queue the export job",
    });
  });
});
