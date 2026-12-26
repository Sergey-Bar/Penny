import "server-only";

import { redact } from "@/server/lib/redact";
import type { ScrapeResult } from "@/server/scrapers/types";
import {
  RISEUP_ENDPOINT_SCOPES,
  RiseUpClient,
  RiseUpError,
  type RiseUpEndpointKey,
  type RiseUpReadScope,
  type RiseUpTransaction,
} from "./client";
import { israelMonth, mapRiseUpTransactions, riseupMonthsBetween } from "./map";

const MAX_MONTHS = 12;

/**
 * Read transactions from RiseUp's official Exposed API with the household's own PAT. Each call
 * covers one cashflow month; history is capped at the 12 most recent months to stay well inside
 * RiseUp's 60/minute and 1000/day limits. The token is read-only and never logged.
 */
export async function connectRiseUp(
  _workspaceId: number,
  credentials: Record<string, string>,
  startDate: Date,
  fetchImpl: typeof fetch = fetch,
): Promise<ScrapeResult> {
  let client: RiseUpClient | null = null;
  try {
    const apiToken = (credentials.apiToken ?? credentials.token ?? "").trim();
    if (!apiToken) {
      return {
        success: false,
        accounts: [],
        errorMessage:
          "A RiseUp personal access token is required. Create one at input.riseup.co.il/developer/tokens with the budget:read scope.",
      };
    }
    client = new RiseUpClient({ apiToken, baseUrl: credentials.baseUrl }, fetchImpl);
    const allMonths = riseupMonthsBetween(startDate, new Date(), 120);
    const months = allMonths.slice(-MAX_MONTHS);
    const warnings: string[] = [];
    if (allMonths.length > months.length) {
      const oldest = months[0] ?? israelMonth(new Date());
      warnings.push(
        `RiseUp history was limited to the ${MAX_MONTHS} most recent months (since ${oldest}).`,
      );
    }
    const transactions: RiseUpTransaction[] = [];
    for (const month of months) {
      const page = await client.transactions({ cashflowMonth: month });
      transactions.push(...page.transactions);
    }
    const mapped = mapRiseUpTransactions(transactions);
    if (mapped.skipped > 0) {
      warnings.push(
        `${mapped.skipped} RiseUp row(s) without a stable id or usable date were skipped.`,
      );
    }
    if (mapped.total === 0) {
      warnings.push("RiseUp returned no transactions for the selected period.");
    }
    const result: ScrapeResult = {
      success: true,
      accounts: mapped.accounts,
      warning: warnings.length > 0 ? warnings.join(" ") : undefined,
    };
    const ref = client.tokenRef;
    console.log(
      `[riseup] success: ${mapped.accounts.length} account(s), ${mapped.total - mapped.skipped} transaction(s)${ref ? ` (token ref ${ref})` : ""}`,
    );
    return result;
  } catch (error) {
    if (error instanceof RiseUpError) {
      const ref = error.tokenRef ?? client?.tokenRef ?? undefined;
      const message = `${error.message}${ref ? ` (RiseUp token ref ${ref})` : ""}`;
      console.error(`[riseup] failed: ${error.code}${error.status ? ` HTTP ${error.status}` : ""}`);
      return {
        success: false,
        accounts: [],
        errorMessage: message,
        retryable: error.retryable,
      };
    }
    const message = redact(error instanceof Error ? error.message : String(error));
    console.error("[riseup] failed:", message);
    return { success: false, accounts: [], errorMessage: message };
  }
}

interface RiseUpEndpointStatus {
  endpoint: RiseUpEndpointKey;
  ok: boolean;
  skipped?: boolean;
  scope?: RiseUpReadScope;
  code?: RiseUpError["code"];
  error?: string;
  retryAfterSeconds?: number;
}

export interface RiseUpSnapshot {
  ok: boolean;
  tokenRef: string | null;
  data: Partial<Record<RiseUpEndpointKey, unknown>>;
  endpoints: RiseUpEndpointStatus[];
  /** Warnings safe to show in the connection UI. Never contains the token. */
  warnings: string[];
  /** True when at least one scope was missing; the UI shows "not connected for this data type". */
  partialScopes: RiseUpReadScope[];
}

const SNAPSHOT_STEPS: readonly {
  endpoint: Exclude<RiseUpEndpointKey, "transactions">;
  label: string;
}[] = [
  { endpoint: "budget", label: "budget" },
  { endpoint: "cashflowSummary", label: "cashflow summary" },
  { endpoint: "recurringCharges", label: "recurring charges" },
  { endpoint: "balancesCurrent", label: "current balances" },
  { endpoint: "balancesHistory", label: "balance history" },
  { endpoint: "balancesFuture", label: "future balances" },
  { endpoint: "mortgages", label: "mortgages" },
  { endpoint: "loans", label: "loans" },
  { endpoint: "savings", label: "savings" },
  { endpoint: "investments", label: "investments" },
  { endpoint: "latestVersion", label: "latest version" },
];

