import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const holder = vi.hoisted(() => ({ store: null as unknown }));

vi.mock("@/server/lib/key-store", () => ({
  selectKeyStore: () => holder.store,
  isValidKeyHex: (value: string) => /^[0-9a-f]{64}$/i.test(value.trim()),
}));
vi.mock("@/server/lib/owner-only-file", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/lib/owner-only-file")>();
  return { ...actual, assertKeyFileMode: vi.fn() };
});

const HEX = "b".repeat(64);
let dataDir: string;

beforeEach(() => {
  globalThis.__pennyDataKey = undefined;
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "penny-key-migrate-"));
  process.env.PENNY_DATA_DIR = dataDir;
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.resetModules();
});

async function encryption() {
  vi.resetModules();
  return import("@/server/lib/encryption");
}

describe("keychain adoption in the secrets key", () => {
  it("moves a file key into the OS store and removes the file after the write", async () => {
    const file = path.join(dataDir, ".encryption-key");
    fs.writeFileSync(file, HEX, { mode: 0o600 });
    const write = vi.fn();
    holder.store = {
      get id() {
        return "macos";
      },
      peek: () => HEX,
      read: () => ({ hex: HEX, source: "file" }),
      write,
      remove: vi.fn(),
    };
    const { encrypt } = await encryption();
    encrypt("secret");
    expect(write).toHaveBeenCalledWith(HEX);
    expect(fs.existsSync(file)).toBe(false);
  });

  it("keeps the file when the OS write fell back to the file backend", async () => {
    const file = path.join(dataDir, ".encryption-key");
    fs.writeFileSync(file, HEX, { mode: 0o600 });
    let id = "macos";
    holder.store = {
      get id() {
        return id;
      },
      peek: () => HEX,
      read: () => ({ hex: HEX, source: "file" }),
      write: vi.fn(() => {
        id = "file";
      }),
      remove: vi.fn(),
    };
    const { encrypt } = await encryption();
    encrypt("secret");
    expect(fs.existsSync(file)).toBe(true);
  });

  it("returns null instead of throwing when the store read fails", async () => {
    holder.store = {
      get id() {
        return "macos";
      },
      peek: () => {
        throw new Error("keychain locked");
      },
      read: () => null,
      write: vi.fn(),
      remove: vi.fn(),
    };
    const { readStoredDataKeyHex } = await encryption();
    expect(readStoredDataKeyHex()).toBeNull();
  });
});

describe("startup key check", () => {
  it("does nothing when there is no key file", async () => {
    holder.store = {
      id: "file",
      peek: () => null,
      read: () => null,
      write: vi.fn(),
      remove: vi.fn(),
    };
    const { checkKeyFileAtStartup } = await encryption();
    expect(() => checkKeyFileAtStartup()).not.toThrow();
  });

  it("exits when the mode check throws a non-Error", async () => {
    const file = path.join(dataDir, ".encryption-key");
    fs.writeFileSync(file, HEX);
    const { assertKeyFileMode } = await import("@/server/lib/owner-only-file");
    vi.mocked(assertKeyFileMode).mockImplementation(() => {
      throw "bad mode";
    });
    const exit = vi.spyOn(process, "exit").mockImplementation((() => undefined) as never);
    const { checkKeyFileAtStartup } = await encryption();
    checkKeyFileAtStartup();
    expect(exit).toHaveBeenCalledWith(1);
  });
});
