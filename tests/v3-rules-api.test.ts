import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createRule,
  createRuleWithPast,
  deleteExcludedMerchantRule,
  deleteRule,
  getCategories,
  listExcludedMerchants,
  listRules,
  previewRule,
  undoRuleApplication,
} from "@/lib/api/v3-rules";

const answer = (body: unknown, status = 200) =>
  new Response(body == null ? null : JSON.stringify(body), {
    status,
    headers: body == null ? undefined : { "content-type": "application/json" },
  });

describe("v3 rules API client", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("uses the v3 rule paths and payloads", async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => answer([]));
    fetchMock
      .mockResolvedValueOnce(answer([]))
      .mockResolvedValueOnce(answer({ id: 5 }, 201))
      .mockResolvedValueOnce(answer(null, 204))
      .mockResolvedValueOnce(answer({ count: 0, sample: [] }))
      .mockResolvedValueOnce(answer({ id: 5, applied: 0, undoToken: null }, 201))
      .mockResolvedValueOnce(answer({ ok: true }))
      .mockResolvedValueOnce(
        answer([
          { id: 1, name: "Groceries", kind: "expense" },
          { id: 2, name: "Salary", kind: "income" },
        ]),
      )
      .mockResolvedValueOnce(answer({ rules: [] }))
      .mockResolvedValueOnce(answer({ success: true }));
    vi.stubGlobal("fetch", fetchMock);

    const rule = { field: "merchant", op: "contains", value: "wolt", kind: "expense" } as const;
    await listRules();
    await createRule(rule);
    await deleteRule(5);
    await previewRule(rule);
    await createRuleWithPast(rule, true);
    await undoRuleApplication("00000000-0000-0000-0000-000000000000");
    const categories = await getCategories();
    await listExcludedMerchants();
    await deleteExcludedMerchantRule(3);

    const calls = fetchMock.mock.calls.map(([url, init]) => ({
      url,
      method: (init as RequestInit | undefined)?.method,
      body: (init as RequestInit | undefined)?.body,
    }));
    expect(calls.map((call) => call.url)).toEqual([
      "/api/v3/rules",
      "/api/v3/rules",
      "/api/v3/rules/5",
      "/api/v3/rules/preview",
      "/api/v3/rules",
      "/api/v3/rules/undo",
      "/api/v3/categories",
      "/api/v3/excluded-merchants",
      "/api/v3/excluded-merchants/3",
    ]);
    expect(calls.map((call) => call.method)).toEqual([
      undefined,
      "POST",
      "DELETE",
      "POST",
      "POST",
      "POST",
      undefined,
      undefined,
      "DELETE",
    ]);
    expect(JSON.parse(String(calls[1].body))).toEqual(rule);
    expect(JSON.parse(String(calls[3].body))).toEqual({ rule });
    expect(JSON.parse(String(calls[4].body))).toEqual({ ...rule, applyToPast: true });
    expect(categories).toEqual([{ id: 1, name: "Groceries", kind: "expense" }]);
  });
});
