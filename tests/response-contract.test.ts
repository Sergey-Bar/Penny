import { beforeAll, describe, expect, it } from "vitest";

// L3 contract: real GET handlers, real SQLite, no HTTP server. Every successful GET must answer
// structured JSON that never carries a credential field, and every failure must answer the shared
// error shape instead of a stack trace or an empty body.

process.env.PENNY_UPDATE_CHECK = "0";
process.env.PENNY_DEMO = "0";

const SKIP: { match: string; reason: string }[] = [
  { match: "/api/sync", reason: "streams a sync and launches Chromium" },
  { match: "/api/lock", reason: "reads next/headers cookies, which need a real request scope" },
  { match: "/api/telegram", reason: "calls the Telegram API" },
  { match: "/api/ai/", reason: "reaches a model provider or a local Ollama" },
  { match: "/api/ask", reason: "asks the configured AI provider" },
  { match: "/api/markets", reason: "fetches public market quotes" },
  { match: "/api/currencies", reason: "fetches exchange rates" },
  { match: "/api/setup/bank/test", reason: "launches Chromium to test a bank login" },
  { match: "/api/backup", reason: "writes an archive instead of returning JSON" },
  { match: "/api/data/export", reason: "streams a CSV export" },
  { match: "/api/v3", reason: "requires the PostgreSQL v3 database; covered by test:v3" },
  { match: "/api/recap", reason: "reads the PostgreSQL workspace; covered by test:v3" },
  { match: "/api/savings-done", reason: "writes the PostgreSQL workspace; covered by test:v3" },
  { match: "/api/spend-change", reason: "reads the PostgreSQL workspace; covered by test:v3" },
  { match: "/api/overdraft", reason: "reads the PostgreSQL workspace; covered by test:v3" },
  { match: "/api/alerts", reason: "reads the PostgreSQL workspace; covered by test:v3" },
  { match: "/api/inbox", reason: "reads and writes the PostgreSQL workspace; covered by test:v3" },
  { match: "/api/payees", reason: "reads and writes the PostgreSQL workspace; covered by test:v3" },
  {
    match: "/api/household",
    reason: "reads and writes the PostgreSQL workspace; covered by test:v3",
  },
  {
    match: "/api/managed",
    reason: "reads and writes the PostgreSQL workspace; covered by test:v3",
  },
  {
    match: "/api/workspaces/split",
    reason: "reads and writes the PostgreSQL workspace; covered by test:v3",
  },
  { match: "/api/tax", reason: "reads the PostgreSQL workspace; covered by test:v3" },
  {
    match: "/api/business",
    reason: "reads and writes the PostgreSQL workspace; covered by test:v3",
  },
  {
    match: "/api/calendar",
    reason: "reads and writes the PostgreSQL workspace; covered by test:v3",
  },
  { match: "/api/today", reason: "reads the PostgreSQL workspace; covered by test:v3" },
  { match: "/api/vault", reason: "reads and writes the PostgreSQL workspace; covered by test:v3" },
  {
    match: "/api/mcp/drafts",
    reason: "reads and writes the PostgreSQL workspace; covered by test:v3",
  },
  {
    match: "/api/pension",
    reason: "reads and writes the PostgreSQL workspace; covered by test:v3",
  },
  {
    match: "/api/reconciliation",
    reason: "reads and writes the PostgreSQL workspace; covered by test:v3",
  },
  {
    match: "/api/pension/report",
    reason: "reads and writes the PostgreSQL workspace; covered by test:v3",
  },
  {
    match: "/api/credit-scores",
    reason: "reads and writes the PostgreSQL workspace; covered by test:v3",
  },
  {
    match: "/api/mcp/finance360",
    reason: "requires the PostgreSQL v3 database; covered by test:v3",
  },
  { match: "/api/cashflow-health", reason: "reads the PostgreSQL workspace; covered by test:v3" },
  { match: "/api/import", reason: "reads and writes the PostgreSQL workspace; covered by test:v3" },
  { match: "/api/reports", reason: "reads the PostgreSQL workspace; covered by test:v3" },
  {
    match: "/api/suggestions",
    reason: "reads and writes the PostgreSQL workspace; covered by test:v3",
  },
  { match: "/api/v1/reports", reason: "reads the PostgreSQL workspace; covered by test:v3" },
  { match: "/api/pip", reason: "reads and writes the PostgreSQL workspace; covered by test:v3" },
  {
    match: "/api/accounts",
    reason: "reads and writes the PostgreSQL workspace; covered by test:v3",
  },
  {
    match: "/api/crypto/watch-only",
    reason: "writes the PostgreSQL workspace; covered by test:v3",
  },
  {
    match: "/api/transactions/manual",
    reason: "writes the PostgreSQL workspace; covered by test:v3",
  },
  {
    match: "/api/webhooks",
    reason: "reads and writes the PostgreSQL workspace; covered by test:v3",
  },
  {
    match: "/api/quick-add",
    reason: "verifies the device token and writes the PostgreSQL workspace; covered by test:v3",
  },
  {
    match: "/api/device-tokens",
    reason: "reads and writes the PostgreSQL workspace; covered by test:v3",
  },
  {
    match: "/api/access",
    reason: "authenticates against PostgreSQL; covered by tests/access-route.test.ts",
  },
  {
    match: "/api/setup/onboarding",
    reason: "reads and writes PostgreSQL progress; covered by tests/onboarding-progress.test.ts",
  },
  {
    match: "/api/health",
    reason: "probes PostgreSQL liveness/readiness; covered by tests/health-*.test.ts",
  },
  {
    match: "/api/legacy",
    reason: "reads and writes PostgreSQL legacy notes; covered by tests/v3",
  },
  {
    match: "/api/tokens",
    reason: "reads and writes PostgreSQL API tokens; covered by tests/competitive-services.test.ts",
  },
  ...[
    "/api/assets",
    "/api/balance-forecast",
    "/api/budgets",
    "/api/cash-ahead",
    "/api/control",
    "/api/diagnostics",
    "/api/excluded-merchants",
    "/api/fi",
    "/api/insights",
    "/api/notifications",
    "/api/ops",
    "/api/overview",
    "/api/performance",
    "/api/periodic",
    "/api/recurring",
    "/api/resilience",
    "/api/rules",
    "/api/summary",
    "/api/transactions/[id]/destination",
    "/api/transactions/merchants",
    "/api/transactions/reconcile",
    "/api/transactions/summary",
    "/api/transfer-destinations",
  ].map((match) => ({
    match,
    reason: "reads and writes the PostgreSQL workspace; covered by test:v3",
  })),
];

