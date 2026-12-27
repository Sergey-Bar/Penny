import "server-only";

import { redact } from "@/server/lib/redact";

/**
 * RiseUp's official read-only Exposed API (`/api/external/*`), the same endpoints the official
 * `@riseup-oss/mcp` wraps. Authentication is the household's own Personal Access Token (PAT),
 * minted in a logged-in RiseUp web session, valid 30 days, with read-only scopes.
 *
 * Only read endpoints are implemented. `get_riseup_context` (20 calls a day per customer) and
 * `send_riseup_feedback` (a write) are denied on purpose and never called.
 */
export interface RiseUpConfig {
  apiToken: string;
  baseUrl?: string;
}

export interface RiseUpTransaction {
  transactionId?: unknown;
  transactionDate?: unknown;
  billingDate?: unknown;
  fetchedAt?: unknown;
  cashflowDate?: unknown;
  businessName?: unknown;
  isIncome?: unknown;
  amount?: unknown;
  accountNickname?: unknown;
  accountNumberHash?: unknown;
  isInstallment?: unknown;
  installmentNumber?: unknown;
  totalNumberOfInstallments?: unknown;
  totalNumberOfPayments?: unknown;
  isPostponed?: unknown;
  sourceType?: unknown;
  source?: unknown;
  commitmentId?: unknown;
  actualType?: unknown;
  categoryLabel?: unknown;
  categoryType?: unknown;
  expenseType?: unknown;
  isExcluded?: unknown;
  sequenceName?: unknown;
  transactionCustomerComment?: unknown;
  paymentAppComment?: unknown;
  paymentAppAddressee?: unknown;
}

export interface RiseUpTransactionsResponse {
  transactions: RiseUpTransaction[];
  meta: { source: string | null; tokenRef: string | null };
}

export interface RiseUpTransactionFilters {
  cashflowMonth?: string;
  transactionDate?: string;
  fetchedAtFrom?: string;
  fetchedAtTo?: string;
  businessName?: string;
  maxTransactions?: number;
}

export type RiseUpErrorCode =
  | "missing_token"
  | "unauthorized"
  | "forbidden"
  | "rate_limit"
  | "bad_request"
  | "unavailable"
  | "bad_response"
  | "denied_tool";

export class RiseUpError extends Error {
  constructor(
    readonly code: RiseUpErrorCode,
    message: string,
    readonly status?: number,
    readonly retryable = false,
    readonly retryAfterSeconds?: number,
    readonly window?: "minute" | "day",
    readonly tokenRef?: string,
  ) {
    super(message);
    this.name = "RiseUpError";
  }
}

/** Tools Penny never calls: one has a 20/day per-customer cap, the other writes to RiseUp. */
export const RISEUP_DENIED_TOOLS: readonly string[] = [
  "get_riseup_context",
  "send_riseup_feedback",
];

/** Read-only scopes Penny may request. `budget:write` is never requested by any code path. */
export const RISEUP_READ_SCOPES = [
  "budget:read",
  "balances:read",
  "mortgages:read",
  "savings-investments:read",
  "loans:read",
  "benchmarks:read",
] as const;

export type RiseUpReadScope = (typeof RISEUP_READ_SCOPES)[number];

/** Optional market context; off by default and only requested after explicit opt-in. */
export const RISEUP_OPTIONAL_SCOPES: readonly RiseUpReadScope[] = ["benchmarks:read"];
export const RISEUP_FORBIDDEN_SCOPES: readonly string[] = ["budget:write"];

/** Guard for code paths that might assemble a scope list: write scopes are never accepted. */
export function assertRiseupScopeAllowed(scope: string): void {
  if (RISEUP_FORBIDDEN_SCOPES.includes(scope)) {
    throw new RiseUpError("denied_tool", `RiseUp scope ${scope} is never requested by Penny`);
  }
  if (!(RISEUP_READ_SCOPES as readonly string[]).includes(scope)) {
    throw new RiseUpError("denied_tool", `RiseUp scope ${scope} is not part of the read adapter`);
  }
}

/** Documented read endpoint paths, implemented directly through the PAT client (no MCP process). */
export const RISEUP_ENDPOINTS = {
  transactions: "/api/external/transactions",
  budget: "/api/external/budget",
  cashflowSummary: "/api/external/cashflow-summary",
  recurringCharges: "/api/external/recurring-charges",
  balancesCurrent: "/api/external/balances/current",
  balancesHistory: "/api/external/balances/history",
  balancesFuture: "/api/external/balances/future",
  mortgages: "/api/external/mortgages",
  loans: "/api/external/loans",
  savings: "/api/external/savings",
  investments: "/api/external/investments",
  benchmarks: "/api/external/benchmarks",
  latestVersion: "/api/external/latest-version",
} as const;

