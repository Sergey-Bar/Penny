import { beforeEach, describe, expect, it, vi } from "vitest";

const calls: string[] = [];
let v3: () => Response;

beforeEach(() => {
  calls.length = 0;
  vi.resetModules();
  vi.stubGlobal("fetch", async (url: string) => {
    calls.push(url.replace(/^.*?\/api\//, "/api/"));
    return url.includes("/api/v3/") ? v3() : Response.json({ enabled: true, profile: {} });
  });
});

const failing = (code: string) => () => Response.json({ error: "x", code }, { status: 503 });

describe("business and tax screens without PostgreSQL", () => {
  it("move to the local database's routes, once, and link its CSV", async () => {
    v3 = failing("postgres_not_configured");
    const api = await import("@/lib/api/v3-business");
    await expect(api.getBusinessProfile()).resolves.toMatchObject({ enabled: true });
    await api.getTaxCenter();
    expect(calls).toEqual([
      "/api/v3/business/profile",
      "/api/business/profile",
      "/api/tax/summary",
    ]);
    expect(api.businessCsvUrl("2026-01-01", "2026-01-31")).toMatch(/^\/api\/business\?/);
  });

  it("never fall back when PostgreSQL exists but is down: that is another ledger", async () => {
    v3 = failing("db_unavailable");
    const api = await import("@/lib/api/v3-business");
    await expect(api.getTaxCenter()).rejects.toMatchObject({ code: "db_unavailable" });
    expect(calls).toEqual(["/api/v3/tax/summary"]);
    expect(api.businessCsvUrl("2026-01-01", "2026-01-31")).toMatch(/^\/api\/v3\/business\?/);
  });
});