const isSkipped = (apiPath: string) => SKIP.some((s) => apiPath.startsWith(s.match));

const modules = import.meta.glob("../src/app/api/**/route.ts") as Record<
  string,
  () => Promise<Record<string, unknown>>
>;

const SENSITIVE_KEY =
  /^(password|passwd|passwordhash|password_hash|token|tokenhash|token_hash|secret|secretkey|secret_key|apikey|api_key|authorization|privatekey|private_key|keyhash|key_hash|cookie)$/i;

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

function sensitiveKeys(value: Json, found: string[] = [], prefix = ""): string[] {
  if (Array.isArray(value)) {
    value.forEach((entry, i) => sensitiveKeys(entry, found, `${prefix}[${i}]`));
    return found;
  }
  if (value && typeof value === "object") {
    for (const [key, entry] of Object.entries(value)) {
      const here = prefix ? `${prefix}.${key}` : key;
      if (SENSITIVE_KEY.test(key)) found.push(here);
      sensitiveKeys(entry, found, here);
    }
  }
  return found;
}

function apiPathOf(file: string): string {
  return "/api" + file.replace("../src/app/api", "").replace(/\/route\.ts$/, "");
}

function paramsOf(apiPath: string): Record<string, string> {
  const params: Record<string, string> = {};
  for (const segment of apiPath.split("/")) {
    const m = segment.match(/^\[(.+)\]$/);
    if (m) params[m[1]] = "999999";
  }
  return params;
}

function request(apiPath: string): Request {
  return new Request(`http://localhost${apiPath}`, {
    method: "GET",
    headers: { host: "localhost", "x-workspace-id": "1" },
  });
}

type Handler = (
  req: Request,
  ctx: { params: Promise<Record<string, string>> },
) => Promise<Response>;

beforeAll(async () => {
  const { getDb } = await import("@/server/db");
  getDb();
});

describe("response contract: JSON shape and secret-free payloads", () => {
  for (const [file, load] of Object.entries(modules)) {
    const apiPath = apiPathOf(file);
    if (isSkipped(apiPath)) continue;

    it(`${apiPath} returns a structured, secret-free GET response`, async () => {
      const mod = await load();
      if (typeof mod.GET !== "function") return;
      const res = await (mod.GET as Handler)(request(apiPath), {
        params: Promise.resolve(paramsOf(apiPath)),
      });
      expect(res.status, `GET ${apiPath}`).toBeLessThan(500);
      expect(res.headers.get("x-request-id"), `GET ${apiPath}`).toBeTruthy();

      const contentType = res.headers.get("content-type") ?? "";
      if (!contentType.includes("application/json")) return;

      const body = (await res.json()) as Json;
      if (res.status >= 400) {
        expect(body, `GET ${apiPath} error body`).toBeTypeOf("object");
        expect(body).not.toBeNull();
        expect(typeof (body as { error?: unknown }).error, `GET ${apiPath} error`).toBe("string");
      }

      expect(sensitiveKeys(body), `GET ${apiPath} leaked a credential field`).toEqual([]);
    });
  }
});
