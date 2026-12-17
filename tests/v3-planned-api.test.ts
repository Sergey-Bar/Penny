import { afterEach, describe, expect, it, vi } from "vitest";
import {
  deletePlannedItem,
  getPlanned,
  plannedAction,
  savePlannedItem,
  setPlannedItemStatus,
} from "@/lib/api/v3-planned";

const answer = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });

describe("v3 planned API client", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("uses the v3 paths and payloads", async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => answer({ success: true }));
    vi.stubGlobal("fetch", fetchMock);

    await getPlanned();
    await savePlannedItem({ description: "Sofa" });
    await deletePlannedItem(4);
    await setPlannedItemStatus(4, "cancelled");
    await plannedAction("match");
    await plannedAction("link", { itemId: 4, txnId: 9 });

    const calls = fetchMock.mock.calls.map(([url, init]) => ({
      url,
      method: (init as RequestInit | undefined)?.method,
      body: (init as RequestInit | undefined)?.body,
    }));
    expect(calls.map((call) => call.url)).toEqual([
      "/api/v3/planned",
      "/api/v3/planned",
      "/api/v3/planned/4",
      "/api/v3/planned/4",
      "/api/v3/planned/act",
      "/api/v3/planned/act",
    ]);
    expect(calls.map((call) => call.method)).toEqual([
      undefined,
      "POST",
      "DELETE",
      "PATCH",
      "POST",
      "POST",
    ]);
    expect(JSON.parse(String(calls[1].body))).toEqual({ item: { description: "Sofa" } });
    expect(JSON.parse(String(calls[3].body))).toEqual({ status: "cancelled" });
    expect(JSON.parse(String(calls[4].body))).toEqual({ action: "match" });
    expect(JSON.parse(String(calls[5].body))).toEqual({
      action: "link",
      itemId: 4,
      txnId: 9,
    });
  });
});
