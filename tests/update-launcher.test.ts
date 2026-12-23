import { afterEach, describe, expect, it, vi } from "vitest";
import { launcherUpdateState } from "../src/server/update/launcher";

const env = {
  PENNY_LAUNCHER_CONTROL: "http://127.0.0.1:43111",
  PENNY_LAUNCHER_TOKEN: "t".repeat(32),
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("launcher update state", () => {
  it("returns null when the loopback control endpoint is not configured or not loopback", async () => {
    expect(await launcherUpdateState({})).toBeNull();
    expect(
      await launcherUpdateState({
        PENNY_LAUNCHER_CONTROL: "https://127.0.0.1:43111",
        PENNY_LAUNCHER_TOKEN: "t".repeat(32),
      }),
    ).toBeNull();
    expect(
      await launcherUpdateState({
        PENNY_LAUNCHER_CONTROL: "http://192.168.1.5:43111",
        PENNY_LAUNCHER_TOKEN: "t".repeat(32),
      }),
    ).toBeNull();
    expect(
      await launcherUpdateState({
        PENNY_LAUNCHER_CONTROL: "http://127.0.0.1:43111",
        PENNY_LAUNCHER_TOKEN: "short",
      }),
    ).toBeNull();
    expect(
      await launcherUpdateState({
        PENNY_LAUNCHER_CONTROL: "not a url",
        PENNY_LAUNCHER_TOKEN: "t".repeat(32),
      }),
    ).toBeNull();
    expect(
      await launcherUpdateState({
        PENNY_LAUNCHER_CONTROL: "http://user:pass@127.0.0.1:43111",
        PENNY_LAUNCHER_TOKEN: "t".repeat(32),
      }),
    ).toBeNull();
  });

  it("normalizes a valid status response and sends the bearer token", async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      expect(init?.headers).toMatchObject({ authorization: `Bearer ${"t".repeat(32)}` });
      return new Response(
        JSON.stringify({
          phase: "downloading",
          version: "4.1.0",
          available: "4.1.0",
          progress: 4,
          error: `x`.repeat(300),
          restartRequired: true,
        }),
        { status: 200 },
      );
    });
    vi.stubGlobal("fetch", fetchMock);
    const state = await launcherUpdateState(env);
    expect(state).toEqual({
      phase: "downloading",
      version: "4.1.0",
      available: "4.1.0",
      progress: 1,
      error: "x".repeat(200),
      restartRequired: true,
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "http://127.0.0.1:43111/v1/status",
      expect.objectContaining({ headers: expect.any(Object) }),
    );
  });

  it("falls back to idle for unknown phases and null for failures", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ phase: "weird" }), { status: 200 })),
    );
    expect(await launcherUpdateState(env)).toEqual({
      phase: "idle",
      version: null,
      available: null,
      progress: null,
      error: null,
      restartRequired: false,
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("no", { status: 503 })),
    );
    expect(await launcherUpdateState(env)).toBeNull();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("not json", { status: 200 })),
    );
    expect(await launcherUpdateState(env)).toBeNull();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("offline");
      }),
    );
    expect(await launcherUpdateState(env)).toBeNull();
  });
});
