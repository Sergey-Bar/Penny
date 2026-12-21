import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { dataDir } from "@/server/lib/data-dir";
import { decryptSecret, encryptSecret, encryptSecretHex } from "@/server/v3/crypto";

describe("v3 setup secret encryption", () => {
  it("round-trips a secret with AES-256-GCM and a fresh IV per call", () => {
    const first = encryptSecret("provider-key");
    const second = encryptSecret("provider-key");
    expect(first.iv).toHaveLength(16);
    expect(first.iv.equals(second.iv)).toBe(false);
    expect(first.encrypted.equals(second.encrypted)).toBe(false);
    expect(decryptSecret(first)).toBe("provider-key");
    expect(decryptSecret(second)).toBe("provider-key");

    const hex = encryptSecretHex("another-secret");
    expect(hex).toMatchObject({
      encrypted: expect.stringMatching(/^[0-9a-f]+$/),
      iv: expect.stringMatching(/^[0-9a-f]{32}$/),
      authTag: expect.stringMatching(/^[0-9a-f]{32}$/),
    });
    expect(
      decryptSecret({
        encrypted: Buffer.from(hex.encrypted, "hex"),
        iv: Buffer.from(hex.iv, "hex"),
        authTag: Buffer.from(hex.authTag, "hex"),
      }),
    ).toBe("another-secret");
  });

  it("refuses to use a corrupted key file instead of minting a new key", () => {
    encryptSecret("seed"); // creates the owner-only key file under the test data dir
    const keyFile = path.join(dataDir(), ".encryption-key");
    const original = fs.readFileSync(keyFile);
    try {
      fs.writeFileSync(keyFile, "not-a-key");
      expect(() => encryptSecret("x")).toThrow(/invalid encryption key/);
    } finally {
      fs.writeFileSync(keyFile, original);
    }
    expect(decryptSecret(encryptSecret("after-restore"))).toBe("after-restore");
  });
});
