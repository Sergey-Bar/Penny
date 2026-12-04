import Database from "better-sqlite3";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "penny-health-"));
process.env.PENNY_DATA_DIR = dir;
const previousBackend = process.env.PENNY_BACKEND_V2;
process.env.PENNY_BACKEND_V2 = "off";

let health: typeof import("@/app/api/health/route");
let ready: typeof import("@/app/api/health/ready/route");

beforeAll(async () => {
  const db = (await import("@/server/db")).getDb();
  const { runMigrations } = await import("@/server/db/migrate");
  runMigrations(db);
  health = await import("@/app/api/health/route");
  ready = await import("@/app/api/health/ready/route");
});

afterAll(async () => {
  const { closeDb } = await import("@/server/db");
  closeDb();
  if (previousBackend === undefined) delete process.env.PENNY_BACKEND_V2;
  else process.env.PENNY_BACKEND_V2 = previousBackend;
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
});

describe("health probes", () => {
  it("keeps liveness light and runs quick_check only in readiness", async () => {
    const pragma = vi.spyOn(Database.prototype, "pragma");
    try {
      const live = await health.GET();
      expect(live.status).toBe(200);
      expect(await live.json()).toMatchObject({ ok: true, hasDb: true });
      expect(pragma.mock.calls.some(([name]) => name === "quick_check")).toBe(false);

      const deep = await ready.GET();
      expect(deep.status).toBe(200);
      expect(await deep.json()).toMatchObject({ ok: true, code: "ok" });
      expect(pragma.mock.calls.some(([name]) => name === "quick_check")).toBe(true);
    } finally {
      pragma.mockRestore();
    }
  });
});
