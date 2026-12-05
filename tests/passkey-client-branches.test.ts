import { beforeEach, describe, expect, it, vi } from "vitest";
import { passkeySupport, registerPasskey, unlockWithPasskey } from "@/lib/passkey-client";

type Json = Record<string, unknown>;

const b64u = (input: ArrayLike<number> | string) =>
  typeof input === "string"
    ? Buffer.from(input).toString("base64url")
    : Buffer.from(Array.from(input)).toString("base64url");

const bytes = (...values: number[]) => new Uint8Array(values).buffer;

const jsonResponse = (body: unknown, ok = true) =>
  ({ ok, json: vi.fn(async () => body) }) as unknown as Response;

const brokenJsonResponse = (ok = true) =>
  ({
    ok,
    json: vi.fn(async () => {
      throw new Error("invalid json");
    }),
  }) as unknown as Response;

interface AttestationOptions {
  id?: string;
  enabled?: boolean;
  transports?: string[];
  omitTransports?: boolean;
}

const attestationCredential = ({
  id = "new-cred",
  enabled,
  transports = ["internal"],
  omitTransports = false,
}: AttestationOptions = {}) =>
  ({
    id,
    rawId: bytes(0x11, 0x12),
    response: {
      clientDataJSON: bytes(0x21),
      attestationObject: bytes(0x22, 0x23),
      ...(omitTransports ? {} : { getTransports: () => transports }),
    },
    getClientExtensionResults: () => (enabled === undefined ? {} : { prf: { enabled } }),
  }) as unknown as PublicKeyCredential;

interface AssertionOptions {
  id?: string;
  first?: BufferSource | null;
  userHandle?: ArrayBuffer;
}

const assertionCredential = ({ id = "cred-1", first, userHandle }: AssertionOptions = {}) =>
  ({
    id,
    rawId: bytes(0x31),
    response: {
      authenticatorData: bytes(0x32),
      clientDataJSON: bytes(0x33),
      signature: bytes(0x34, 0x35),
      ...(userHandle ? { userHandle } : {}),
    },
    getClientExtensionResults: () => (first ? { prf: { results: { first } } } : {}),
  }) as unknown as PublicKeyCredential;

let createMock: ReturnType<typeof vi.fn>;
let getMock: ReturnType<typeof vi.fn>;
let fetchMock: ReturnType<typeof vi.fn>;

const publicKeyCtor = () =>
  (globalThis as unknown as { PublicKeyCredential: Json }).PublicKeyCredential;

const defineGlobal = (name: string, value: unknown) => {
  Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
};

beforeEach(() => {
  const ctor = function PublicKeyCredential() {} as unknown as Json;
  defineGlobal("PublicKeyCredential", ctor);
  defineGlobal("window", { isSecureContext: true, PublicKeyCredential: ctor });
  defineGlobal("location", { hostname: "example.com" });
  createMock = vi.fn();
  getMock = vi.fn();
  defineGlobal("navigator", { credentials: { create: createMock, get: getMock } });
  fetchMock = vi.fn();
  defineGlobal("fetch", fetchMock);
});

describe("passkeySupport", () => {
  it("returns insecure before looking at the API", async () => {
    (globalThis as unknown as { window: { isSecureContext: boolean } }).window.isSecureContext =
      false;
    expect(await passkeySupport()).toBe("insecure");
    expect(createMock).not.toHaveBeenCalled();
  });

  it("returns unsupported when PublicKeyCredential is absent", async () => {
    (
      globalThis as unknown as { window: { PublicKeyCredential?: unknown } }
    ).window.PublicKeyCredential = undefined;
    expect(await passkeySupport()).toBe("unsupported");
  });

  it.each(["127.0.0.1", "192.168.1.20", "[::1]"])("refuses IP host %s", async (hostname) => {
    (globalThis as unknown as { location: { hostname: string } }).location.hostname = hostname;
    expect(await passkeySupport()).toBe("ip");
  });

  it("returns ok when capabilities are unavailable", async () => {
    expect(await passkeySupport()).toBe("ok");
  });

  it("returns ok when the capability probe rejects", async () => {
    (publicKeyCtor() as { getClientCapabilities?: () => Promise<Json> }).getClientCapabilities =
      vi.fn(async () => {
        throw new Error("no capability api");
      });
    expect(await passkeySupport()).toBe("ok");
  });

  it("returns noprf only when the browser reports PRF missing", async () => {
    (publicKeyCtor() as { getClientCapabilities?: () => Promise<Json> }).getClientCapabilities =
      vi.fn(async () => ({ "extension:prf": false }));
    expect(await passkeySupport()).toBe("noprf");
  });

  it("returns ok when PRF is reported available", async () => {
    (publicKeyCtor() as { getClientCapabilities?: () => Promise<Json> }).getClientCapabilities =
      vi.fn(async () => ({ "extension:prf": true }));
    expect(await passkeySupport()).toBe("ok");
  });
});

