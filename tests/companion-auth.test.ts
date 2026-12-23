import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "penny-companion-lock-"));
process.env.PENNY_DATA_DIR = dir;

const { canonicalRequestPath, deviceSignaturePayload, pairingCodeHash } =
  await import("../packages/db/src/sync/device-auth");
const { etagMatches } = await import("../src/server/companion/auth");
const { clearCompanionSnapshotCache } = await import("../src/server/companion/snapshot-cache");

describe("companion request signing helpers", () => {
  it("canonicalizes path and query order and rejects absolute or traversing paths", () => {
    expect(canonicalRequestPath("/api/v3/companion/snapshot")).toBe("/api/v3/companion/snapshot");
    expect(canonicalRequestPath("/api/v3/companion/snapshot?b=2&a=1&a=0")).toBe(
      "/api/v3/companion/snapshot?a=0&a=1&b=2",
    );
    expect(canonicalRequestPath("/x?flag=1#fragment")).toBe("/x?flag=1");
    expect(() => canonicalRequestPath("https://evil.example/x")).toThrow();
    expect(() => canonicalRequestPath("//evil.example/x")).toThrow();
    expect(() => canonicalRequestPath("/api/../secret")).toThrow();
    expect(() => canonicalRequestPath("relative")).toThrow();
  });

  it("binds method, canonical path, body hash, timestamp and nonce", () => {
    const hash = "a".repeat(64);
    const legacy = deviceSignaturePayload("POST", "/api/v3/x", hash, "2026-12-22T09:00:00.000Z");
    expect(legacy.split("\n")).toHaveLength(4);
    const signed = deviceSignaturePayload(
      "POST",
      "/api/v3/x",
      hash,
      "2026-12-22T09:00:00.000Z",
      "nonce-1234567890abcd",
    );
    expect(signed.split("\n")).toEqual([
      "POST",
      "/api/v3/x",
      hash,
      "2026-12-22T09:00:00.000Z",
      "nonce-1234567890abcd",
    ]);
    expect(signed).not.toBe(legacy);
  });

  it("hashes the pairing code with its challenge, without exposing the raw code", () => {
    const challenge = "a".repeat(32);
    const hash = pairingCodeHash(challenge, "123456");
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    expect(hash).not.toContain("123456");
    expect(pairingCodeHash(challenge, "123-456")).toBe(hash);
    expect(pairingCodeHash(challenge, "654321")).not.toBe(hash);
    expect(() => pairingCodeHash(challenge, "12345")).toThrow();
    expect(() => pairingCodeHash(challenge, "abcdef")).toThrow();
  });

  it("matches weak and strong ETags in If-None-Match lists", () => {
    expect(etagMatches('"abc"', '"abc"')).toBe(true);
    expect(etagMatches('W/"abc"', '"abc"')).toBe(true);
    expect(etagMatches('"zzz", "abc"', '"abc"')).toBe(true);
    expect(etagMatches("*", '"abc"')).toBe(true);
    expect(etagMatches('"abc"', '"def"')).toBe(false);
    expect(etagMatches(null, '"abc"')).toBe(false);
    expect(etagMatches("", '"abc"')).toBe(false);
  });

  it("clears the snapshot cache", () => {
    expect(() => clearCompanionSnapshotCache()).not.toThrow();
  });
});

describe("companion routes while the Core is locked", () => {
  beforeEach(() => {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, ".app-lock.json"), "{}");
    delete globalThis.__pennyDataKey;
  });

  it("answers 423 core_locked for snapshot, pair and token without touching financial data", async () => {
    const snapshot = await import("../src/app/api/v3/companion/snapshot/route");
    const pair = await import("../src/app/api/v3/companion/pair/route");
    const token = await import("../src/app/api/v3/companion/token/route");

    const get = await snapshot.GET(
      new Request("http://127.0.0.1/api/v3/companion/snapshot", {
        headers: {
          authorization: `Bearer pna_${"a".repeat(43)}`,
          "x-penny-timestamp": new Date().toISOString(),
          "x-penny-nonce": "n".repeat(20),
          "x-penny-signature": "s".repeat(40),
        },
      }),
    );
    expect(get.status).toBe(423);
    expect(await get.json()).toMatchObject({ code: "core_locked" });

    const postPair = await pair.POST(
      new Request("http://127.0.0.1/api/v3/companion/pair", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}",
      }),
    );
    expect(postPair.status).toBe(423);
    expect(await postPair.json()).toMatchObject({ code: "core_locked" });

    const postToken = await token.POST(
      new Request("http://127.0.0.1/api/v3/companion/token", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}",
      }),
    );
    expect(postToken.status).toBe(423);
    expect(await postToken.json()).toMatchObject({ code: "core_locked" });
  });
});
