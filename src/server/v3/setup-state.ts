type V3SetupState = "unconfigured" | "transient" | "incomplete";

export interface V3SetupClassification {
  state: V3SetupState;
  code: string;
}

const INCOMPLETE_PATTERNS = [
  /relation .+ does not exist/i,
  /does not exist/i,
  /_migrations/i,
  /migrations?/i,
  /app\.current_workspace/i,
  /permission denied/i,
  /must be owner/i,
  /role .+ does not exist/i,
  /bootstrap/i,
];

const TRANSIENT_PATTERNS = [
  /ECONNREFUSED/i,
  /ENOTFOUND/i,
  /ETIMEDOUT/i,
  /timeout/i,
  /connection terminated/i,
  /connection refused/i,
  /the database system is starting up/i,
  /too many clients/i,
  /password authentication failed/i,
  /no pg_hba/i,
];

function errorText(error: unknown): string {
  if (error instanceof Error) return `${error.name} ${error.message}`;
  if (typeof error === "string") return error;
  if (error && typeof error === "object") {
    const record = error as { code?: unknown; message?: unknown };
    return `${String(record.code ?? "")} ${String(record.message ?? "")}`;
  }
  return "";
}

/**
 * Classifies a failed v3 page/data probe into the three operator states the setup screen
 * distinguishes: transient database/network failure, incomplete migration/bootstrap, or an
 * unknown transient error. Never claims a fresh install for an outage.
 */
export function classifyV3SetupError(error: unknown): V3SetupClassification {
  const text = errorText(error);
  if (TRANSIENT_PATTERNS.some((pattern) => pattern.test(text))) {
    return {
      state: "transient",
      code: /password authentication failed|no pg_hba/i.test(text)
        ? "db_auth_failed"
        : /timeout/i.test(text)
          ? "db_timeout"
          : "db_unavailable",
    };
  }
  if (INCOMPLETE_PATTERNS.some((pattern) => pattern.test(text))) {
    return {
      state: "incomplete",
      code: /permission denied|must be owner/i.test(text)
        ? "role_unconfigured"
        : "migrations_pending",
    };
  }
  return { state: "transient", code: "db_error" };
}

export function unconfiguredSetupState(): V3SetupClassification {
  return { state: "unconfigured", code: "postgres_not_configured" };
}
