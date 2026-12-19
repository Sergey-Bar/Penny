import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, errorResponse } from "@/server/lib/api-error";

afterEach(() => vi.restoreAllMocks());

const pgError = (code: string) =>
  Object.assign(new Error('relation "secret_table" does not exist'), { code });

const domainError = (message: string, props: Record<string, unknown>) =>
  Object.assign(new Error(message), { name: "DomainError", ...props });

const dbError = (props: Record<string, unknown>) =>
  Object.assign(new Error("db failure on secret_table"), { name: "DbError", ...props });

describe("errorResponse PostgreSQL SQLSTATE coverage", () => {
  const cases: [string, number, string | undefined, string | null][] = [
    ["23502", 400, "bad_request", null],
    ["22P02", 400, "bad_request", null],
    ["22001", 400, "bad_request", null],
    ["22003", 400, "bad_request", null],
    ["55P03", 503, "db_busy", "1"],
    ["08000", 503, "db_unavailable", "1"],
    ["08006", 503, "db_unavailable", "1"],
    ["08001", 503, "db_unavailable", "1"],
    ["08003", 503, "db_unavailable", "1"],
    ["08004", 503, "db_unavailable", "1"],
    ["53300", 503, "db_unavailable", "1"],
    ["57P01", 503, "db_unavailable", "1"],
    ["ECONNREFUSED", 503, "db_unavailable", "1"],
    ["ETIMEDOUT", 503, "db_unavailable", "1"],
    ["ECONNRESET", 503, "db_unavailable", "1"],
  ];
  for (const [sqlstate, status, code, retryAfter] of cases) {
    it(`${sqlstate} → ${status}`, async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      const res = errorResponse("test", pgError(sqlstate));
      expect(res.status).toBe(status);
      expect(res.headers.get("retry-after")).toBe(retryAfter);
      expect(await res.json()).toMatchObject({ code });
    });
  }

  it("does not map SQLite codes on the v3 surface but keeps them for legacy routes", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(errorResponse("v3/test", pgError("SQLITE_BUSY")).status).toBe(500);
    const legacy = errorResponse("legacy/test", pgError("SQLITE_BUSY_SNAPSHOT"));
    expect(legacy.status).toBe(503);
    expect(await legacy.json()).toMatchObject({ code: "db_busy" });
  });
});

describe("errorResponse typed ApiError fields", () => {
  it("keeps fields, details and retryable on a typed error", async () => {
    const res = errorResponse(
      "test",
      new ApiError(
        "Invalid request",
        400,
        "validation_failed",
        { reason: "bad" },
        {
          fields: { name: "Required" },
          retryable: false,
        },
      ),
    );
    expect(res.status).toBe(400);
    expect(res.headers.get("retry-after")).toBeNull();
    expect(await res.json()).toEqual({
      error: "Invalid request",
      code: "validation_failed",
      fields: { name: "Required" },
      retryable: false,
      details: { reason: "bad" },
    });
  });

  it("adds Retry-After for 503 and 429 typed errors", async () => {
    const busy = errorResponse(
      "test",
      new ApiError("Busy", 503, "db_busy", undefined, {
        retryable: true,
      }),
    );
    expect(busy.status).toBe(503);
    expect(busy.headers.get("retry-after")).toBe("1");
    expect(await busy.json()).toMatchObject({ retryable: true });

    const throttled = errorResponse("test", new ApiError("Slow down", 429, "rate_limited"));
    expect(throttled.status).toBe(429);
    expect(throttled.headers.get("retry-after")).toBe("1");
    expect(await throttled.json()).toEqual({ error: "Slow down", code: "rate_limited" });
  });
});

describe("errorResponse DomainError", () => {
  it("carries safe copy, fields, details and retryable", async () => {
    const res = errorResponse(
      "test",
      domainError("Already moved", {
        status: 409,
        code: "conflict",
        fields: { id: "outdated" },
        details: { expected: 2 },
        retryable: false,
      }),
    );
    expect(res.status).toBe(409);
    expect(res.headers.get("retry-after")).toBeNull();
    expect(await res.json()).toEqual({
      error: "Already moved",
      code: "conflict",
      fields: { id: "outdated" },
      retryable: false,
      details: { expected: 2 },
    });
  });

  it("falls back to a 400 with invalid attributes", async () => {
    const res = errorResponse(
      "test",
      domainError("", {
        status: 200,
        code: 123,
        fields: "not-a-map",
        details: "not-a-map",
        retryable: "yes",
      }),
    );
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "Invalid request" });
  });

  it("returns Retry-After for a retryable 503 DomainError", async () => {
    const res = errorResponse(
      "test",
      domainError("Try again", { status: 503, code: "db_busy", retryable: true }),
    );
    expect(res.status).toBe(503);
    expect(res.headers.get("retry-after")).toBe("1");
    expect(await res.json()).toMatchObject({ retryable: true });
  });
});

describe("errorResponse DbError categories", () => {
  for (const [category, code] of [
    ["retryable", "db_busy"],
    ["timeout", "db_timeout"],
    ["unavailable", "db_unavailable"],
  ] as const) {
    it(`maps the ${category} category to 503 ${code}`, async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      const res = errorResponse("test", dbError({ category }));
      expect(res.status).toBe(503);
      expect(res.headers.get("retry-after")).toBe("1");
      const body = await res.json();
      expect(body).toMatchObject({ code, retryable: true });
      expect(JSON.stringify(body)).not.toContain("secret_table");
    });
  }

  it("maps a constraint category through its SQLSTATE without leaking details", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const res = errorResponse("test", dbError({ category: "constraint", code: "23505" }));
    expect(res.status).toBe(409);
    expect(res.headers.get("retry-after")).toBeNull();
    const body = await res.json();
    expect(body).toMatchObject({ code: "conflict", retryable: false });
    expect(JSON.stringify(body)).not.toContain("secret_table");
  });

  it("falls back to the generic 500 for unknown categories and unmapped constraints", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(errorResponse("test", dbError({ category: "constraint", code: "XX999" })).status).toBe(
      500,
    );
    expect(errorResponse("test", dbError({ category: "constraint" })).status).toBe(500);
    expect(errorResponse("test", dbError({ category: "something-else" })).status).toBe(500);
    expect(quiet).toHaveBeenCalled();
  });

  it("still maps a DbError without a category through its SQLSTATE", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const res = errorResponse("test", dbError({ code: "23503" }));
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ code: "conflict" });
  });
});
