import { afterEach, describe, expect, it, vi } from "vitest";
import { getTrackerSpend } from "@/lib/api/v3-trackers";
import { getWellbeing, postWellbeing } from "@/lib/api/v3-wellbeing";

const answer = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });

describe("v3 summary widgets client", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("uses the wellbeing and tracker paths", async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => answer([]));
    fetchMock
      .mockResolvedValueOnce(answer([{ date: "2026-01-01", score: 50 }]))
      .mockResolvedValueOnce(answer([{ date: "2026-01-01", score: 50 }]))
      .mockResolvedValueOnce(answer({ spent: 100 }));
    vi.stubGlobal("fetch", fetchMock);

    expect(await getWellbeing()).toEqual([{ date: "2026-01-01", score: 50 }]);
    expect(await postWellbeing([0, 1, 2, 3, 4])).toEqual([{ date: "2026-01-01", score: 50 }]);
    expect(await getTrackerSpend("tag", "trip", "2026-02-01", "2026-02-28")).toEqual({
      spent: 100,
    });
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      "/api/v3/wellbeing",
      "/api/v3/wellbeing",
      "/api/v3/trackers/spend?dimension=tag&target=trip&from=2026-02-01&to=2026-02-28",
    ]);
    expect((fetchMock.mock.calls[1][1] as RequestInit).method).toBe("POST");
  });
});
