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

const READ_TOOLS: readonly string[] = [
  "get_budget",
  "get_transactions",
  "get_current_bank_balances_data",
  "get_historical_bank_balances_data",
  "get_future_bank_balances_prediction",
  "get_mortgages_data",
  "get_benchmarks_data",
  "get_savings_data",
  "get_investments_data",
  "get_loans_data",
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

function errorFor(response: Response, body: string, tokenRef: string | undefined): RiseUpError {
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
      "RiseUp refused the request (HTTP 403). The token is missing the budget:read scope; mint a new token with that scope and revoke the old one.",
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

  private async request<T>(path: string): Promise<T> {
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
    if (!response.ok) throw errorFor(response, text, ref);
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
}