/**
 * Reads every documented RiseUp resource in one bounded pass. A missing scope (403) is reported
 * per data type and does not stop the other scopes; an expired token (401) or a rate limit (429)
 * stops the remaining calls immediately so Penny never hammers RiseUp. Benchmarks stay off unless
 * the caller opts in. No write scope and no `get_riseup_context` call is ever made here.
 */
export async function readRiseUpSnapshot(
  _workspaceId: number | string,
  credentials: Record<string, string>,
  options: {
    benchmarks?: boolean;
    budgetDate?: string;
    versionSince?: string;
    fetchImpl?: typeof fetch;
  } = {},
): Promise<RiseUpSnapshot> {
  const snapshot: RiseUpSnapshot = {
    ok: false,
    tokenRef: null,
    data: {},
    endpoints: [],
    warnings: [],
    partialScopes: [],
  };
  const apiToken = (credentials.apiToken ?? credentials.token ?? "").trim();
  if (!apiToken) {
    snapshot.warnings.push(
      "A RiseUp personal access token is required. Create one at input.riseup.co.il/developer/tokens with the read scopes you want.",
    );
    return snapshot;
  }
  const client = new RiseUpClient(
    { apiToken, baseUrl: credentials.baseUrl },
    options.fetchImpl ?? fetch,
  );
  const budgetDate = options.budgetDate ?? israelMonth(new Date());
  let stop: { code: RiseUpError["code"]; message: string } | null = null;

  const steps: {
    endpoint: Exclude<RiseUpEndpointKey, "transactions">;
    label: string;
    call: () => Promise<unknown>;
  }[] = SNAPSHOT_STEPS.map((step) => ({
    ...step,
    call: async () => {
      switch (step.endpoint) {
        case "budget":
          return (await client.budget(budgetDate, 12)).data;
        case "cashflowSummary":
          return (await client.cashflowSummary(24)).data;
        case "recurringCharges":
          return (await client.recurringCharges()).data;
        case "balancesCurrent":
          return (await client.balancesCurrent()).data;
        case "balancesHistory":
          return (await client.balancesHistory(90)).data;
        case "balancesFuture":
          return (await client.balancesFuture(12)).data;
        case "mortgages":
          return (await client.mortgages()).data;
        case "loans":
          return (await client.loans()).data;
        case "savings":
          return (await client.savings()).data;
        case "investments":
          return (await client.investments()).data;
        case "latestVersion":
          return (await client.latestVersion(options.versionSince)).data;
      }
    },
  }));

  if (options.benchmarks === true) {
    steps.push({
      endpoint: "benchmarks",
      label: "benchmarks",
      call: async () => (await client.benchmarks(true)).data,
    });
  }

  for (const step of steps) {
    const scope = RISEUP_ENDPOINT_SCOPES[step.endpoint];
    if (stop) {
      snapshot.endpoints.push({
        endpoint: step.endpoint,
        ok: false,
        skipped: true,
        scope,
        code: stop.code,
        error: stop.message,
      });
      continue;
    }
    try {
      snapshot.data[step.endpoint] = await step.call();
      snapshot.endpoints.push({ endpoint: step.endpoint, ok: true, scope });
    } catch (error) {
      if (error instanceof RiseUpError) {
        const ref = error.tokenRef ?? client.tokenRef;
        if (ref) snapshot.tokenRef = ref;
        snapshot.endpoints.push({
          endpoint: step.endpoint,
          ok: false,
          scope,
          code: error.code,
          error: redact(error.message),
          retryAfterSeconds: error.retryAfterSeconds,
        });
        if (error.code === "forbidden") {
          snapshot.partialScopes.push(scope);
          snapshot.warnings.push(
            `Not connected for ${step.label}: the token is missing the ${scope} scope.`,
          );
        } else if (error.code === "unauthorized") {
          stop = {
            code: error.code,
            message: "Token expired or revoked; reconnect with a new token.",
          };
        } else if (error.code === "rate_limit") {
          stop = { code: error.code, message: error.message };
        }
      } else {
        const message = redact(error instanceof Error ? error.message : String(error));
        snapshot.endpoints.push({
          endpoint: step.endpoint,
          ok: false,
          scope,
          code: "unavailable",
          error: message,
        });
      }
    }
  }
  if (client.tokenRef) snapshot.tokenRef = client.tokenRef;
  snapshot.partialScopes = [...new Set(snapshot.partialScopes)];
  snapshot.ok = !stop && snapshot.endpoints.some((row) => row.ok);
  if (!snapshot.ok && snapshot.warnings.length === 0) {
    const firstError = snapshot.endpoints.find((row) => row.error)?.error;
    snapshot.warnings.push(firstError ?? "RiseUp returned no data.");
  }
  const ref = snapshot.tokenRef;
  console.log(
    `[riseup] snapshot: ${snapshot.endpoints.filter((row) => row.ok).length}/${snapshot.endpoints.length} endpoint(s) ok${ref ? ` (token ref ${ref})` : ""}`,
  );
  return snapshot;
}
