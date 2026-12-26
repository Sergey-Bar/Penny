import { describe, expect, it } from "vitest";
import { createBudget, isDomainError, type SqlClient } from "@penny/db";

function fakeClient(): SqlClient {
  const tx = {
    query: async () => ({ rows: [], rowCount: 0 }),
    get: async () => undefined,
    all: async () => [],
  };
  return {
    ...tx,
    transaction: async <T>(fn: (client: SqlClient) => Promise<T>) => fn(tx as unknown as SqlClient),
    close: async () => {},
  } as unknown as SqlClient;
}

describe("v3 budget period validation", () => {
  it.each(["2026-13", "2026-00", "2026-1", "2026-99"])(
    "rejects invalid month %s",
    async (period) => {
      const error = await createBudget(fakeClient(), "1", {
        categoryId: 1,
        monthlyAmount: "100.00",
        period,
      }).catch((reason: unknown) => reason);
      expect(isDomainError(error)).toBe(true);
      if (isDomainError(error)) {
        expect(error.status).toBe(400);
        expect(error.fields).toEqual({ period: "expected YYYY-MM" });
      }
    },
  );
});
