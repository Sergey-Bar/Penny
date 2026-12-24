import { describe, expect, it } from "vitest";
import { listTransactions, isDomainError, parsePlanningOverrides, type SqlClient } from "@penny/db";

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

describe("calendar date edge validation", () => {
  it("rejects a crafted cursor with an impossible date", async () => {
    const cursor = Buffer.from(JSON.stringify(["2026-02-30", 5]), "utf8").toString("base64url");
    const error = await listTransactions(fakeClient(), "1", { cursor }).catch(
      (reason: unknown) => reason,
    );
    expect(isDomainError(error)).toBe(true);
    if (isDomainError(error)) {
      expect(error.status).toBe(400);
      expect(error.fields).toMatchObject({ cursor: expect.any(String) });
    }
  });

  it("drops impossible asOf dates from planning overrides", () => {
    expect(parsePlanningOverrides(JSON.stringify({ values: {}, asOf: "2026-02-30" }))).toEqual({
      overrides: {},
      asOf: null,
    });
    expect(parsePlanningOverrides(JSON.stringify({ values: {}, asOf: "2026-02-28" }))).toEqual({
      overrides: {},
      asOf: "2026-02-28",
    });
  });
});
