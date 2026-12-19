import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

// A missing .encryption-key must not be silently replaced while the database holds secrets
// encrypted with it: that would make every saved bank login unreadable for good.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "penny-missing-key-"));
process.env.PENNY_DATA_DIR = dir;

let db: ReturnType<typeof import("@/server/db").getDb>;
let enc: typeof import("@/server/lib/encryption");

beforeAll(async () => {
  db = (await import("@/server/db")).getDb();
  enc = await import("@/server/lib/encryption");
});

afterAll(async () => {
  (await import("@/server/db")).closeDb();
  globalThis.__pennyDataKey = undefined;
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
});

beforeEach(() => {
  db.prepare("DELETE FROM bank_credentials").run();
  db.prepare("DELETE FROM settings WHERE key = 'auto_backup_secret'").run();
  fs.rmSync(enc.keyPath(), { force: true });
  globalThis.__pennyDataKey = undefined;
});

const insertCredential = (blob: Buffer) =>
  db
    .prepare(
      `INSERT INTO bank_credentials (workspace_id, provider, label, credentials_encrypted, iv, auth_tag)
       VALUES (1, 'hapoalim', 'x', ?, ?, ?)`,
    )
    .run(blob, Buffer.alloc(16), Buffer.alloc(16));

describe("missing secrets key", () => {
  it("creates a key on a database with no encrypted values", () => {
    expect(enc.hasEncryptedSecrets()).toBe(false);
    expect(enc.decrypt(enc.encrypt("x"))).toBe("x");
    expect(fs.existsSync(enc.keyPath())).toBe(true);
  });

  it("refuses to create a new key when saved bank logins exist", () => {
    insertCredential(Buffer.from("real-ciphertext"));
    expect(() => enc.encrypt("x")).toThrow(/Restore \.encryption-key/);
    expect(fs.existsSync(enc.keyPath())).toBe(false);
  });

  it("refuses when an encrypted setting (backup passphrase) exists", () => {
    db.prepare("INSERT INTO settings (key, value) VALUES ('auto_backup_secret', ?)").run(
      JSON.stringify({ e: "AA==", i: "AA==", t: "AA==" }),
    );
    expect(() => enc.getKey()).toThrow(/encryption key is missing/);
  });

  it("ignores the demo seed's placeholder credentials", () => {
    insertCredential(Buffer.from("penny-demo"));
    expect(enc.hasEncryptedSecrets()).toBe(false);
    expect(() => enc.encrypt("x")).not.toThrow();
  });
});
