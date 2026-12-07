import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  setActiveProfile: vi.fn(),
  useQuery: vi.fn(),
}));
vi.mock("@/lib/workspace-store", () => ({
  setActiveProfile: mocks.setActiveProfile,
  getActiveWorkspaceIdSync: () => null,
  getActiveProfileIdSync: () => null,
}));
vi.mock("@tanstack/react-query", () => ({ useQuery: mocks.useQuery }));

import { startDemo, useDemoState } from "@/lib/demo";

beforeEach(() => {
  vi.unstubAllGlobals();
  mocks.setActiveProfile.mockReset();
  mocks.useQuery.mockReset();
  mocks.useQuery.mockImplementation((options: unknown) => options);
});

describe("demo client", () => {
  it("reads the demo state through the shared query hook", async () => {
    const state = { available: true, active: false, workspaceId: null, profiles: [] };
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify(state), { status: 200 })),
    );
    const options = useDemoState() as unknown as { queryFn: () => Promise<unknown> };
    await expect(options.queryFn()).resolves.toEqual(state);
    expect(fetch).toHaveBeenCalledWith(
      "/api/demo",
      expect.objectContaining({ headers: expect.any(Headers) }),
    );
  });

  it("starts or resets the demo and activates its profile", async () => {
    const result = { workspace: { id: 4 }, profile: { id: 9, workspaceId: 4 } };
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(result), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(startDemo(true)).resolves.toEqual(result);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/demo/reset",
      expect.objectContaining({ method: "POST" }),
    );
    expect(mocks.setActiveProfile).toHaveBeenCalledWith(result.profile);
  });
});
