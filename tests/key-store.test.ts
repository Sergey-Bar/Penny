import { describe, it, expect, beforeEach, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  createResilientKeyStore,
  fileKeyStore,
  isValidKeyHex,
  resetKeyStoreCache,
  selectKeyStore,
} from "@/server/lib/key-store";

const HEX = "a".repeat(64);

function tempDir(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

describe("key store: file backend", () => {
  it("writes an owner-only file and reads the key back", () => {
    const dir = tempDir("penny-key-");
    const file = path.join(dir, ".encryption-key");
    const store = fileKeyStore({ file });
    store.write(HEX);
    expect(fs.readFileSync(file, "utf8")).toBe(HEX);
    expect(store.read()).toEqual({ hex: HEX, source: "file" });
    if (process.platform !== "win32") expect(fs.statSync(file).mode & 0o777).toBe(0o600);
  });

  it("adopts a key from the legacy location", () => {
    const dir = tempDir("penny-key-");
    const file = path.join(dir, ".encryption-key");
    const legacyFile = path.join(dir, "old", ".encryption-key");
    fs.mkdirSync(path.dirname(legacyFile), { recursive: true });
    fs.writeFileSync(legacyFile, HEX, { mode: 0o600 });
    const store = fileKeyStore({ file, legacyFile });
    expect(store.read()).toEqual({ hex: HEX, source: "file" });
    expect(fs.readFileSync(file, "utf8")).toBe(HEX);
  });

  it("removes the current file but leaves another install's legacy file alone", () => {
    const dir = tempDir("penny-key-");
    const file = path.join(dir, ".encryption-key");
    const legacyFile = path.join(dir, "old", ".encryption-key");
    fs.mkdirSync(path.dirname(legacyFile), { recursive: true });
    fs.writeFileSync(file, HEX);
    fs.writeFileSync(legacyFile, HEX);
    fileKeyStore({ file, legacyFile }).remove();
    expect(fs.existsSync(file)).toBe(false);
    expect(fs.existsSync(legacyFile)).toBe(true);
  });

  it("returns null when no key was stored", () => {
    const dir = tempDir("penny-key-");
    expect(fileKeyStore({ file: path.join(dir, ".encryption-key") }).read()).toBeNull();
  });
});

describe("key store: selection and validation", () => {
  it("uses the file backend in test runs", () => {
    resetKeyStoreCache();
    const store = selectKeyStore("encryption", { file: path.join(tempDir("penny-key-"), "k") });
    expect(store.id).toBe("file");
  });

  it("honours PENNY_KEYCHAIN=off on a desktop", () => {
    const previous = process.env.PENNY_KEYCHAIN;
    process.env.PENNY_KEYCHAIN = "off";
    try {
      resetKeyStoreCache();
      const store = selectKeyStore("database", { file: path.join(tempDir("penny-key-"), "k") });
      expect(store.id).toBe("file");
    } finally {
      if (previous === undefined) delete process.env.PENNY_KEYCHAIN;
      else process.env.PENNY_KEYCHAIN = previous;
    }
  });

  it("accepts only a 32-byte hex key", () => {
    expect(isValidKeyHex(HEX)).toBe(true);
    expect(isValidKeyHex(HEX.toUpperCase())).toBe(true);
    expect(isValidKeyHex("abc")).toBe(false);
    expect(isValidKeyHex("z".repeat(64))).toBe(false);
    expect(isValidKeyHex(`${HEX} `)).toBe(true);
  });
});

describe("key store: OS with file fallback", () => {
  const fake = (overrides: Partial<Record<"peek" | "read" | "write" | "remove", unknown>> = {}) =>
    ({
      id: "macos" as const,
      peek: vi.fn(() => null),
      read: vi.fn(() => null),
      write: vi.fn(),
      remove: vi.fn(),
      ...overrides,
    }) as never;

  it("returns the OS key when it is present", () => {
    const dir = tempDir("penny-key-");
    const store = createResilientKeyStore(
      { file: path.join(dir, ".encryption-key") },
      fake({ peek: vi.fn(() => HEX) }),
    );
    expect(store.read()).toEqual({ hex: HEX, source: "os" });
    expect(store.id).toBe("macos");
  });

  it("reads the owner-only file when the OS has no key", () => {
    const dir = tempDir("penny-key-");
    const file = path.join(dir, ".encryption-key");
    fileKeyStore({ file }).write(HEX);
    const store = createResilientKeyStore({ file }, fake());
    expect(store.read()).toEqual({ hex: HEX, source: "file" });
    expect(store.peek()).toBe(HEX);
  });

  it("falls back to the file when the OS write fails and reports the file backend", () => {
    const dir = tempDir("penny-key-");
    const file = path.join(dir, ".encryption-key");
    const store = createResilientKeyStore(
      { file },
      fake({
        write: vi.fn(() => {
          throw new Error("locked keychain");
        }),
      }),
    );
    store.write(HEX);
    expect(store.id).toBe("file");
    expect(fs.readFileSync(file, "utf8")).toBe(HEX);
  });

  it("removes the OS entry best-effort and always removes the file", () => {
    const dir = tempDir("penny-key-");
    const file = path.join(dir, ".encryption-key");
    fileKeyStore({ file }).write(HEX);
    const store = createResilientKeyStore(
      { file },
      fake({
        remove: vi.fn(() => {
          throw new Error("keychain unavailable");
        }),
      }),
    );
    expect(() => store.remove()).not.toThrow();
    expect(fs.existsSync(file)).toBe(false);
  });
});

describe("key store: corrupt key never becomes a new key", () => {
  let dataDir: string;

  beforeEach(() => {
    globalThis.__pennyDataKey = undefined;
    dataDir = tempDir("penny-data-");
    process.env.PENNY_DATA_DIR = dataDir;
    delete process.env.PENNY_KEYCHAIN;
  });

  it("refuses to use a key file that is not 32 bytes of hex", async () => {
    fs.writeFileSync(path.join(dataDir, ".encryption-key"), "not-a-key", { mode: 0o600 });
    if (process.platform !== "win32")
      fs.chmodSync(path.join(dataDir, ".encryption-key"), 0o600);
    vi.resetModules();
    const { encrypt } = await import("@/server/lib/encryption");
    expect(() => encrypt("secret")).toThrow(/Refusing to use the encryption key/);
  });

  it("does not create a key when the database is encrypted but its key is gone", async () => {
    fs.writeFileSync(path.join(dataDir, "penny.db"), Buffer.from("not a sqlite header", "utf8"));
    vi.resetModules();
    const { databaseKey } = await import("@/server/db/encryption");
    expect(() => databaseKey()).toThrow(/database is encrypted but its key is missing/);
  });
});
