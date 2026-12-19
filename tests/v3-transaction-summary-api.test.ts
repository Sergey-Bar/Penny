import { afterEach, describe, expect, it, vi } from "vitest";
import { getMerchantRows, getTransactionsSummary } from "@/lib/api/v3-transaction-summary";

const answer = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });

describe("v3 transaction summary client", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("uses the v3 summary and merchant paths", async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => answer({}));
    fetchMock
      .mockResolvedValueOnce(answer({ net: 0 }))
      .mockResolvedValueOnce(answer({ merchants: [] }));
    vi.stubGlobal("fetch", fetchMock);

    expect(await getTransactionsSummary("2026-02-01", "2026-02-28", [1, 2])).toEqual({ net: 0 });
    expect(await getMerchantRows()).toEqual({ merchants: [] });
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      "/api/v3/transactions/summary?from=2026-02-01&to=2026-02-28&credentialIds=1&credentialIds=2",
      "/api/v3/transactions/merchants",
    ]);
  });
});
