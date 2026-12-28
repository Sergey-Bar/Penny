import { beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// Fullstack contract sweep over the whole API surface: real route modules, real handlers,
// real SQLite database, malformed input. Every handler must answer 4xx (not 5xx) to a bad
// request, and a GET must never crash. Routes that leave the machine (scrapers, AI, market
// data) or need a Next request scope are listed below with the reason they are skipped.
process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-contract-"));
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
  { match: "/api/backup", reason: "writes an archive instead of validating a body" },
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

// Answers "no suggestions" to an unreadable table instead of rejecting it: an empty table
// and a broken body mean the same thing here. The usage heartbeat takes no body at all.
const TOLERANT_EMPTY = new Set(["/api/import/sheet/suggest", "/api/usage/ping"]);

const modules = import.meta.glob("../src/app/api/**/route.ts") as Record<
  string,
  () => Promise<Record<string, unknown>>
>;

const MUTATING = ["POST", "PUT", "PATCH", "DELETE"] as const;
const BAD_BODIES: (string | undefined)[] = [undefined, "not json", "null", "[]", "{}", '"x"'];

function apiPathOf(file: string): string {
  return "/api" + file.replace("../src/app/api", "").replace(/\/route\.ts$/, "");
}

function paramsOf(apiPath: string): Record<string, string> {
  const params: Record<string, string> = {};
  for (const segment of apiPath.split("/")) {
    const m = segment.match(/^\[(.+)\]$/);
    if (m) params[m[1]] = "999999"; // a well-formed id that cannot exist
  }
  return params;
}

function request(apiPath: string, method: string, body?: string): Request {
  return new Request(`http://localhost${apiPath}`, {
    method,
    headers: {
      "content-type": "application/json",
      host: "localhost",
      "x-workspace-id": "1",
    },
    body: method === "GET" ? undefined : body,
  });
}

type Handler = (
  req: Request,
  ctx: { params: Promise<Record<string, string>> },
) => Promise<Response>;

beforeAll(() => {
  // Touch the database once so migrations run before the sweep.
  return import("@/server/db").then(({ getDb }) => {
    getDb();
  });
});

describe("API contract: no handler crashes on malformed input", () => {
  for (const [file, load] of Object.entries(modules)) {
    const apiPath = apiPathOf(file);
    if (isSkipped(apiPath)) continue;

    it(`${apiPath} answers 4xx, never 5xx`, async () => {
      const mod = await load();
      const ctx = { params: Promise.resolve(paramsOf(apiPath)) };
      const methods = Object.keys(mod).filter((k): k is (typeof MUTATING)[number] | "GET" =>
        [...MUTATING, "GET"].includes(k as string),
      );
      expect(methods.length, `${apiPath} exposes no HTTP handler`).toBeGreaterThan(0);

      for (const method of methods) {
        const handler = mod[method] as Handler;
        if (method === "GET") {
          const res = await handler(request(apiPath, "GET"), ctx);
          expect(res.status, `GET ${apiPath}`).toBeLessThan(500);
          continue;
        }
        for (const body of BAD_BODIES) {
          const res = await handler(request(apiPath, method, body), ctx);
          expect(res.status, `${method} ${apiPath} body=${body}`).toBeLessThan(500);
          // Broken JSON can never be a successful write. DELETE takes no body, and the
          // sheet suggester deliberately answers "nothing to suggest" to an empty table.
          if (body === "not json" && method !== "DELETE" && !TOLERANT_EMPTY.has(apiPath)) {
            expect(res.status, `${method} ${apiPath} body=${body}`).toBeGreaterThanOrEqual(400);
          }
        }
      }
    });
  }
});
