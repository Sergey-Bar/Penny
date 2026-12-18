import { afterEach, describe, expect, it, vi } from "vitest";
import { getSettings, updateSettings } from "@/lib/api/v3-settings";

const answer = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });

describe("v3 settings API client", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("reads and patches the v3 settings with the profile header", async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) =>
      answer({ monthsToSync: 6 }),
    );
    fetchMock
      .mockResolvedValueOnce(answer({ monthsToSync: 3 }))
      .mockResolvedValueOnce(answer({ monthsToSync: 6 }));
    vi.stubGlobal("fetch", fetchMock);

    expect(await getSettings(7)).toEqual({ monthsToSync: 3 });
    expect(await updateSettings({ monthsToSync: 6 }, 7)).toEqual({ monthsToSync: 6 });

    const calls = fetchMock.mock.calls.map(([url, init]) => ({
      url,
      method: (init as RequestInit | undefined)?.method,
      headers: Object.fromEntries(
        new Headers((init as RequestInit | undefined)?.headers).entries(),
      ),
      body: (init as RequestInit | undefined)?.body,
    }));
    expect(calls[0].url).toBe("/api/v3/settings");
    expect(calls[0].headers).toMatchObject({ "x-profile-id": "7" });
    expect(calls[1].method).toBe("PUT");
    expect(JSON.parse(String(calls[1].body))).toEqual({ monthsToSync: 6 });
  });
});
