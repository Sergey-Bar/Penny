import { afterEach, describe, expect, it, vi } from "vitest";
import { getPreference, setPreference } from "@/lib/api/v3-preferences";

const answer = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });

describe("v3 preferences API client", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("uses the v3 preference path, key and profile header", async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) =>
      answer({ value: null, revision: 0 }),
    );
    fetchMock
      .mockResolvedValueOnce(answer({ value: { theme: "dark" }, revision: 3 }))
      .mockResolvedValueOnce(answer({ revision: 4 }));
    vi.stubGlobal("fetch", fetchMock);

    expect(await getPreference("studio", 7)).toEqual({ value: { theme: "dark" }, revision: 3 });
    expect(await setPreference("studio", 3, { theme: "light" }, 7)).toEqual({ revision: 4 });

    const calls = fetchMock.mock.calls.map(([url, init]) => ({
      url,
      method: (init as RequestInit | undefined)?.method,
      headers: Object.fromEntries(
        new Headers((init as RequestInit | undefined)?.headers).entries(),
      ),
      body: (init as RequestInit | undefined)?.body,
    }));
    expect(calls[0].url).toBe("/api/v3/preferences?key=studio");
    expect(calls[0].method).toBeUndefined();
    expect(calls[0].headers).toMatchObject({ "x-profile-id": "7" });
    expect(calls[1].url).toBe("/api/v3/preferences");
    expect(calls[1].method).toBe("PUT");
    expect(calls[1].headers).toMatchObject({
      "content-type": "application/json",
      "x-profile-id": "7",
    });
    expect(JSON.parse(String(calls[1].body))).toEqual({
      key: "studio",
      revision: 3,
      value: { theme: "light" },
    });
  });
});