describe("registerPasskey", () => {
  it("creates, asserts and posts a complete registration", async () => {
    const challenge = b64u([1, 2, 3]);
    const user = b64u([4, 5]);
    const oldCredential = b64u([6]);
    const getChallenge = b64u([7, 8]);
    const prfSalt = b64u([9, 10]);
    const prfBytes = new Uint8Array([0, 0xaa, 0xbb]).subarray(1);

    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({
          options: {
            challenge,
            user: { id: user, name: "user", displayName: "User" },
            excludeCredentials: [{ id: oldCredential }],
            rp: { id: "example.com", name: "Penny" },
          },
          getChallenge,
          prfSalt,
        }),
      )
      .mockResolvedValueOnce(jsonResponse({ ok: true }));
    createMock.mockResolvedValue(attestationCredential({ enabled: true }));
    getMock.mockResolvedValue(assertionCredential({ first: prfBytes, userHandle: bytes(0x44) }));

    await registerPasskey("my passphrase");

    expect(JSON.parse(String((fetchMock.mock.calls[0][1] as RequestInit).body))).toEqual({
      action: "passkey-options",
      current: "my passphrase",
    });
    const createArg = createMock.mock.calls[0][0] as {
      publicKey: {
        challenge: ArrayBuffer;
        user: { id: ArrayBuffer };
        excludeCredentials: { type: string; id: ArrayBuffer }[];
        extensions: unknown;
      };
    };
    expect(Array.from(new Uint8Array(createArg.publicKey.challenge))).toEqual([1, 2, 3]);
    expect(Array.from(new Uint8Array(createArg.publicKey.user.id))).toEqual([4, 5]);
    expect(createArg.publicKey.excludeCredentials).toEqual([
      { type: "public-key", id: new Uint8Array([6]) },
    ]);
    expect(Array.from(new Uint8Array(createArg.publicKey.excludeCredentials[0].id))).toEqual([6]);
    expect(createArg.publicKey.extensions).toEqual({ prf: {} });

    const getArg = getMock.mock.calls[0][0] as {
      publicKey: {
        challenge: ArrayBuffer;
        allowCredentials: { type: string; id: ArrayBuffer }[];
        extensions: { prf: { evalByCredential: Record<string, { first: ArrayBuffer }> } };
      };
    };
    expect(Array.from(new Uint8Array(getArg.publicKey.challenge))).toEqual([7, 8]);
    expect(getArg.publicKey.allowCredentials[0].type).toBe("public-key");
    expect(Array.from(new Uint8Array(getArg.publicKey.allowCredentials[0].id))).toEqual(
      Array.from(Buffer.from("new-cred", "base64url")),
    );
    expect(
      Array.from(
        new Uint8Array(getArg.publicKey.extensions.prf.evalByCredential["new-cred"].first),
      ),
    ).toEqual([9, 10]);

    const posted = JSON.parse(String((fetchMock.mock.calls[1][1] as RequestInit).body)) as Json;
    expect(posted.action).toBe("passkey-add");
    expect(posted.prfSalt).toBe(prfSalt);
    expect(posted.prfOutput).toBe(b64u(prfBytes));
    expect(posted.registration).toMatchObject({
      id: "new-cred",
      rawId: b64u([0x11, 0x12]),
      type: "public-key",
      clientExtensionResults: {},
      response: {
        clientDataJSON: b64u([0x21]),
        attestationObject: b64u([0x22, 0x23]),
        transports: ["internal"],
      },
    });
    expect(posted.assertion).toMatchObject({
      id: "cred-1",
      rawId: b64u([0x31]),
      response: {
        authenticatorData: b64u([0x32]),
        clientDataJSON: b64u([0x33]),
        signature: b64u([0x34, 0x35]),
        userHandle: b64u([0x44]),
      },
    });
  });

  it("handles omitted exclude credentials, transports and PRF enabled flag", async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({
          options: { challenge: b64u([1]), user: { id: b64u([2]) } },
          getChallenge: b64u([3]),
          prfSalt: b64u([4]),
        }),
      )
      .mockResolvedValueOnce(jsonResponse({ ok: true }));
    createMock.mockResolvedValue(attestationCredential({ omitTransports: true }));
    getMock.mockResolvedValue(assertionCredential({ first: new Uint8Array([5]) }));

    await registerPasskey("pass");

    const createArg = createMock.mock.calls[0][0] as {
      publicKey: { excludeCredentials: unknown[] };
    };
    expect(createArg.publicKey.excludeCredentials).toEqual([]);
    const posted = JSON.parse(String((fetchMock.mock.calls[1][1] as RequestInit).body)) as Json;
    expect((posted.registration as Json).response).toMatchObject({ transports: [] });
    expect((posted.assertion as Json).response).not.toHaveProperty("userHandle");
  });

  it("rejects a cancelled create ceremony", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        options: { challenge: b64u([1]), user: { id: b64u([2]) } },
        getChallenge: b64u([3]),
        prfSalt: b64u([4]),
      }),
    );
    createMock.mockResolvedValue(null);
    await expect(registerPasskey("pass")).rejects.toThrow("cancelled");
    expect(getMock).not.toHaveBeenCalled();
  });

  it("rejects when the created credential reports PRF disabled", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        options: { challenge: b64u([1]), user: { id: b64u([2]) } },
        getChallenge: b64u([3]),
        prfSalt: b64u([4]),
      }),
    );
    createMock.mockResolvedValue(attestationCredential({ enabled: false }));
    await expect(registerPasskey("pass")).rejects.toThrow("no_prf");
  });

  it("rejects a cancelled assertion ceremony", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        options: { challenge: b64u([1]), user: { id: b64u([2]) } },
        getChallenge: b64u([3]),
        prfSalt: b64u([4]),
      }),
    );
    createMock.mockResolvedValue(attestationCredential({ enabled: true }));
    getMock.mockResolvedValue(null);
    await expect(registerPasskey("pass")).rejects.toThrow("cancelled");
  });

  it("rejects an assertion without a PRF result", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        options: { challenge: b64u([1]), user: { id: b64u([2]) } },
        getChallenge: b64u([3]),
        prfSalt: b64u([4]),
      }),
    );
    createMock.mockResolvedValue(attestationCredential({ enabled: true }));
    getMock.mockResolvedValue(assertionCredential());
    await expect(registerPasskey("pass")).rejects.toThrow("no_prf");
  });

  it("surfaces an HTTP error and its payload", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ error: "bad password" }, false));
    await expect(registerPasskey("wrong")).rejects.toMatchObject({ message: "bad password" });
  });
});

