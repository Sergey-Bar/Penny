import { beforeEach, describe, expect, it, vi } from "vitest";

const storage = new Map<string, string>();
let cookie = "";

vi.stubGlobal("window", {
  localStorage: {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  },
});
vi.stubGlobal("document", {
  get cookie() {
    return cookie;
  },
  set cookie(value: string) {
    cookie = value;
  },
});

import { setActiveWorkspaceId } from "@/lib/workspace-store";

beforeEach(() => {
  storage.clear();
  cookie = "";
  setActiveWorkspaceId(null);
});

describe("active workspace cookie", () => {
  it("mirrors the selected workspace for server pages", () => {
    setActiveWorkspaceId(7);
    setActiveWorkspaceId(7);
    expect(cookie).toContain("penny_workspace_id=7");
    expect(storage.get("penny.activeWorkspaceId")).toBe("7");
  });

  it("clears the cookie when there is no active workspace", () => {
    setActiveWorkspaceId(7);
    setActiveWorkspaceId(null);
    expect(cookie).not.toContain("penny_workspace_id=7");
    expect(storage.has("penny.activeWorkspaceId")).toBe(false);
  });

  it("mirrors a stored workspace on first load", async () => {
    storage.set("penny.activeWorkspaceId", "3");
    cookie = "";
    vi.resetModules();
    await import("@/lib/workspace-store");
    expect(cookie).toContain("penny_workspace_id=3");
  });
});
