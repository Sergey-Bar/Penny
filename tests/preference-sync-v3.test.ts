import { afterEach, describe, expect, it, vi } from "vitest";

const getPreference = vi.hoisted(() => vi.fn());
const putPreference = vi.hoisted(() => vi.fn());
const getActiveWorkspaceIdSync = vi.hoisted(() => vi.fn(() => 1));
const getActiveProfileIdSync = vi.hoisted(() => vi.fn(() => 7));

vi.mock("@/lib/api", () => ({ getPreference, putPreference }));
vi.mock("@/lib/workspace-store", () => ({
  getActiveWorkspaceIdSync,
  getActiveProfileIdSync,
}));

import { loadPreference, storePreference } from "@/lib/preference-sync";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("preference sync v3 guard", () => {
  it("never calls the legacy preference API from /v3", async () => {
    vi.stubGlobal("window", { location: { pathname: "/v3/settings" } });
    // Must look like "no stored preference" so callers such as StudioProvider don't parse the
    // wrapper object as a preference value and reset local preferences on every v3 load.
    await expect(loadPreference("theme")).resolves.toBeNull();
    await expect(storePreference("theme", "dark")).resolves.toBeUndefined();
    expect(getPreference).not.toHaveBeenCalled();
    expect(putPreference).not.toHaveBeenCalled();
  });

  it("keeps the legacy API outside /v3", async () => {
    vi.stubGlobal("window", { location: { pathname: "/settings/appearance" } });
    getPreference.mockResolvedValue({ revision: 3, value: "light" });
    putPreference.mockResolvedValue({ revision: 4, value: "dark" });
    await expect(loadPreference("theme")).resolves.toBe("light");
    await storePreference("theme", "dark");
    expect(getPreference).toHaveBeenCalledWith("theme", 1);
    expect(putPreference).toHaveBeenCalledWith("theme", "dark", 3, 1);
  });
});