describe("unlockWithPasskey", () => {
  it("asserts with every registered salt and posts the unlock", async () => {
    const firstSalt = b64u([1]);
    const secondSalt = b64u([2]);
    const prfBytes = new Uint8Array([3, 4]);
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({
          options: { challenge: b64u([5]) },
          prfSalts: { "cred-a": firstSalt, "cred-b": secondSalt },
        }),
      )
      .mockResolvedValueOnce(jsonResponse({ ok: true }));
    getMock.mockResolvedValue(assertionCredential({ id: "cred-a", first: prfBytes }));

    await unlockWithPasskey();

    expect(JSON.parse(String((fetchMock.mock.calls[0][1] as RequestInit).body))).toEqual({
      passkey: "options",
    });
    const getArg = getMock.mock.calls[0][0] as {
      publicKey: {
        allowCredentials: { id: ArrayBuffer }[];
        extensions: { prf: { evalByCredential: Record<string, { first: ArrayBuffer }> } };
      };
    };
    expect(getArg.publicKey.allowCredentials).toHaveLength(2);
    expect(Array.from(new Uint8Array(getArg.publicKey.allowCredentials[1].id))).toEqual(
      Array.from(Buffer.from("cred-b", "base64url")),
    );
    expect(
      Array.from(new Uint8Array(getArg.publicKey.extensions.prf.evalByCredential["cred-b"].first)),
    ).toEqual([2]);

    const posted = JSON.parse(String((fetchMock.mock.calls[1][1] as RequestInit).body)) as Json;
    expect(posted.prfOutput).toBe(b64u(prfBytes));
    expect(posted.passkey).toMatchObject({ id: "cred-a", type: "public-key" });
  });

  it("rejects when the unlock assertion is cancelled", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ options: { challenge: b64u([1]) }, prfSalts: { cred: b64u([2]) } }),
    );
    getMock.mockResolvedValue(null);
    await expect(unlockWithPasskey()).rejects.toThrow("cancelled");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("falls back to a generic message when an error response is not JSON", async () => {
    fetchMock.mockResolvedValueOnce(brokenJsonResponse(false));
    await expect(unlockWithPasskey()).rejects.toThrow("failed");
  });
});
