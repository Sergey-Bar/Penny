import { afterEach, expect, it, vi } from "vitest";
import { createUser, newSession } from "@/server/lib/user-access";
import { GET as sqliteSummary } from "@/app/api/tax/summary/route";
import { GET as v3Summary } from "@/app/api/v3/tax/summary/route";
import { getTaxCenter, createTaxLot, sellTaxLots, createTaxDividend } from "@/lib/api/v3-business";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("loads the signed-in SQLite tax ledger without probing a PostgreSQL session", async () => {
  vi.stubEnv("PENNY_DATABASE_URL", "");
  vi.stubEnv("PENNY_DATABASE_APP_URL", "");
  const id = await createUser("Fixture", "fixture-tax", "synthetic-test-only", true);
  const cookie = "penny-user=" + (await newSession(id));
  const request = (path: string) =>
    new Request("http://localhost" + path, { headers: { cookie, "x-workspace-id": "1" } });
  // A local login is not a v3 session. A 401 must never trigger cross-ledger fallback.
  const rejected = await v3Summary(request("/api/v3/tax/summary"));
  expect(rejected.status).toBe(401);
  const seen: string[] = [];
  vi.stubGlobal("fetch", async (path: string) => {
    seen.push(path);
    return path === "/api/tax/summary" ? sqliteSummary(request(path)) : v3Summary(request(path));
  });
  await expect(getTaxCenter("sqlite")).resolves.toMatchObject({
    lots: [],
    sales: [],
    dividends: [],
  });
  expect(seen).toEqual(["/api/tax/summary"]);
});

it.each(["sqlite", "v3"] as const)("keeps %s writes on the selected backend", async (mode) => {
  const seen: string[] = [];
  vi.stubGlobal("fetch", async (path: string, init: RequestInit) => {
    seen.push(init.method + " " + path);
    return Response.json({});
  });
  await createTaxLot({}, mode);
  await sellTaxLots({}, mode);
  await createTaxDividend({}, mode);
  const base = mode === "sqlite" ? "/api/tax/" : "/api/v3/tax/";
  expect(seen).toEqual(["lots", "sales", "dividends"].map((name) => "POST " + base + name));
});

it.each([401, 403])(
  "never retries a denied local read against a different ledger (%i)",
  async (status) => {
    const fetch = vi.fn(async () => Response.json({ code: "unauthorized" }, { status }));
    vi.stubGlobal("fetch", fetch);
    await expect(getTaxCenter("sqlite")).rejects.toMatchObject({ status });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith("/api/tax/summary", expect.anything());
  },
);
