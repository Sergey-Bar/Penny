import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ isDemoWorkspace: vi.fn() }));
vi.mock("@/server/demo/workspace", () => ({ isDemoWorkspace: mocks.isDemoWorkspace }));

import { DEMO_BLOCKED_MESSAGE, isDemoMode, isReadOnlyDemo } from "@/server/demo/mode";
import { demoBlockedResponse, demoWorkspaceBlockedResponse } from "@/server/demo/guard";

describe("demo outbound guard", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("answers with one message and 403 in demo mode", async () => {
    vi.stubEnv("PENNY_DEMO", "1");
    expect(isDemoMode()).toBe(true);
    const res = demoBlockedResponse();
    expect(res?.status).toBe(403);
    expect(await res?.json()).toEqual({ error: DEMO_BLOCKED_MESSAGE, code: "demo_read_only" });
  });

  it("stays out of the way of a normal install", () => {
    vi.stubEnv("PENNY_DEMO", "");
    expect(demoBlockedResponse()).toBeNull();
  });
});

describe("read-only demo", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("defaults to read-only on the public host", () => {
    vi.stubEnv("VERCEL", "1");
    expect(isReadOnlyDemo()).toBe(true);
  });

  it("leaves the local demo writable unless asked", () => {
    vi.stubEnv("PENNY_DEMO", "1");
    vi.stubEnv("PENNY_DEMO_READONLY", "");
    expect(isReadOnlyDemo()).toBe(false);
    vi.stubEnv("PENNY_DEMO_READONLY", "1");
    expect(isReadOnlyDemo()).toBe(true);
  });

  it("is off for a normal install, even with the read-only flag set", () => {
    vi.stubEnv("PENNY_DEMO", "");
    vi.stubEnv("PENNY_DEMO_READONLY", "1");
    expect(isReadOnlyDemo()).toBe(false);
  });
});

describe("in-app demo workspace guard", () => {
  it("answers 403 for a demo workspace and stays out of the way otherwise", async () => {
    mocks.isDemoWorkspace.mockReturnValue(true);
    const res = demoWorkspaceBlockedResponse(7);
    expect(res?.status).toBe(403);
    expect(await res?.json()).toEqual({ error: DEMO_BLOCKED_MESSAGE, code: "demo_read_only" });

    mocks.isDemoWorkspace.mockReturnValue(false);
    expect(demoWorkspaceBlockedResponse(1)).toBeNull();
  });
});
