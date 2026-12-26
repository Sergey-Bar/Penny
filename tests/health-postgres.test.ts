import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// Liveness must notice PostgreSQL being down, with a short timeout so the Docker HEALTHCHECK
// still gets an answer. It never touches the legacy SQLite file.
const pg = vi.hoisted(() => ({
  client: null as {
    query: (sql: string) => Promise<{ rows?: Record<string, unknown>[] }>;
  } | null,
}));
vi.mock("@/server/v3/db", () => ({ v3Database: () => pg.client }));

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "penny-health-pg-"));
process.env.PENNY_DATA_DIR = dir;
let health: typeof import("@/app/api/health/route");

beforeAll(async () => {
  health = await import("@/app/api/health/route");
});

afterAll(() => {
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
});

describe("health with PostgreSQL", () => {
  it("is 503 without PostgreSQL and 200 when the database answers", async () => {
    let res = await health.GET();
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ ok: false, hasDb: false });

    pg.client = { query: async () => ({ rows: [{ hasDb: true }] }) };
    res = await health.GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, hasDb: true });
  });

  it("is 503 when PostgreSQL refuses, with the same three fields", async () => {
    pg.client = { query: async () => Promise.reject(new Error("ECONNREFUSED")) };
    const res = await health.GET();
    expect(res.status).toBe(503);
    const body = (await res.json()) as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual(["hasDb", "ok", "version"]);
    expect(body.ok).toBe(false);
  });

  it("is 503 when PostgreSQL hangs past the timeout", async () => {
    vi.useFakeTimers();
    pg.client = { query: () => new Promise(() => {}) };
    try {
      const pending = health.GET();
      await vi.advanceTimersByTimeAsync(2_500);
      expect((await pending).status).toBe(503);
    } finally {
      vi.useRealTimers();
      pg.client = null;
    }
  });
});