export type RiseUpEndpointKey = keyof typeof RISEUP_ENDPOINTS;

export const RISEUP_ENDPOINT_SCOPES: Readonly<Record<RiseUpEndpointKey, RiseUpReadScope>> = {
  transactions: "budget:read",
  budget: "budget:read",
  cashflowSummary: "budget:read",
  recurringCharges: "budget:read",
  balancesCurrent: "balances:read",
  balancesHistory: "balances:read",
  balancesFuture: "balances:read",
  mortgages: "mortgages:read",
  loans: "loans:read",
  savings: "savings-investments:read",
  investments: "savings-investments:read",
  benchmarks: "benchmarks:read",
  latestVersion: "budget:read",
};

export const RISEUP_MAX_MONTHS_BACK = 24;
export const RISEUP_MAX_BALANCE_HISTORY_DAYS = 90;

interface RiseUpMeta {
  source: string | null;
  tokenRef: string | null;
  lastUpdated?: unknown;
  createdAt?: unknown;
}

export interface RiseUpReadResult<T> {
  /** The endpoint payload, or null when the response had no usable object. */
  data: T;
  meta: RiseUpMeta;
}

const READ_TOOLS: readonly string[] = [
  "get_budget",
  "get_cashflow_summary",
  "get_transactions",
  "get_recurring_charges",
  "get_current_bank_balances_data",
  "get_historical_bank_balances_data",
  "get_future_bank_balances_prediction",
  "get_mortgages_data",
  "get_benchmarks_data",
  "get_savings_data",
  "get_investments_data",
  "get_loans_data",
  "get_latest_version",
];

/** Guard for future contributors who might try to wire an MCP tool directly. */
export function assertRiseupToolAllowed(tool: string): void {
  if (RISEUP_DENIED_TOOLS.includes(tool))
    throw new RiseUpError("denied_tool", `RiseUp tool ${tool} is never called by Penny`);
  if (!READ_TOOLS.includes(tool))
    throw new RiseUpError("denied_tool", `RiseUp tool ${tool} is not part of the read adapter`);
}

