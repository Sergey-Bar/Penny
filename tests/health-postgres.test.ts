import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// v3: liveness must notice PostgreSQL being down, with a short timeout so the 5-second Docker
// HEALTHCHECK still gets an answer.
const pg = vi.hoisted(() => ({ client: null as { query: () => Promise<unknown> } | null }));
vi.mock("@/server/v3/db", () => ({ v3Database: () => pg.client }));

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "penny-health-pg-"));
process.env.PENNY_DATA_DIR = dir;
let health: typeof import("@/app/api/health/route");

beforeAll(async () => {
  (await import("@/server/db")).getDb();
  health = await import("@/app/api/health/route");
});

afterAll(async () => {
  (await import("@/server/db")).closeDb();
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
});

beforeEach(() => {
  pg.client = null;
  vi.useRealTimers();
});

describe("health with PostgreSQL", () => {
  it("is 200 and ok without v3, and with a reachable PostgreSQL", async () => {
    let res = await health.GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, hasDb: true });

    pg.client = { query: async () => ({ rows: [{ "?column?": 1 }] }) };
    res = await health.GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true });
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
    const pending = health.GET();
    await vi.advanceTimersByTimeAsync(2_500);
    expect((await pending).status).toBe(503);
  });
});
