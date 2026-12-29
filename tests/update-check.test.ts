import crypto from "node:crypto";
import { describe, it, expect, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { checkForUpdate, createUpdateNotifier, installKind, isNewer } from "@/server/update/check";

const keys = crypto.generateKeyPairSync("ed25519");
const publicKey = keys.publicKey.export({ type: "spki", format: "pem" }).toString();

/** Mocks the stable signed-manifest fetch (manifest + detached signature). */
const signedManifest = (version: string, ok = true) => {
  const manifest = JSON.stringify({ schema: 1, version, tag: `v${version}` });
  const sig = crypto.sign(null, Buffer.from(manifest), keys.privateKey).toString("base64");
  return vi.fn(async (url: RequestInfo | URL) => {
    if (!ok) return new Response("not found", { status: 404 });
    const text = String(url).endsWith(".sig") ? sig : manifest;
    return new Response(text, { status: 200 });
  }) as unknown as typeof fetch;
};

function manifestFetch(version: string, ok = true) {
  const manifest = JSON.stringify({ schema: 1, version, tag: `v${version}` });
  const sig = crypto.sign(null, Buffer.from(manifest), keys.privateKey).toString("base64");
  return vi.fn(async (url: RequestInfo | URL) => {
    if (!ok) return new Response("not found", { status: 404 });
    const text = String(url).endsWith(".sig") ? sig : manifest;
    return new Response(text, { status: 200 });
  }) as unknown as typeof fetch;
}

describe("isNewer", () => {
  it("compares numerically and ignores pre-releases", () => {
    expect(isNewer("v0.10.0", "0.9.9")).toBe(true);
    expect(isNewer("v1.0.0", "1.0.0")).toBe(false);
    expect(isNewer("v0.9.0", "0.10.0")).toBe(false);
    expect(isNewer("v2.0.0-beta.1", "1.0.0")).toBe(false);
  });
});

describe("checkForUpdate", () => {
  it("reads the signed latest manifest without the GitHub API", async () => {
    const fetchFn = manifestFetch("0.2.0");
    const info = await checkForUpdate({
      repo: "Sergey-Bar/Penny",
      current: "0.1.0",
      fetchFn,
      publicKey,
    });
    expect(info).toEqual({
      current: "0.1.0",
      latest: "0.2.0",
      url: "https://github.com/Sergey-Bar/Penny/releases/tag/v0.2.0",
    });
    const urls = (fetchFn as unknown as { mock: { calls: unknown[][] } }).mock.calls.map((call) =>
      String(call[0]),
    );
    expect(urls).toEqual([
      "https://github.com/Sergey-Bar/Penny/releases/latest/download/update-manifest.json",
      "https://github.com/Sergey-Bar/Penny/releases/latest/download/update-manifest.json.sig",
    ]);
    expect(urls.join(" ")).not.toContain("api.github.com");
  });

  it("refuses a manifest with a bad or missing signature", async () => {
    const good = manifestFetch("0.2.0");
    const tampered = vi.fn(async (url: RequestInfo | URL) => {
      const response = await (good as unknown as (arg: RequestInfo | URL) => Promise<Response>)(
        url,
      );
      const text = await response.text();
      return new Response(
        String(url).endsWith("update-manifest.json") && !String(url).endsWith(".sig")
          ? text.replace("0.2.0", "9.9.9")
          : text,
        { status: 200 },
      );
    }) as unknown as typeof fetch;
    expect(
      await checkForUpdate({
        repo: "Sergey-Bar/Penny",
        current: "0.1.0",
        fetchFn: tampered,
        publicKey,
      }),
    ).toBeNull();
  });
  it("picks the newest non-draft pre-release when beta is on", async () => {
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL) =>
        new Response(
          JSON.stringify([
            { tag_name: "v2.1.0-beta.1", draft: false },
            { tag_name: "v2.1.0-beta.2", draft: false },
            { tag_name: "v2.2.0-beta.1", draft: true },
            { tag_name: "v2.0.0", draft: false },
          ]),
          { status: 200 },
        ),
    );
    const info = await checkForUpdate({
      repo: "Sergey-Bar/Penny",
      current: "2.0.0",
      includePrerelease: true,
      fetchFn: fetchMock as unknown as typeof fetch,
    });
    expect(info).toEqual({
      current: "2.0.0",
      latest: "2.1.0-beta.2",
      url: "https://github.com/Sergey-Bar/Penny/releases/tag/v2.1.0-beta.2",
    });
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain("/releases?per_page=30");
  });

  it("returns null when the running version and the release are equal", async () => {
    expect(
      await checkForUpdate({
        repo: "Sergey-Bar/Penny",
        current: "1.2.0",
        fetchFn: manifestFetch("1.2.0"),
        publicKey,
      }),
    ).toBeNull();
  });

  it("returns null when up to date, unknown, or GitHub fails", async () => {
    expect(
      await checkForUpdate({
        repo: "Sergey-Bar/Penny",
        current: "0.2.0",
        fetchFn: manifestFetch("0.2.0"),
        publicKey,
      }),
    ).toBeNull();
    expect(
      await checkForUpdate({
        repo: "Sergey-Bar/Penny",
        current: "dev",
        fetchFn: manifestFetch("9.0.0"),
        publicKey,
      }),
    ).toBeNull();
    expect(
      await checkForUpdate({
        repo: "Sergey-Bar/Penny",
        current: "0.1.0",
        fetchFn: manifestFetch("0.2.0", false),
        publicKey,
      }),
    ).toBeNull();
  });
  it("rejects a repo that is not a plain GitHub name", async () => {
    const fetchFn = signedManifest("9.0.0");
    expect(
      await checkForUpdate({ repo: "evil.com/x/y", current: "0.1.0", fetchFn, publicKey }),
    ).toBeNull();
    expect((fetchFn as unknown as { mock: { calls: unknown[][] } }).mock.calls).toHaveLength(0);
  });
});

describe("createUpdateNotifier", () => {
  it("sends one message per new version, never the same one twice", async () => {
    const send = vi.fn<(text: string) => Promise<void>>(async () => {});
    const notify = createUpdateNotifier(send, "run it");
    const info = { current: "0.1.0", latest: "0.2.0", url: "u" };
    await notify(info);
    await notify(info);
    await notify({ ...info, latest: "0.3.0" });
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[0][0]).toContain("run it");
  });
});

describe("installKind", () => {
  it("only trusts known values", () => {
    expect(installKind("desktop")).toBe("desktop");
    expect(installKind("docker")).toBe("docker");
    expect(installKind("x")).toBe("source");
  });
});