const DEFAULT_BASE = "https://input.riseup.co.il";
const TOKEN_PREFIX = "riseup_pat_";
const MONTH_RE = /^\d{4}-\d{2}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const FETCHED_AT_RE = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d{3}$/;
const BUSINESS_NAME_BLOCKED = /[<>{}[\]\\/"']/;
const MAX_FETCHED_WINDOW_DAYS = 92;

type FetchFn = typeof fetch;

function tokenRefOf(response: Response): string | undefined {
  const value = response.headers.get("x-riseup-token-ref")?.trim();
  return value ? value.slice(0, 80) : undefined;
}

function isRealMonth(value: string): boolean {
  if (!MONTH_RE.test(value)) return false;
  const month = Number(value.slice(5, 7));
  return month >= 1 && month <= 12;
}

function isRealDay(value: string): boolean {
  if (!DATE_RE.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

function errorFor(
  response: Response,
  body: string,
  tokenRef: string | undefined,
  scope: string,
): RiseUpError {
  const status = response.status;
  if (status === 401)
    return new RiseUpError(
      "unauthorized",
      "RiseUp rejected the token (HTTP 401). The personal token expired or was revoked; create a new one at input.riseup.co.il/developer/tokens.",
      status,
      false,
      undefined,
      undefined,
      tokenRef,
    );
  if (status === 403)
    return new RiseUpError(
      "forbidden",
      `RiseUp refused the request (HTTP 403). The token is missing the ${scope} scope; mint a new token with that scope and revoke the old one.`,
      status,
      false,
      undefined,
      undefined,
      tokenRef,
    );
  if (status === 429) {
    const parsed = (() => {
      try {
        return JSON.parse(body) as { window?: unknown; retryAfterSeconds?: unknown };
      } catch {
        return {} as { window?: unknown; retryAfterSeconds?: unknown };
      }
    })();
    const headerSeconds = Number(response.headers.get("retry-after"));
    const bodySeconds = Number(parsed.retryAfterSeconds);
    const retryAfterSeconds =
      Number.isFinite(headerSeconds) && headerSeconds > 0
        ? Math.ceil(headerSeconds)
        : Number.isFinite(bodySeconds) && bodySeconds > 0
          ? Math.ceil(bodySeconds)
          : undefined;
    const window =
      parsed.window === "day" || parsed.window === "minute" ? parsed.window : undefined;
    const wait = retryAfterSeconds ? ` Wait at least ${retryAfterSeconds} seconds.` : "";
    const scope = window ? ` (${window} limit)` : "";
    return new RiseUpError(
      "rate_limit",
      `RiseUp rate limit reached (HTTP 429${scope}).${wait}`,
      status,
      false,
      retryAfterSeconds,
      window,
      tokenRef,
    );
  }
  if (status >= 500)
    return new RiseUpError(
      "unavailable",
      `RiseUp is unavailable (HTTP ${status}). Try again later.`,
      status,
      true,
      undefined,
      undefined,
      tokenRef,
    );
  if (status >= 400 && status < 500) {
    const detail = redact(body.slice(0, 240)).trim();
    return new RiseUpError(
      "bad_request",
      `RiseUp rejected the request (HTTP ${status})${detail ? `: ${detail}` : ""}`,
      status,
      false,
      undefined,
      undefined,
      tokenRef,
    );
  }
  return new RiseUpError(
    "bad_response",
    `RiseUp returned an unexpected response (HTTP ${status})`,
    status,
    false,
    undefined,
    undefined,
    tokenRef,
  );
}

export class RiseUpClient {
  private readonly baseUrl: string;
  private readonly token: string;
  /** The short opaque reference from the last response's X-Riseup-Token-Ref header. */
  private lastTokenRef: string | null = null;

  constructor(
    config: RiseUpConfig,
    private readonly fetchImpl: FetchFn = fetch,
  ) {
    this.baseUrl = (config.baseUrl?.trim() || DEFAULT_BASE).replace(/\/+$/, "");
    this.token = config.apiToken?.trim() ?? "";
  }

  get tokenRef(): string | null {
    return this.lastTokenRef;
  }

  private async request<T>(path: string, scope: string = "budget:read"): Promise<T> {
    if (!this.token) throw new RiseUpError("missing_token", "RiseUp personal token is missing");
    if (!this.token.startsWith(TOKEN_PREFIX))
      throw new RiseUpError(
        "missing_token",
        `RiseUp personal token must start with ${TOKEN_PREFIX}`,
      );
    let response: Response;
    try {
      response = await this.fetchImpl(`${this.baseUrl}${path}`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${this.token}`,
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(30_000),
        cache: "no-store",
      });
    } catch (error) {
      throw new RiseUpError(
        "unavailable",
        `RiseUp could not be reached: ${redact(error instanceof Error ? error.message : String(error))}`,
        undefined,
        true,
      );
    }
    const ref = tokenRefOf(response);
    if (ref) this.lastTokenRef = ref;
    const text = await response.text().catch(() => "");
    if (!response.ok) throw errorFor(response, text, ref, scope);
    try {
      return JSON.parse(text) as T;
    } catch {
      throw new RiseUpError(
        "bad_response",
        "RiseUp returned a response that is not JSON",
        response.status,
        false,
        undefined,
        undefined,
        ref,
      );
    }
  }

  /** GET /api/external/transactions — one cashflow month, one day or a fetchedAt window. */
  async transactions(filters: RiseUpTransactionFilters): Promise<RiseUpTransactionsResponse> {
    const query = new URLSearchParams();
    if (filters.cashflowMonth !== undefined) {
      if (!isRealMonth(filters.cashflowMonth))
        throw new RiseUpError("bad_request", "cashflowMonth must be YYYY-MM");
      query.set("cashflowMonth", filters.cashflowMonth);
    }
    if (filters.transactionDate !== undefined) {
      if (!isRealDay(filters.transactionDate))
        throw new RiseUpError("bad_request", "transactionDate must be a real YYYY-MM-DD day");
      query.set("transactionDate", filters.transactionDate);
    }
    if (filters.fetchedAtFrom !== undefined) {
      if (!FETCHED_AT_RE.test(filters.fetchedAtFrom))
        throw new RiseUpError(
          "bad_request",
          "fetchedAtFrom must be YYYY-MM-DD HH:mm:ss.SSS in Israel time",
        );
      query.set("fetchedAtFrom", filters.fetchedAtFrom);
    }
    if (filters.fetchedAtTo !== undefined) {
      if (!FETCHED_AT_RE.test(filters.fetchedAtTo))
        throw new RiseUpError(
          "bad_request",
          "fetchedAtTo must be YYYY-MM-DD HH:mm:ss.SSS in Israel time",
        );
      query.set("fetchedAtTo", filters.fetchedAtTo);
    }
    if (!filters.cashflowMonth && !filters.transactionDate && !filters.fetchedAtFrom)
      throw new RiseUpError(
        "bad_request",
        "At least one of cashflowMonth, transactionDate or fetchedAtFrom is required",
      );
    if (filters.businessName !== undefined) {
      if (filters.businessName.length > 100)
        throw new RiseUpError("bad_request", "businessName must be at most 100 characters");
      if (BUSINESS_NAME_BLOCKED.test(filters.businessName))
        throw new RiseUpError("bad_request", "businessName contains unsupported characters");
      query.set("businessName", filters.businessName);
    }
    if (filters.maxTransactions !== undefined) {
      if (!Number.isInteger(filters.maxTransactions) || filters.maxTransactions <= 0)
        throw new RiseUpError("bad_request", "maxTransactions must be a positive integer");
      query.set("maxTransactions", String(filters.maxTransactions));
    }
    if (filters.fetchedAtFrom && !filters.cashflowMonth && !filters.transactionDate) {
      const from = Date.parse(`${filters.fetchedAtFrom.replace(" ", "T")}+02:00`);
      const to = filters.fetchedAtTo
        ? Date.parse(`${filters.fetchedAtTo.replace(" ", "T")}+02:00`)
        : Date.now();
      if (Number.isFinite(from) && Number.isFinite(to)) {
        const days = (to - from) / 86_400_000;
        if (days > MAX_FETCHED_WINDOW_DAYS)
          throw new RiseUpError(
            "bad_request",
            "fetchedAtFrom without a month or date is limited to 92 days",
          );
      }
    }
    const body = await this.request<{
      transactions?: unknown;
      _meta?: { source?: unknown; tokenRef?: unknown };
    }>(`/api/external/transactions?${query.toString()}`);
    const list = Array.isArray(body.transactions)
      ? (body.transactions as RiseUpTransaction[])
      : null;
    if (!list)
      throw new RiseUpError(
        "bad_response",
        "RiseUp transactions response has no transactions array",
        undefined,
        false,
        undefined,
        undefined,
        this.lastTokenRef ?? undefined,
      );
    return {
      transactions: list,
      meta: {
        source: typeof body._meta?.source === "string" ? body._meta.source : null,
        tokenRef:
          this.lastTokenRef ??
          (typeof body._meta?.tokenRef === "string" ? body._meta.tokenRef : null),
      },
    };
  }

  private async read<T>(
    endpoint: RiseUpEndpointKey,
    query?: URLSearchParams,
  ): Promise<RiseUpReadResult<T>> {
    const scope = RISEUP_ENDPOINT_SCOPES[endpoint];
    assertRiseupScopeAllowed(scope);
    const suffix = query && query.toString() ? `?${query.toString()}` : "";
    const body = await this.request<unknown>(`${RISEUP_ENDPOINTS[endpoint]}${suffix}`, scope);
    if (!body || typeof body !== "object") {
      throw new RiseUpError(
        "bad_response",
        `RiseUp ${endpoint} response is not an object`,
        undefined,
        false,
        undefined,
        undefined,
        this.lastTokenRef ?? undefined,
      );
    }
    const metaRaw = (body as { _meta?: Record<string, unknown> })._meta;
    return {
      data: body as T,
      meta: {
        source: typeof metaRaw?.source === "string" ? metaRaw.source : null,
        tokenRef:
          this.lastTokenRef ?? (typeof metaRaw?.tokenRef === "string" ? metaRaw.tokenRef : null),
        lastUpdated: metaRaw?.lastUpdated,
        createdAt: metaRaw?.createdAt,
      },
    };
  }

  private boundedMonths(value: number, label: string): number {
    if (!Number.isInteger(value) || value < 1 || value > RISEUP_MAX_MONTHS_BACK) {
      throw new RiseUpError(
        "bad_request",
        `${label} must be a whole number between 1 and ${RISEUP_MAX_MONTHS_BACK}`,
      );
    }
    return value;
  }

  /** GET /api/external/budget/:budgetDate — read-only budget reference (never overwrites Penny's). */
  async budget(
    budgetDate: string,
    numMonthsBack?: number,
  ): Promise<RiseUpReadResult<Record<string, unknown>>> {
    if (!isRealMonth(budgetDate) && !isRealDay(budgetDate)) {
      throw new RiseUpError("bad_request", "budgetDate must be YYYY-MM or a real YYYY-MM-DD day");
    }
    const base = `${RISEUP_ENDPOINTS.budget}/${encodeURIComponent(budgetDate)}`;
    const scope = RISEUP_ENDPOINT_SCOPES.budget;
    assertRiseupScopeAllowed(scope);
    const suffix =
      numMonthsBack === undefined ? "" : `/${this.boundedMonths(numMonthsBack, "numMonthsBack")}`;
    const body = await this.request<unknown>(`${base}${suffix}`, scope);
    return this.asReadResult<Record<string, unknown>>("budget", body);
  }

  /** GET /api/external/cashflow-summary?monthsBack= — monthly income, expenses and net. */
  async cashflowSummary(monthsBack = 12): Promise<RiseUpReadResult<Record<string, unknown>>> {
    const query = new URLSearchParams({
      monthsBack: String(this.boundedMonths(monthsBack, "monthsBack")),
    });
    return this.read<Record<string, unknown>>("cashflowSummary", query);
  }

  /** GET /api/external/recurring-charges — current fixed expenses with amount history. */
  async recurringCharges(): Promise<RiseUpReadResult<Record<string, unknown>>> {
    return this.read<Record<string, unknown>>("recurringCharges");
  }

  /** GET /api/external/balances/current — current balances. */
  async balancesCurrent(): Promise<RiseUpReadResult<Record<string, unknown>>> {
    return this.read<Record<string, unknown>>("balancesCurrent");
  }

  /** GET /api/external/balances/history?days= — history between 1 and 90 days. */
  async balancesHistory(days = 30): Promise<RiseUpReadResult<Record<string, unknown>>> {
    if (!Number.isInteger(days) || days < 1 || days > RISEUP_MAX_BALANCE_HISTORY_DAYS) {
      throw new RiseUpError(
        "bad_request",
        `days must be a whole number between 1 and ${RISEUP_MAX_BALANCE_HISTORY_DAYS}`,
      );
    }
    return this.read<Record<string, unknown>>(
      "balancesHistory",
      new URLSearchParams({ days: String(days) }),
    );
  }

  /** GET /api/external/balances/future?monthsBack= — future balance prediction. */
  async balancesFuture(monthsBack = 12): Promise<RiseUpReadResult<Record<string, unknown>>> {
    const query = new URLSearchParams({
      monthsBack: String(this.boundedMonths(monthsBack, "monthsBack")),
    });
    return this.read<Record<string, unknown>>("balancesFuture", query);
  }

  /** GET /api/external/mortgages — remaining balance, tracks and payments. */
  async mortgages(): Promise<RiseUpReadResult<Record<string, unknown>>> {
    return this.read<Record<string, unknown>>("mortgages");
  }

  /** GET /api/external/loans — loans and overdraft frameworks, excluding mortgages. */
  async loans(): Promise<RiseUpReadResult<Record<string, unknown>>> {
    return this.read<Record<string, unknown>>("loans");
  }

  /** GET /api/external/savings — deposits and savings plans. */
  async savings(): Promise<RiseUpReadResult<Record<string, unknown>>> {
    return this.read<Record<string, unknown>>("savings");
  }

  /** GET /api/external/investments — securities accounts and holdings. */
  async investments(): Promise<RiseUpReadResult<Record<string, unknown>>> {
    return this.read<Record<string, unknown>>("investments");
  }

  /** GET /api/external/benchmarks — optional market context, off unless explicitly opted in. */
  async benchmarks(optIn: boolean): Promise<RiseUpReadResult<Record<string, unknown>>> {
    if (optIn !== true) {
      throw new RiseUpError(
        "bad_request",
        "RiseUp benchmarks are optional market context and stay off until explicitly enabled",
      );
    }
    return this.read<Record<string, unknown>>("benchmarks");
  }

  /** GET /api/external/latest-version — incremental sync and audit cursor. */
  async latestVersion(since?: string): Promise<RiseUpReadResult<Record<string, unknown>>> {
    if (
      since !== undefined &&
      (!since.trim() || since.length > 80 || !/^[A-Za-z0-9._:+-]+$/.test(since))
    ) {
      throw new RiseUpError("bad_request", "since must be a short version token");
    }
    return this.read<Record<string, unknown>>(
      "latestVersion",
      since ? new URLSearchParams({ since }) : undefined,
    );
  }

  private asReadResult<T>(endpoint: string, body: unknown): RiseUpReadResult<T> {
    if (!body || typeof body !== "object") {
      throw new RiseUpError(
        "bad_response",
        `RiseUp ${endpoint} response is not an object`,
        undefined,
        false,
        undefined,
        undefined,
        this.lastTokenRef ?? undefined,
      );
    }
    const metaRaw = (body as { _meta?: Record<string, unknown> })._meta;
    return {
      data: body as T,
      meta: {
        source: typeof metaRaw?.source === "string" ? metaRaw.source : null,
        tokenRef:
          this.lastTokenRef ?? (typeof metaRaw?.tokenRef === "string" ? metaRaw.tokenRef : null),
        lastUpdated: metaRaw?.lastUpdated,
        createdAt: metaRaw?.createdAt,
      },
    };
  }
}
