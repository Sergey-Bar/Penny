import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const originalDir = process.env.PENNY_DATA_DIR;

afterEach(() => {
  delete process.env.PENNY_V3;
  delete process.env.PENNY_DATABASE_URL;
  delete process.env.PENNY_DATABASE_APP_URL;
  if (originalDir === undefined) delete process.env.PENNY_DATA_DIR;
  else process.env.PENNY_DATA_DIR = originalDir;
});

describe("v3 SQLite authentication guard", () => {
  it("refuses to open the legacy SQLite auth store when PENNY_V3=1 and PostgreSQL is configured", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "penny-v3-auth-guard-"));
    process.env.PENNY_DATA_DIR = dir;
    process.env.PENNY_V3 = "1";
    process.env.PENNY_DATABASE_URL = "postgres://penny@localhost:5432/penny";
    const { accessEnabled } = await import("@/server/lib/user-access");
    expect(() => accessEnabled()).toThrow(/SQLite authentication is disabled in v3 mode/);
    expect(fs.existsSync(path.join(dir, "penny.db"))).toBe(false);
  });

  it("keeps the v2.2 rollback path usable without PENNY_V3=1", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "penny-v2-auth-"));
    process.env.PENNY_DATA_DIR = dir;
    delete process.env.PENNY_V3;
    const [{ accessEnabled }, { closeDb }] = await Promise.all([
      import("@/server/lib/user-access"),
      import("@/server/db"),
    ]);
    expect(accessEnabled()).toBe(false);
    closeDb();
  });
});
