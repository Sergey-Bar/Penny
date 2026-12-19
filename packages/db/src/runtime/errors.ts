export type DbErrorCategory = "retryable" | "timeout" | "unavailable" | "constraint" | "other";

export interface DbErrorInit {
  code?: string;
  message: string;
  constraint?: string;
  detail?: string;
  retryable?: boolean;
  cause?: unknown;
}

const RETRYABLE = new Set(["40001", "40P01", "55P03"]);
const TIMEOUT = new Set(["57014"]);
const UNAVAILABLE = new Set([
  "08000",
  "08001",
  "08003",
  "08004",
  "08006",
  "08007",
  "53300",
  "57P01",
  "57P02",
  "57P03",
  "57P04",
]);
const CONFLICT = new Set(["23505", "23503"]);
const INPUT = new Set(["23502", "23514", "22P02", "22001", "22003", "22007", "22008", "22012"]);

const NODE_UNAVAILABLE = new Set([
  "ECONNREFUSED",
  "ECONNRESET",
  "ETIMEDOUT",
  "EPIPE",
  "ENOTFOUND",
  "EHOSTUNREACH",
]);

export function classifyPgCode(code?: string): DbErrorCategory {
  if (!code) return "other";
  if (RETRYABLE.has(code)) return "retryable";
  if (TIMEOUT.has(code)) return "timeout";
  if (UNAVAILABLE.has(code) || NODE_UNAVAILABLE.has(code)) return "unavailable";
  if (CONFLICT.has(code) || code.startsWith("23")) return "constraint";
  if (INPUT.has(code)) return "constraint";
  if (code === "3D000" || code === "28P01" || code === "28000") return "unavailable";
  return "other";
}

/** A classified PostgreSQL/connection failure. The raw message stays server-side. */
export class DbError extends Error {
  readonly code?: string;
  readonly category: DbErrorCategory;
  readonly constraint?: string;
  readonly detail?: string;
  readonly retryable: boolean;

  constructor(init: DbErrorInit) {
    super(init.message);
    this.name = "DbError";
    this.code = init.code;
    const category = classifyPgCode(init.code);
    this.category = init.code && category === "other" && init.retryable ? "retryable" : category;
    this.constraint = init.constraint;
    this.detail = init.detail;
    this.retryable = init.retryable ?? this.category === "retryable";
    if (init.cause !== undefined) this.cause = init.cause;
  }
}

interface PgLikeError {
  code?: unknown;
  message?: unknown;
  constraint?: unknown;
  detail?: unknown;
  cause?: unknown;
}

/** Converts a thrown driver error into a classified DbError; an existing DbError passes through. */
export function toDbError(error: unknown): DbError {
  if (error instanceof DbError) return error;
  if (error && typeof error === "object") {
    const candidate = error as PgLikeError;
    let code = typeof candidate.code === "string" ? candidate.code : undefined;
    const message = typeof candidate.message === "string" ? candidate.message : "Database error";
    const constraint = typeof candidate.constraint === "string" ? candidate.constraint : undefined;
    const detail = typeof candidate.detail === "string" ? candidate.detail : undefined;
    // node-postgres reports pool connect timeouts and dropped idle clients without a SQLSTATE.
    if (
      !code &&
      /timeout exceeded when trying to connect|Connection terminated|connection timeout/i.test(
        message,
      )
    ) {
      code = "08006";
    }
    if (code || error instanceof Error) {
      return new DbError({ code, message, constraint, detail, cause: error });
    }
  }
  return new DbError({
    message: error instanceof Error ? error.message : "Database error",
    cause: error,
  });
}

export function isRetryableDbError(error: unknown): boolean {
  if (error instanceof DbError) return error.retryable;
  const candidate = error as PgLikeError | null;
  return typeof candidate?.code === "string" && RETRYABLE.has(candidate.code);
}

export function isTimeoutDbError(error: unknown): boolean {
  return error instanceof DbError && error.category === "timeout";
}

export function isUnavailableDbError(error: unknown): boolean {
  return error instanceof DbError && error.category === "unavailable";
}

export interface SafeDbError {
  status: number;
  code: "bad_request" | "conflict" | "unavailable" | "db_busy" | "db_timeout" | "internal";
  retryable: boolean;
  message: string;
}

/** Maps a database failure to safe, client-readable copy. Never returns SQL or constraint text. */
export function safeDbError(error: unknown): SafeDbError {
  const dbError = toDbError(error);
  if (dbError.category === "retryable") {
    return { status: 503, code: "db_busy", retryable: true, message: "The database is busy" };
  }
  if (dbError.category === "timeout") {
    return { status: 503, code: "db_timeout", retryable: true, message: "The database timed out" };
  }
  if (dbError.category === "unavailable") {
    return {
      status: 503,
      code: "unavailable",
      retryable: true,
      message: "The database is unavailable",
    };
  }
  if (dbError.category === "constraint") {
    const code = dbError.code ?? "";
    if (code === "23505")
      return {
        status: 409,
        code: "conflict",
        retryable: false,
        message: "This record already exists",
      };
    if (code === "23503")
      return {
        status: 409,
        code: "conflict",
        retryable: false,
        message: "This record is linked to data that is missing or still in use",
      };
    if (code.startsWith("22") || code === "23502" || code === "23514") {
      return { status: 400, code: "bad_request", retryable: false, message: "Invalid request" };
    }
    return {
      status: 409,
      code: "conflict",
      retryable: false,
      message: "This record conflicts with existing data",
    };
  }
  return {
    status: 500,
    code: "internal",
    retryable: false,
    message: "Unable to complete the request",
  };
}

export class DomainError extends Error {
  constructor(
    message: string,
    readonly code: string = "bad_request",
    readonly status: number = 400,
    options: {
      retryable?: boolean;
      fields?: Record<string, string>;
      details?: Record<string, unknown>;
      cause?: unknown;
    } = {},
  ) {
    super(message);
    this.name = "DomainError";
    this.retryable = options.retryable ?? false;
    this.fields = options.fields;
    this.details = options.details;
    if (options.cause !== undefined) this.cause = options.cause;
  }

  readonly retryable: boolean;
  readonly fields?: Record<string, string>;
  readonly details?: Record<string, unknown>;
}

export function isDomainError(error: unknown): error is DomainError {
  return error instanceof DomainError || (error instanceof Error && error.name === "DomainError");
}

export function domainError(
  code: string,
  message: string,
  statusOrOptions:
    | number
    | {
        status?: number;
        retryable?: boolean;
        fields?: Record<string, string>;
        details?: Record<string, unknown>;
      } = 400,
  options: { retryable?: boolean; fields?: Record<string, string> } = {},
): DomainError {
  if (typeof statusOrOptions === "number") {
    return new DomainError(message, code, statusOrOptions, options);
  }
  return new DomainError(message, code, statusOrOptions.status ?? 400, statusOrOptions);
}
