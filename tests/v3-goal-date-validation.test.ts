import { describe, expect, it } from "vitest";
import { createGoal, isDomainError, type SqlClient } from "@penny/db";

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

describe("v3 goal target date validation", () => {
  it.each(["2026-02-30", "2026-13-01", "2026-00-10"])(
    "rejects impossible calendar date %s",
    async (targetDate) => {
      const error = await createGoal(fakeClient(), "1", {
        name: "Trip",
        targetAmount: "5000.00",
        targetDate,
      }).catch((reason: unknown) => reason);
      expect(isDomainError(error)).toBe(true);
      if (isDomainError(error)) {
        expect(error.status).toBe(400);
        expect(error.fields).toEqual({ targetDate: "expected YYYY-MM-DD" });
      }
    },
  );
});
