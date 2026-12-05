import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

// The store reads window.localStorage once at module load, so each test imports a fresh copy
// after stubbing the browser globals it would see in a real tab.
const WS_KEY = "penny.activeWorkspaceId";
const PROFILE_KEY = "penny.activeProfileId";

function fakeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: vi.fn((key: string) => data.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => {
      data.set(key, String(value));
    }),
    removeItem: vi.fn((key: string) => {
      data.delete(key);
    }),
  };
}

async function loadStore(storage = fakeStorage()) {
  vi.stubGlobal("window", { localStorage: storage });
  vi.resetModules();
  const store = await import("@/lib/workspace-store");
  return { store, storage };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("workspace-store without a window", () => {
  it("defaults both ids to null during server rendering", async () => {
    vi.resetModules();
    const store = await import("@/lib/workspace-store");

    expect(store.getActiveWorkspaceIdSync()).toBeNull();
    expect(store.getActiveProfileIdSync()).toBeNull();
  });

  it("returns the null server snapshots from the hooks", async () => {
    vi.resetModules();
    const store = await import("@/lib/workspace-store");

    function Probe() {
      const workspace = store.useActiveWorkspaceId();
      const profile = store.useActiveProfileId();
      return createElement("span", null, `${workspace ?? "null"}:${profile ?? "null"}`);
    }

    store.setActiveWorkspaceId(4);
    store.setActiveProfile({ id: 8, workspaceId: 4 });
    expect(renderToStaticMarkup(createElement(Probe))).toBe("<span>null:null</span>");
  });
});

describe("workspace-store persistence", () => {
  it("loads a valid stored workspace and profile id", async () => {
    const { store } = await loadStore(fakeStorage({ [WS_KEY]: "7", [PROFILE_KEY]: "3" }));

    expect(store.getActiveWorkspaceIdSync()).toBe(7);
    expect(store.getActiveProfileIdSync()).toBe(3);
  });

  it("ignores non-integer, zero and negative stored ids", async () => {
    for (const value of ["abc", "0", "-1", "1.5", ""]) {
      const { store } = await loadStore(fakeStorage({ [WS_KEY]: value, [PROFILE_KEY]: value }));
      expect(store.getActiveWorkspaceIdSync(), value).toBeNull();
      expect(store.getActiveProfileIdSync(), value).toBeNull();
    }
  });

  it("survives a storage that throws while reading", async () => {
    const storage = fakeStorage();
    storage.getItem.mockImplementation(() => {
      throw new Error("private mode");
    });
    const { store } = await loadStore(storage);

    expect(store.getActiveWorkspaceIdSync()).toBeNull();
    expect(store.getActiveProfileIdSync()).toBeNull();
  });

  it("writes a new workspace, skips the same value and removes it on null", async () => {
    const { store, storage } = await loadStore();

    store.setActiveWorkspaceId(5);
    expect(store.getActiveWorkspaceIdSync()).toBe(5);
    expect(storage.setItem).toHaveBeenCalledWith(WS_KEY, "5");

    storage.setItem.mockClear();
    store.setActiveWorkspaceId(5);
    expect(storage.setItem).not.toHaveBeenCalled();

    store.setActiveWorkspaceId(null);
    expect(store.getActiveWorkspaceIdSync()).toBeNull();
    expect(storage.removeItem).toHaveBeenCalledWith(WS_KEY);
  });

  it("keeps memory working when writing to localStorage fails", async () => {
    const storage = fakeStorage();
    storage.setItem.mockImplementation(() => {
      throw new Error("quota");
    });
    storage.removeItem.mockImplementation(() => {
      throw new Error("quota");
    });
    const { store } = await loadStore(storage);

    store.setActiveWorkspaceId(9);
    expect(store.getActiveWorkspaceIdSync()).toBe(9);
    store.setActiveWorkspaceId(null);
    expect(store.getActiveWorkspaceIdSync()).toBeNull();
  });
});

describe("active profile", () => {
  it("stores the profile and its workspace together", async () => {
    const { store, storage } = await loadStore();

    store.setActiveProfile({ id: 12, workspaceId: 5 });

    expect(store.getActiveProfileIdSync()).toBe(12);
    expect(store.getActiveWorkspaceIdSync()).toBe(5);
    expect(storage.setItem).toHaveBeenCalledWith(PROFILE_KEY, "12");
    expect(storage.setItem).toHaveBeenCalledWith(WS_KEY, "5");
  });

  it("does not rewrite an unchanged profile but follows a workspace switch", async () => {
    const { store, storage } = await loadStore();
    store.setActiveProfile({ id: 12, workspaceId: 5 });
    storage.setItem.mockClear();

    store.setActiveProfile({ id: 12, workspaceId: 6 });

    expect(storage.setItem.mock.calls).toEqual([[WS_KEY, "6"]]);
    expect(store.getActiveProfileIdSync()).toBe(12);
    expect(store.getActiveWorkspaceIdSync()).toBe(6);
  });

  it("keeps the selected profile in memory when storage is unavailable", async () => {
    const storage = fakeStorage();
    storage.setItem.mockImplementation(() => {
      throw new Error("private mode");
    });
    const { store } = await loadStore(storage);

    store.setActiveProfile({ id: 2, workspaceId: 1 });

    expect(store.getActiveProfileIdSync()).toBe(2);
    expect(store.getActiveWorkspaceIdSync()).toBe(1);
  });
});
