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

describe("PostgreSQL-only authentication guard", () => {
  it("never opens the legacy SQLite store for request auth, even with PENNY_V3=1", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "penny-v3-auth-guard-"));
    process.env.PENNY_DATA_DIR = dir;
    process.env.PENNY_V3 = "1";
    process.env.PENNY_DATABASE_URL = "postgres://penny@localhost:5432/penny";
    const { currentUser, requestAccessEnabled } = await import("@/server/lib/user-access").then(
      async (access) => ({
        ...access,
        requestAccessEnabled: (await import("@/server/lib/auth-headers")).requestAccessEnabled,
      }),
    );
    expect(currentUser(new Request("http://localhost"))).toBeNull();
    expect(requestAccessEnabled(new Request("http://localhost"))).toBe(false);
    expect(fs.existsSync(path.join(dir, "penny.db"))).toBe(false);
  });
});
