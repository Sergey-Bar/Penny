import { afterEach, describe, expect, it, vi } from "vitest";
import { launcherUpdateState } from "@/server/update/launcher";

const TOKEN = "a".repeat(32);

const env = (overrides: Record<string, string | undefined> = {}): NodeJS.ProcessEnv => ({
  NODE_ENV: "test",
  PENNY_LAUNCHER_CONTROL: "http://127.0.0.1:43111",
  PENNY_LAUNCHER_TOKEN: TOKEN,
  ...overrides,
});

const response = (body: unknown, init: { ok?: boolean; jsonRejects?: boolean } = {}) => ({
  ok: init.ok ?? true,
  json: async () => {
    if (init.jsonRejects) throw new Error("bad json");
    return body;
  },
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("launcherUpdateState control endpoint validation", () => {
  it("returns null for missing, short or untrusted control settings without fetching", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    for (const candidate of [
      env({ PENNY_LAUNCHER_CONTROL: undefined }),
      env({ PENNY_LAUNCHER_TOKEN: undefined }),
      env({ PENNY_LAUNCHER_TOKEN: "short" }),
      env({ PENNY_LAUNCHER_TOKEN: ` ${"a".repeat(15)} ` }),
      env({ PENNY_LAUNCHER_CONTROL: "https://127.0.0.1:43111" }),
      env({ PENNY_LAUNCHER_CONTROL: "http://192.168.1.5:43111" }),
      env({ PENNY_LAUNCHER_CONTROL: "http://evil.example:43111" }),
      env({ PENNY_LAUNCHER_CONTROL: "http://user:pass@127.0.0.1:43111" }),
      env({ PENNY_LAUNCHER_CONTROL: "not a url" }),
    ]) {
      expect(await launcherUpdateState(candidate)).toBeNull();
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("accepts every documented loopback host and sends the bearer token", async () => {
    for (const control of [
      "http://127.0.0.1:43111",
      "http://localhost:43111/path",
      "http://[::1]:43111",
    ]) {
      const fetchMock = vi.fn(async () =>
        response({
          phase: "ready",
          version: "6.0.0",
          available: "6.1.0",
          progress: 0.5,
          error: null,
          restartRequired: true,
        }),
      );
      vi.stubGlobal("fetch", fetchMock);
      const state = await launcherUpdateState(env({ PENNY_LAUNCHER_CONTROL: control }));
      expect(state).toEqual({
        phase: "ready",
        version: "6.0.0",
        available: "6.1.0",
        progress: 0.5,
        error: null,
        restartRequired: true,
      });
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringMatching(/\/v1\/status$/),
        expect.objectContaining({
          headers: { authorization: `Bearer ${TOKEN}` },
        }),
      );
    }
  });
});

describe("launcherUpdateState response parsing", () => {
  it("returns null for non-ok responses, invalid bodies and network failures", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => response({}, { ok: false })),
    );
    expect(await launcherUpdateState(env())).toBeNull();

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => response(null)),
    );
    expect(await launcherUpdateState(env())).toBeNull();

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => response({}, { jsonRejects: true })),
    );
    expect(await launcherUpdateState(env())).toBeNull();

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("connection refused");
      }),
    );
    expect(await launcherUpdateState(env())).toBeNull();
  });

  it("falls back to safe defaults for unknown phases and malformed fields", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        response({
          phase: "unknown-phase",
          version: 7,
          available: null,
          progress: "half",
          error: "x".repeat(250),
          restartRequired: "yes",
        }),
      ),
    );
    const state = await launcherUpdateState(env());
    expect(state).toEqual({
      phase: "idle",
      version: null,
      available: null,
      progress: null,
      error: "x".repeat(200),
      restartRequired: false,
    });
  });

  it("clamps a numeric progress value and accepts an idle payload", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        response({
          phase: "downloading",
          version: null,
          available: undefined,
          progress: 4.2,
          error: undefined,
          restartRequired: false,
        }),
      ),
    );
    expect(await launcherUpdateState(env())).toEqual({
      phase: "downloading",
      version: null,
      available: null,
      progress: 1,
      error: null,
      restartRequired: false,
    });
  });
});
