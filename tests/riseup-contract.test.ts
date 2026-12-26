import { describe, expect, it, vi } from "vitest";
import {
  RISEUP_DENIED_TOOLS,
  RISEUP_ENDPOINTS,
  RISEUP_ENDPOINT_SCOPES,
  RISEUP_FORBIDDEN_SCOPES,
  RISEUP_MAX_BALANCE_HISTORY_DAYS,
  RISEUP_MAX_MONTHS_BACK,
  RISEUP_OPTIONAL_SCOPES,
  RISEUP_READ_SCOPES,
  RiseUpClient,
  RiseUpError,
  assertRiseupScopeAllowed,
} from "@/server/riseup/client";
import { readRiseUpSnapshot } from "@/server/riseup/sync";

const TOKEN = "riseup_pat_test_only_not_a_real_token_000000";

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

function fakeFetch(handler: (url: URL) => Response) {
  const calls: { url: string; auth: string | null }[] = [];
  const fn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const headers = new Headers(init?.headers);
    calls.push({ url: url.toString(), auth: headers.get("authorization") });
    return handler(url);
  });
  return { fetch: fn as unknown as typeof fetch, calls };
}

describe("RiseUp read contract", () => {
  it("declares every read endpoint with a read scope and never a write scope", () => {
    expect(Object.keys(RISEUP_ENDPOINTS).sort()).toEqual(
      [
        "budget",
        "balancesCurrent",
        "balancesFuture",
        "balancesHistory",
        "benchmarks",
        "cashflowSummary",
        "investments",
        "latestVersion",
        "loans",
        "mortgages",
        "recurringCharges",
        "savings",
        "transactions",
      ].sort(),
    );
    for (const scope of Object.values(RISEUP_ENDPOINT_SCOPES)) {
      expect(RISEUP_READ_SCOPES).toContain(scope);
      expect(scope.endsWith(":read")).toBe(true);
    }
    expect(RISEUP_FORBIDDEN_SCOPES).toEqual(["budget:write"]);
    expect(RISEUP_OPTIONAL_SCOPES).toEqual(["benchmarks:read"]);
    expect(RISEUP_MAX_MONTHS_BACK).toBe(24);
    expect(RISEUP_MAX_BALANCE_HISTORY_DAYS).toBe(90);
    expect(() => assertRiseupScopeAllowed("budget:write")).toThrow(RiseUpError);
    expect(() => assertRiseupScopeAllowed("budget:read")).not.toThrow();
    expect(() => assertRiseupScopeAllowed("transactions:write")).toThrow(RiseUpError);
    expect(RISEUP_DENIED_TOOLS).toContain("get_riseup_context");
    expect(RISEUP_DENIED_TOOLS).toContain("send_riseup_feedback");
  });

  const cases: {
    name: string;
    call: (client: RiseUpClient) => Promise<unknown>;
    path: string;
    scope: string;
  }[] = [
    {
      name: "budget",
      call: (c) => c.budget("2026-12"),
      path: "/api/external/budget/2026-12",
      scope: "budget:read",
    },
    {
      name: "budget with months",
      call: (c) => c.budget("2026-12", 3),
      path: "/api/external/budget/2026-12/3",
      scope: "budget:read",
    },
    {
      name: "cashflow summary",
      call: (c) => c.cashflowSummary(24),
      path: "/api/external/cashflow-summary?monthsBack=24",
      scope: "budget:read",
    },
    {
      name: "recurring charges",
      call: (c) => c.recurringCharges(),
      path: "/api/external/recurring-charges",
      scope: "budget:read",
    },
    {
      name: "current balances",
      call: (c) => c.balancesCurrent(),
      path: "/api/external/balances/current",
      scope: "balances:read",
    },
    {
      name: "balance history",
      call: (c) => c.balancesHistory(90),
      path: "/api/external/balances/history?days=90",
      scope: "balances:read",
    },
    {
      name: "future balances",
      call: (c) => c.balancesFuture(12),
      path: "/api/external/balances/future?monthsBack=12",
      scope: "balances:read",
    },
    {
      name: "mortgages",
      call: (c) => c.mortgages(),
      path: "/api/external/mortgages",
      scope: "mortgages:read",
    },
    { name: "loans", call: (c) => c.loans(), path: "/api/external/loans", scope: "loans:read" },
    {
      name: "savings",
      call: (c) => c.savings(),
      path: "/api/external/savings",
      scope: "savings-investments:read",
    },
    {
      name: "investments",
      call: (c) => c.investments(),
      path: "/api/external/investments",
      scope: "savings-investments:read",
    },
    {
      name: "benchmarks (opt-in)",
      call: (c) => c.benchmarks(true),
      path: "/api/external/benchmarks",
      scope: "benchmarks:read",
    },
    {
      name: "latest version",
      call: (c) => c.latestVersion("v3"),
      path: "/api/external/latest-version?since=v3",
      scope: "budget:read",
    },
  ];

  for (const testCase of cases) {
    it(`fetches ${testCase.name} from its documented read endpoint`, async () => {
      const { fetch, calls } = fakeFetch(() =>
        jsonResponse(
          {
            ok: true,
            _meta: {
              source: "riseup-external-api",
              lastUpdated: "2026-12-23",
              createdAt: "2026-12-20",
            },
          },
          200,
          {
            "x-riseup-token-ref": `ref-${testCase.name}`,
          },
        ),
      );
      const client = new RiseUpClient({ apiToken: TOKEN }, fetch);
      const result = (await testCase.call(client)) as {
        data: unknown;
        meta: { tokenRef: string | null; source: string | null };
      };
      expect(result.data).toEqual({
        ok: true,
        _meta: {
          source: "riseup-external-api",
          lastUpdated: "2026-12-23",
          createdAt: "2026-12-20",
        },
      });
      expect(result.meta.tokenRef).toBe(`ref-${testCase.name}`);
      expect(calls[0].url).toBe(`https://input.riseup.co.il${testCase.path}`);
      expect(calls[0].auth).toBe(`Bearer ${TOKEN}`);
    });

    it(`reports a missing ${testCase.scope} scope for ${testCase.name}`, async () => {
      const { fetch } = fakeFetch(() => new Response("", { status: 403 }));
      const client = new RiseUpClient({ apiToken: TOKEN }, fetch);
      await expect(testCase.call(client)).rejects.toMatchObject({
        code: "forbidden",
        message: expect.stringContaining(testCase.scope),
      });
    });
  }

  it("keeps benchmarks off by default", async () => {
    const { fetch, calls } = fakeFetch(() => jsonResponse({}));
    const client = new RiseUpClient({ apiToken: TOKEN }, fetch);
    await expect(client.benchmarks(false)).rejects.toMatchObject({ code: "bad_request" });
    expect(calls).toHaveLength(0);
  });

  it("validates range arguments before any network call", async () => {
    const { fetch, calls } = fakeFetch(() => jsonResponse({}));
    const client = new RiseUpClient({ apiToken: TOKEN }, fetch);
    await expect(client.budget("current")).rejects.toMatchObject({ code: "bad_request" });
    await expect(client.budget("2026-12", 25)).rejects.toMatchObject({ code: "bad_request" });
    await expect(client.cashflowSummary(0)).rejects.toMatchObject({ code: "bad_request" });
    await expect(client.balancesHistory(91)).rejects.toMatchObject({ code: "bad_request" });
    await expect(client.balancesFuture(1.5)).rejects.toMatchObject({ code: "bad_request" });
    await expect(client.latestVersion("bad token!")).rejects.toMatchObject({ code: "bad_request" });
    expect(calls).toHaveLength(0);
  });

  it("reports partial data when one scope is missing without stopping other scopes", async () => {
    const { fetch } = fakeFetch((url) => {
      if (url.pathname.includes("/mortgages")) return new Response("", { status: 403 });
      return jsonResponse({ ok: true, _meta: { source: "riseup-external-api" } });
    });
    const snapshot = await readRiseUpSnapshot(1, { apiToken: TOKEN }, { fetchImpl: fetch });
    expect(snapshot.ok).toBe(true);
    expect(snapshot.partialScopes).toEqual(["mortgages:read"]);
    expect(snapshot.warnings.join(" ")).toContain("Not connected for mortgages");
    const statuses = Object.fromEntries(snapshot.endpoints.map((row) => [row.endpoint, row]));
    expect(statuses.mortgages).toMatchObject({
      ok: false,
      code: "forbidden",
      scope: "mortgages:read",
    });
    expect(statuses.savings).toMatchObject({ ok: true });
    expect(statuses.benchmarks).toBeUndefined();
  });

  it("stops remaining calls on an expired token and never logs the token", async () => {
    const { fetch, calls } = fakeFetch((url) => {
      if (url.pathname.includes("/balances/current")) {
        return new Response("", { status: 401, headers: { "x-riseup-token-ref": "ref-exp" } });
      }
      return jsonResponse({ ok: true });
    });
    const snapshot = await readRiseUpSnapshot(1, { apiToken: TOKEN }, { fetchImpl: fetch });
    expect(snapshot.ok).toBe(false);
    expect(calls.length).toBeLessThan(12);
    expect(snapshot.tokenRef).toBe("ref-exp");
    const skipped = snapshot.endpoints.filter((row) => row.skipped);
    expect(skipped.length).toBeGreaterThan(0);
    expect(JSON.stringify(snapshot)).not.toContain(TOKEN);
  });

  it("includes benchmarks only on explicit opt-in", async () => {
    const { fetch, calls } = fakeFetch(() => jsonResponse({ ok: true }));
    const snapshot = await readRiseUpSnapshot(
      1,
      { apiToken: TOKEN },
      { benchmarks: true, fetchImpl: fetch },
    );
    expect(snapshot.endpoints.some((row) => row.endpoint === "benchmarks" && row.ok)).toBe(true);
    expect(calls.some((call) => call.url.includes("/benchmarks"))).toBe(true);
  });

  it("never requests a write scope or the denied MCP tools from the client", () => {
    const source = [RISEUP_ENDPOINTS, RISEUP_ENDPOINT_SCOPES]
      .map((value) => JSON.stringify(value))
      .join(" ");
    expect(source).not.toContain("budget:write");
    expect(source).not.toContain("get_riseup_context");
    expect(source).not.toContain("send_riseup_feedback");
  });
});
