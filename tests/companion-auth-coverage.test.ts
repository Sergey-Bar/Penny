import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "penny-companion-auth-cov-"));
process.env.PENNY_DATA_DIR = dir;

const rate = vi.hoisted(() => ({
  result: { allowed: true, remaining: 1, retryAfterSeconds: 0 },
  calls: [] as unknown[],
}));

vi.mock("@penny/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@penny/db")>();
  return {
    ...actual,
    consumeRateLimit: async (_client: unknown, input: unknown) => {
      rate.calls.push(input);
      return rate.result;
    },
  };
});

const auth = await import("@/server/companion/auth");
const { lockFilePath } = await import("@/server/lib/encryption");

const cleanEnv = () => {
  delete process.env.PENNY_REMOTE_ACCESS;
  delete process.env.PENNY_REMOTE_HOST;
  delete process.env.PENNY_REMOTE_USERS;
  delete process.env.PENNY_REMOTE_MODE;
};

beforeAll(() => {
  delete (globalThis as { __pennyDataKey?: Buffer }).__pennyDataKey;
});

beforeEach(() => {
  cleanEnv();
  fs.rmSync(path.join(dir, "remote-access.json"), { force: true });
});

afterEach(() => {
  cleanEnv();
  fs.rmSync(lockFilePath(), { force: true });
});

afterAll(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

const expectApiError = async (fn: () => unknown, status: number, code: string) => {
  try {
    await fn();
  } catch (error) {
    expect(error).toMatchObject({ status, code });
    return;
  }
  throw new Error("expected an ApiError");
};

describe("companion auth coverage", () => {
  it("allows unlocked calls and rejects them while the Core is locked", () => {
    fs.rmSync(lockFilePath(), { force: true });
    expect(() => auth.assertCompanionUnlocked()).not.toThrow();
    fs.writeFileSync(lockFilePath(), "{}");
    expect(() => auth.assertCompanionUnlocked()).toThrow(/locked/);
  });

  it("resolves the Tailscale host only in proxy mode with a host and allowed users", () => {
    process.env.PENNY_REMOTE_ACCESS = "proxy";
    process.env.PENNY_REMOTE_HOST = "penny.tailnet-name.ts.net";
    process.env.PENNY_REMOTE_USERS = "owner@example.com";
    expect(auth.companionTailscaleHost()).toBe("penny.tailnet-name.ts.net");

    process.env.PENNY_REMOTE_ACCESS = "off";
    expect(() => auth.companionTailscaleHost()).toThrow(/Tailscale Serve/);

    process.env.PENNY_REMOTE_ACCESS = "proxy";
    process.env.PENNY_REMOTE_HOST = "not-a-tailnet.example.com";
    expect(() => auth.companionTailscaleHost()).toThrow(/Tailscale Serve/);

    process.env.PENNY_REMOTE_HOST = "penny.tailnet-name.ts.net";
    delete process.env.PENNY_REMOTE_USERS;
    expect(() => auth.companionTailscaleHost()).toThrow(/Tailscale Serve/);
  });

  it("throws when the companion rate limit denies an attempt", async () => {
    const client = {} as unknown as Parameters<typeof auth.companionRateLimit>[0];
    rate.result = { allowed: true, remaining: 2, retryAfterSeconds: 0 };
    await expect(auth.companionRateLimit(client, "pair", "key", 5, 1000)).resolves.toBeUndefined();
    rate.result = { allowed: false, remaining: 0, retryAfterSeconds: 10 };
    await expectApiError(
      () => auth.companionRateLimit(client, "pair", "key", 5, 1000),
      429,
      "rate_limited",
    );
  });

  it("reads JSON bodies with declared and actual size limits", async () => {
    await expect(
      auth.readLimitedJson(
        new Request("http://x", {
          method: "POST",
          headers: { "content-length": "100" },
          body: "{}",
        }),
        10,
      ),
    ).rejects.toMatchObject({ status: 413 });

    const largeBody = {
      headers: new Headers(),
      text: async () => "x".repeat(20),
    } as unknown as Request;
    await expect(auth.readLimitedJson(largeBody, 10)).rejects.toMatchObject({
      status: 413,
      code: "bad_request",
    });

    const failingBody = {
      headers: new Headers(),
      text: async () => {
        throw new Error("stream closed");
      },
    } as unknown as Request;
    await expect(auth.readLimitedJson(failingBody)).resolves.toEqual({});

    expect(await auth.readLimitedJson(new Request("http://x", { method: "POST", body: "   " }))).toEqual(
      {},
    );
    expect(
      await auth.readLimitedJson(new Request("http://x", { method: "POST", body: '{"ok":1}' })),
    ).toEqual({ ok: 1 });
    await expect(
      auth.readLimitedJson(new Request("http://x", { method: "POST", body: "{bad" })),
    ).rejects.toMatchObject({ status: 400, code: "bad_json" });
  });

  it("extracts bearer tokens and rejects non-bearer or empty headers", () => {
    expect(auth.bearerDeviceToken(new Request("http://x"))).toBeNull();
    expect(
      auth.bearerDeviceToken(
        new Request("http://x", { headers: { authorization: "Basic abc" } }),
      ),
    ).toBeNull();
    expect(
      auth.bearerDeviceToken(
        new Request("http://x", { headers: { authorization: "bearer   token-value  " } }),
      ),
    ).toBe("token-value");
  });

  it("decodes standard base64 and base64url values and rejects garbage", () => {
    expect(auth.decodeBase64Flexible("aGVsbG8=").toString("utf8")).toBe("hello");
    expect(auth.decodeBase64Flexible("aGVsbG8").toString("utf8")).toBe("hello");
    expect(auth.decodeBase64Flexible(" aGVsbG8= ").toString("utf8")).toBe("hello");
    expect(() => auth.decodeBase64Flexible("not valid!")).toThrow(/base64/);
    expect(() => auth.decodeBase64Flexible(undefined as never)).toThrow(/base64/);
  });

  it("requires every signed header", () => {
    const full = new Request("http://x", {
      headers: {
        authorization: "Bearer token-value",
        "x-penny-timestamp": " 2026-12-26T00:00:00.000Z ",
        "x-penny-nonce": " nonce-value ",
        "x-penny-signature": " signature ",
      },
    });
    expect(auth.companionSignedHeaders(full)).toEqual({
      token: "token-value",
      timestamp: "2026-12-26T00:00:00.000Z",
      nonce: "nonce-value",
      signature: "signature",
    });

    const base = {
      authorization: "Bearer token-value",
      "x-penny-timestamp": "2026-12-26T00:00:00.000Z",
      "x-penny-nonce": "nonce-value",
      "x-penny-signature": "signature",
    };
    for (const missing of Object.keys(base)) {
      const headers = { ...base } as Record<string, string>;
      delete headers[missing];
      expect(() => auth.companionSignedHeaders(new Request("http://x", { headers }))).toThrow(
        /Missing companion request headers/,
      );
    }
    expect(() => auth.companionSignedHeaders(new Request("http://x"))).toThrow(
      /Missing companion request headers/,
    );
  });
});
