import { afterEach, describe, expect, it, vi } from "vitest";
import { errorResponse } from "@/server/lib/api-error";

// The shape node-postgres throws: a SQLSTATE code and a message naming tables and values.
const pgError = (code: string) =>
  Object.assign(new Error('duplicate key value violates unique constraint "uq_accounts_1"'), {
    code,
    detail: "Key (workspace_id, number)=(1, 12345) already exists.",
  });

afterEach(() => vi.restoreAllMocks());

describe("errorResponse maps PostgreSQL failures", () => {
  const cases: [string, number, string | undefined, string | null][] = [
    ["23505", 409, "conflict", null],
    ["23503", 409, "conflict", null],
    ["23514", 400, "bad_request", null],
    ["40P01", 503, "db_busy", "1"],
    ["40001", 503, "db_busy", "1"],
    ["57014", 503, "db_timeout", "1"],
    ["42P01", 500, undefined, null],
  ];
  for (const [sqlstate, status, code, retryAfter] of cases) {
    it(`${sqlstate} → ${status}`, async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      const res = errorResponse("test", pgError(sqlstate));
      expect(res.status).toBe(status);
      expect(res.headers.get("retry-after")).toBe(retryAfter);
      const body = (await res.json()) as { error: string; code?: string };
      expect(body.code).toBe(code);
      expect(JSON.stringify(body)).not.toMatch(/uq_accounts_1|12345/);
    });
  }

  it("does not treat a prototype key as a SQLSTATE", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(errorResponse("test", pgError("constructor")).status).toBe(500);
  });
});
