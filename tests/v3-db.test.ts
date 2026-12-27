import { beforeEach, describe, expect, it, vi } from "vitest";

const create = vi.hoisted(() => vi.fn());
vi.mock("@penny/db", () => ({ createPgClient: create }));

import {
  closeV3Databases,
  dbReady,
  requireV3Database,
  v3Database,
  v3OwnerDatabase,
  v3WorkspaceId,
} from "@/server/v3/db";

const request = (headers: Record<string, string> = {}) =>
  new Request("http://localhost/api/v3/today", { headers });

beforeEach(() => {
  create.mockReset();
  delete process.env.PENNY_DATABASE_URL;
  delete process.env.PENNY_DATABASE_APP_URL;
  delete process.env.PENNY_WORKSPACE_ID;
  delete process.env.PENNY_DB_POOL;
  delete process.env.PENNY_DB_OWNER_POOL;
  delete globalThis.__pennyV3Db;
  delete globalThis.__pennyV3OwnerDb;
});

describe("v3 server database helper", () => {
  it("has no owner client without a URL", () => {
    expect(v3OwnerDatabase()).toBeNull();
  });

  it("returns null without a URL and creates one cached client with a URL", () => {
    expect(v3Database()).toBeNull();

    process.env.PENNY_DATABASE_URL = "postgres://penny@localhost/penny";
    process.env.PENNY_DB_POOL = "3";
    const client = { get: vi.fn() };
    create.mockReturnValue(client);

    expect(v3Database()).toBe(client);
    expect(v3Database()).toBe(client);
    expect(create).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledWith({
      connectionString: "postgres://penny@localhost/penny",
      max: 3,
      applicationName: "penny-v3-api",
    });
  });

  it("requireV3Database fails closed and returns the configured client", () => {
    expect(() => requireV3Database()).toThrow();
    try {
      requireV3Database();
    } catch (error) {
      expect(error).toMatchObject({ status: 503, code: "postgres_not_configured" });
    }

    process.env.PENNY_DATABASE_URL = "postgres://penny@localhost/penny";
    const client = { get: vi.fn() };
    create.mockReturnValue(client);
    expect(requireV3Database()).toBe(client);
  });

  it("defaults the pool size to 8 when no override is set", () => {
    process.env.PENNY_DATABASE_URL = "postgres://penny@localhost/penny";
    delete process.env.PENNY_DB_POOL;
    create.mockReturnValue({});
    v3Database();
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ max: 8, applicationName: "penny-v3-api" }),
    );
  });

  it("prefers the app URL, caches the owner pool and closes both", async () => {
    process.env.PENNY_DATABASE_URL = "postgres://owner@localhost/penny";
    process.env.PENNY_DATABASE_APP_URL = "postgres://app@localhost/penny";
    const app = { get: vi.fn(), close: vi.fn().mockResolvedValue(undefined) };
    const owner = { get: vi.fn(), close: vi.fn().mockResolvedValue(undefined) };
    const app2 = { get: vi.fn(), close: vi.fn().mockResolvedValue(undefined) };
    create.mockReturnValueOnce(app).mockReturnValueOnce(owner).mockReturnValueOnce(app2);
    expect(v3Database()).toBe(app);
    expect(v3OwnerDatabase()).toBe(owner);
    expect(v3OwnerDatabase()).toBe(owner);
    process.env.PENNY_DATABASE_APP_URL = "postgres://app2@localhost/penny";
    expect(v3Database()).toBe(app2);
    await closeV3Databases();
    expect(app2.close).toHaveBeenCalled();
    expect(owner.close).toHaveBeenCalled();
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ connectionString: "postgres://owner@localhost/penny", max: 2 }),
    );
  });

  it("requires a numeric workspace header and never falls back to the env or 1", () => {
    expect(v3WorkspaceId(request({ "x-workspace-id": "42" }))).toBe("42");
    const missingHeaders: Array<Record<string, string>> = [
      { "x-workspace-id": "nope" },
      { "x-workspace-id": "" },
      {},
    ];
    for (const headers of missingHeaders) {
      expect(() => v3WorkspaceId(request(headers))).toThrow(/Workspace access denied/);
    }
    process.env.PENNY_WORKSPACE_ID = "7";
    expect(() => v3WorkspaceId(request())).toThrow(/Workspace access denied/);
    expect(v3WorkspaceId(request({ "x-workspace-id": "9" }))).toBe("9");
    expect(() => v3WorkspaceId(request({ "x-workspace-id": "abc" }))).toThrow(
      /Workspace access denied/,
    );
  });

  it("falls back to default pool sizes for invalid overrides", () => {
    process.env.PENNY_DATABASE_URL = "postgres://penny@localhost/penny";
    create.mockReturnValue({});

    process.env.PENNY_DB_POOL = "0";
    v3Database();
    expect(create).toHaveBeenLastCalledWith(expect.objectContaining({ max: 8 }));

    delete globalThis.__pennyV3Db;
    process.env.PENNY_DB_POOL = "not-a-number";
    v3Database();
    expect(create).toHaveBeenLastCalledWith(expect.objectContaining({ max: 8 }));

    process.env.PENNY_DB_OWNER_POOL = "5";
    v3OwnerDatabase();
    expect(create).toHaveBeenLastCalledWith(expect.objectContaining({ max: 5 }));

    delete globalThis.__pennyV3OwnerDb;
    process.env.PENNY_DB_OWNER_POOL = "-2";
    v3OwnerDatabase();
    expect(create).toHaveBeenLastCalledWith(expect.objectContaining({ max: 2 }));
  });

  describe("dbReady", () => {
    it("reports not configured without a database URL", async () => {
      expect(await dbReady()).toEqual({ ok: false, code: "postgres_not_configured" });
    });

    it("round-trips SELECT 1 and reports latency", async () => {
      process.env.PENNY_DATABASE_URL = "postgres://penny@localhost/penny";
      const query = vi.fn().mockResolvedValue({ rows: [{ ok: 1 }] });
      create.mockReturnValue({ query });
      const result = await dbReady();
      expect(result).toMatchObject({ ok: true, code: "ok" });
      expect(typeof result.latencyMs).toBe("number");
      expect(query).toHaveBeenCalledWith("SELECT 1");
    });

    it("reports an unavailable database when the query fails or times out", async () => {
      process.env.PENNY_DATABASE_URL = "postgres://penny@localhost/penny";
      create.mockReturnValue({ query: vi.fn().mockRejectedValue(new Error("connection refused")) });
      expect(await dbReady()).toEqual({ ok: false, code: "db_unavailable" });

      delete globalThis.__pennyV3Db;
      create.mockReturnValue({ query: vi.fn(() => new Promise(() => {})) });
      expect(await dbReady(5)).toEqual({ ok: false, code: "db_unavailable" });
    });
  });
});
