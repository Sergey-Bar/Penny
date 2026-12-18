import { afterEach, describe, expect, it, vi } from "vitest";
import {
  addPayeeAliasAction,
  assignPayeeAction,
  backfillPayeesAction,
  createPayeeAction,
  getPayees,
  mergePayeesAction,
  previewPayeeMergeAction,
} from "@/lib/api/v3-payees";

const answer = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });

describe("v3 payees API client", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("uses the v3 payee actions", async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => answer({}));
    fetchMock
      .mockResolvedValueOnce(answer({ payees: [], report: [] }))
      .mockResolvedValueOnce(answer({ payee: { id: 1, name: "Wolt" } }))
      .mockResolvedValueOnce(answer({ added: true }))
      .mockResolvedValueOnce(answer({ assigned: true }))
      .mockResolvedValueOnce(answer({ preview: { aliases: [], transactions: 0 } }))
      .mockResolvedValueOnce(answer({ aliases: 1, transactions: 2 }))
      .mockResolvedValueOnce(answer({ created: 1, assigned: 3 }));
    vi.stubGlobal("fetch", fetchMock);

    await getPayees("2026-02-01", "2026-02-28");
    await createPayeeAction("Wolt", 3);
    await addPayeeAliasAction(1, "wolt il", "wolt");
    await assignPayeeAction(9, 1);
    await previewPayeeMergeAction(1, 2);
    await mergePayeesAction(1, 2);
    await backfillPayeesAction();

    const calls = fetchMock.mock.calls.map(([url, init]) => ({
      url,
      method: (init as RequestInit | undefined)?.method,
      body: (init as RequestInit | undefined)?.body,
    }));
    expect(calls[0].url).toBe("/api/v3/payees?from=2026-02-01&to=2026-02-28");
    expect(calls[1].url).toBe("/api/v3/payees");
    expect(calls.map((call) => call.method)).toEqual([
      undefined,
      "POST",
      "POST",
      "POST",
      "POST",
      "POST",
      "POST",
    ]);
    expect(JSON.parse(String(calls[1].body))).toEqual({
      action: "create",
      name: "Wolt",
      defaultCategoryId: 3,
    });
    expect(JSON.parse(String(calls[2].body))).toEqual({
      action: "alias",
      id: 1,
      pattern: "wolt il",
      sourceKey: "wolt",
    });
    expect(JSON.parse(String(calls[3].body))).toEqual({
      action: "assign",
      transactionId: 9,
      payeeId: 1,
    });
    expect(JSON.parse(String(calls[4].body))).toEqual({
      action: "merge-preview",
      id: 1,
      targetId: 2,
    });
    expect(JSON.parse(String(calls[5].body))).toEqual({ action: "merge", id: 1, targetId: 2 });
    expect(JSON.parse(String(calls[6].body))).toEqual({ action: "backfill" });
  });
});
