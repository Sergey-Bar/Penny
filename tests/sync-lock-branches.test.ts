import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  db: null as unknown,
  acquire: true,
  held: [] as boolean[],
  liveCredential: [] as boolean[],
  released: [] as string[],
}));

vi.mock("@/server/v3/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/v3/db")>();
  return { ...actual, v3Database: () => state.db };
});
vi.mock("@penny/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@penny/db")>();
  return {
    ...actual,
    acquireRuntimeLock: vi.fn(async () => state.acquire),
    isRuntimeLockHeld: vi.fn(async () => state.held.shift() ?? false),
    hasLiveCredentialLock: vi.fn(async () => state.liveCredential.shift() ?? false),
    releaseRuntimeLock: vi.fn(async (_db: unknown, name: string, owner: string) => {
      state.released.push(`${name}|${owner}`);
    }),
    heartbeatRuntimeLock: vi.fn(async () => true),
  };
});

import { isSyncRunning, tryAcquireCredentialSync, tryAcquireSync } from "@/server/sync/lock";

describe("sync lock fallback and acquisition races", () => {
  beforeEach(() => {
    state.db = null;
    state.acquire = true;
    state.held = [];
    state.liveCredential = [];
    state.released = [];
  });

  it("reports no lock and returns no-op leases when PostgreSQL is not configured", async () => {
    expect(await isSyncRunning()).toBe(false);
    const full = await tryAcquireSync("manual");
    expect(full).not.toBeNull();
    expect(full!.owner).toContain("sync:manual:");
    expect(await full!.heartbeat()).toBe(true);
    await full!();
    await full!();
    const credential = await tryAcquireCredentialSync(4, "scheduled");
    expect(credential).not.toBeNull();
    expect(credential!.owner).toContain("sync:credential:4:scheduled:");
    expect(await credential!.heartbeat()).toBe(true);
    await credential!();
  });

  it("releases a full sync lock when a credential lease appears during acquisition", async () => {
    state.db = {};
    state.held = [false];
    state.liveCredential = [false, true];
    expect(await tryAcquireSync("manual")).toBeNull();
    expect(state.released).toHaveLength(1);
    expect(state.released[0]).toMatch(/^sync\|sync:manual:/);
  });

  it("releases a credential lock when a full sync takes the lock during acquisition", async () => {
    state.db = {};
    state.held = [false, true];
    expect(await tryAcquireCredentialSync(5)).toBeNull();
    expect(state.released).toHaveLength(1);
    expect(state.released[0]).toMatch(/^sync:credential:5\|sync:credential:5:manual:/);
  });
});
