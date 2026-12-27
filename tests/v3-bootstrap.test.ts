import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const runner = vi.hoisted(() => ({
  state: {} as Record<string, unknown>,
  resume: vi.fn(),
  start: vi.fn(),
  close: vi.fn(),
}));

vi.mock("@/server/v3/db", () => ({ v3OwnerDatabase: vi.fn() }));
vi.mock("@/server/db/encryption", () => ({ databaseKey: () => "a".repeat(64) }));
vi.mock("@/server/lib/data-dir", () => ({
  dataDir: () => process.env.PENNY_DATA_DIR ?? ".",
}));
vi.mock("@penny/db", () => ({
  runPostgresMigrations: vi.fn(),
  ensureWorkspace: vi.fn(),
  enableAppRole: vi.fn(),
  UpgradeRunner: class {
    state = runner.state;
    start = runner.start;
    resume = runner.resume;
    close = runner.close;
  },
}));

import { enableAppRole, ensureWorkspace, runPostgresMigrations } from "@penny/db";
import { v3OwnerDatabase } from "@/server/v3/db";

const db = {
  get: vi.fn(),
  all: vi.fn(),
  query: vi.fn(),
};

async function loadBootstrap() {
  vi.resetModules();
  return import("@/server/v3/bootstrap");
}

beforeEach(() => {
  vi.clearAllMocks();
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-bootstrap-"));
  delete process.env.PENNY_LEGACY_SQLITE_PATH;
  delete process.env.PENNY_DATABASE_APP_URL;
  vi.mocked(v3OwnerDatabase).mockReturnValue(db as never);
  vi.mocked(enableAppRole).mockResolvedValue(null);
  vi.mocked(runPostgresMigrations).mockResolvedValue({ applied: [], skipped: [] } as never);
  db.get.mockReset();
});

describe("v3 startup bootstrap", () => {
  it("switches requests to the limited app role once startup is done", async () => {
    process.env.PENNY_DATABASE_URL = "postgres://penny:owner@127.0.0.1:5432/penny";
    db.get.mockResolvedValueOnce({ id: "1" }).mockResolvedValueOnce({ workspace_id: "1" });
    vi.mocked(enableAppRole).mockResolvedValue("postgres://penny_app:x@127.0.0.1:5432/penny");
    const { bootstrapV3 } = await loadBootstrap();
    await bootstrapV3();
    expect(enableAppRole).toHaveBeenCalledWith(db, process.env.PENNY_DATABASE_URL);
    expect(process.env.PENNY_DATABASE_APP_URL).toBe("postgres://penny_app:x@127.0.0.1:5432/penny");
    delete process.env.PENNY_DATABASE_URL;
  });

  it("keeps an existing workspace and activates the one with data", async () => {
    db.get.mockResolvedValueOnce({ id: "1" }).mockResolvedValueOnce({ workspace_id: "2" });
    const { bootstrapV3 } = await loadBootstrap();
    const result = await bootstrapV3();
    expect(result.status).toBe("existing");
    expect(result.workspaceId).toBe("2");
    expect(process.env.PENNY_WORKSPACE_ID).toBe("2");
    expect(runPostgresMigrations).toHaveBeenCalled();
  });

  it("creates the first workspace on a fresh install", async () => {
    db.get.mockResolvedValue(undefined);
    vi.mocked(ensureWorkspace).mockResolvedValue({
      workspaceId: "1",
      profileId: "p1",
      categoriesCreated: 5,
    });
    const { bootstrapV3 } = await loadBootstrap();
    const result = await bootstrapV3();
    expect(result.status).toBe("created");
    expect(result.categoriesCreated).toBe(5);
    expect(fs.existsSync(path.join(process.env.PENNY_DATA_DIR!, "migration", "status.json"))).toBe(
      true,
    );
  });

  it("never opens a legacy SQLite file at runtime; the one-time import tool is separate", async () => {
    const source = path.join(process.env.PENNY_DATA_DIR!, "penny.db");
    fs.writeFileSync(source, "legacy");
    process.env.PENNY_LEGACY_SQLITE_PATH = source;
    vi.mocked(ensureWorkspace).mockResolvedValue({
      workspaceId: "1",
      profileId: "p1",
      categoriesCreated: 5,
    });
    db.get.mockResolvedValueOnce(undefined).mockResolvedValueOnce({ workspace_id: "1" });
    const { bootstrapV3 } = await loadBootstrap();
    const result = await bootstrapV3();
    expect(result.status).toBe("created");
    expect(result.migration).toBeUndefined();
    expect(runner.start).not.toHaveBeenCalled();
    expect(runner.resume).not.toHaveBeenCalled();
    expect(ensureWorkspace).toHaveBeenCalled();
  });

  it("does not call the legacy upgrade runner even on a failed legacy import state", async () => {
    const source = path.join(process.env.PENNY_DATA_DIR!, "penny.db");
    fs.writeFileSync(source, "legacy");
    process.env.PENNY_LEGACY_SQLITE_PATH = source;
    runner.state = {
      phase: "copy",
      status: "failed",
      error: { code: "COPY_FAILED", message: "copy exploded" },
    };
    vi.mocked(ensureWorkspace).mockResolvedValue({
      workspaceId: "2",
      profileId: "p2",
      categoriesCreated: 0,
    });
    db.get.mockResolvedValueOnce(undefined).mockResolvedValueOnce({ workspace_id: "2" });
    const { bootstrapV3 } = await loadBootstrap();
    const result = await bootstrapV3();
    expect(result.status).toBe("created");
    expect(result.workspaceId).toBe("2");
    expect(runner.start).not.toHaveBeenCalled();
    expect(runner.close).not.toHaveBeenCalled();
  });
});
