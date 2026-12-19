import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const spawnSync = vi.hoisted(() => vi.fn());
vi.mock("node:child_process", () => ({ spawnSync }));

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "penny-pg-dump-"));
const binDir = fs.mkdtempSync(path.join(os.tmpdir(), "penny-pg-bin-"));

beforeEach(() => {
  spawnSync.mockReset();
  process.env.PENNY_DATA_DIR = dataDir;
  process.env.PENNY_PG_BIN_DIR = binDir;
  process.env.PENNY_DATABASE_URL = "postgres://penny:secret@localhost:5432/penny";
});

afterEach(() => {
  delete process.env.PENNY_PG_BIN_DIR;
  delete process.env.PENNY_DATABASE_URL;
});

describe("postgres pre-delete dump", () => {
  it("does nothing when the desktop pg_dump or URL is not configured", async () => {
    const { dumpPostgres } = await import("@/server/v3/pg-dump");
    delete process.env.PENNY_PG_BIN_DIR;
    expect(dumpPostgres("wipe")).toBeNull();
    process.env.PENNY_PG_BIN_DIR = binDir;
    delete process.env.PENNY_DATABASE_URL;
    expect(dumpPostgres("wipe")).toBeNull();
  });

  it("runs pg_dump with the password in the environment and returns the file", async () => {
    const { dumpPostgres } = await import("@/server/v3/pg-dump");
    spawnSync.mockReturnValue({ status: 0 });
    const target = dumpPostgres("wipe");
    expect(target).toMatch(/backups[\\/]postgres[\\/]penny-pg-.*-wipe\.dump$/);
    expect(fs.existsSync(path.dirname(target!))).toBe(true);
    const [exe, args, options] = spawnSync.mock.calls[0];
    expect(exe).toBe(path.join(binDir, process.platform === "win32" ? "pg_dump.exe" : "pg_dump"));
    expect(args).toEqual([
      "--dbname",
      "postgres://penny@localhost:5432/penny",
      "-Fc",
      "-f",
      target,
    ]);
    expect(options.env.PGPASSWORD).toBe("secret");
  });

  it("removes the partial dump and fails closed when pg_dump fails", async () => {
    const { dumpPostgres } = await import("@/server/v3/pg-dump");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    spawnSync.mockReturnValue({ status: 1, stderr: "boom" });
    try {
      expect(() => dumpPostgres("wipe")).toThrow(/Could not back up the database first/);
      expect(log).toHaveBeenCalled();
    } finally {
      log.mockRestore();
    }
  });
});
