import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createEncryptedBackup,
  decryptBackupFile,
  encryptBackupFile,
  generateBackupKey,
  latestBackupAgeSeconds,
  markBackupRestored,
  parseBackupKey,
  pruneBackups,
  verifyEncryptedBackup,
} from "../../packages/db/src";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./helpers/postgres";

describe("encrypted verified backups", () => {
  let testDb: TestDatabase;
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "penny-backup-test-"));

  beforeAll(async () => {
    testDb = await createTestDatabase("penny_backup");
  });

  afterAll(async () => {
    await testDb?.close();
    await stopSharedPostgres();
    fs.rmSync(work, { recursive: true, force: true, maxRetries: 3 });
  });

  it("parses only 32-byte keys and never writes plaintext", async () => {
    expect(() => parseBackupKey(undefined)).toThrow(/not configured/);
    expect(() => parseBackupKey(Buffer.alloc(16))).toThrow(/32-byte/);
    const generated = generateBackupKey();
    const key = parseBackupKey(generated);
    expect(key.key).toHaveLength(32);
    expect(parseBackupKey(key.key.toString("hex")).key.equals(key.key)).toBe(true);

    const plain = path.join(work, "plain.dump");
    const encrypted = path.join(work, "plain.dump.enc");
    const secret = crypto.randomBytes(4096).toString("hex");
    fs.writeFileSync(plain, `PGDMP${secret}`);
    const result = await encryptBackupFile(plain, encrypted, key);
    const encryptedBytes = fs.readFileSync(encrypted);
    expect(encryptedBytes.subarray(0, 4).toString("ascii")).toBe("PNB1");
    expect(encryptedBytes.includes(Buffer.from("PGDMP"))).toBe(false);
    expect(result.sizeBytes).toBe(encryptedBytes.length);
    expect(result.sha256).toBe(crypto.createHash("sha256").update(encryptedBytes).digest("hex"));

    const restored = path.join(work, "restored.dump");
    await decryptBackupFile(encrypted, restored, key);
    expect(fs.readFileSync(restored, "utf8")).toBe(`PGDMP${secret}`);
  });

  it("rejects a wrong key, a modified ciphertext and a truncated file", async () => {
    const key = parseBackupKey(generateBackupKey());
    const other = parseBackupKey(generateBackupKey());
    const plain = path.join(work, "auth-plain.dump");
    const encrypted = path.join(work, "auth.dump.enc");
    fs.writeFileSync(plain, "PGDMP authenticated payload");
    await encryptBackupFile(plain, encrypted, key);

    await expect(
      decryptBackupFile(encrypted, path.join(work, "wrong.dump"), other),
    ).rejects.toThrow();
    const tampered = path.join(work, "tampered.enc");
    const bytes = fs.readFileSync(encrypted);
    bytes[bytes.length - 20] ^= 0xff;
    fs.writeFileSync(tampered, bytes);
    await expect(decryptBackupFile(tampered, path.join(work, "t.dump"), key)).rejects.toThrow();

    const truncated = path.join(work, "truncated.enc");
    fs.writeFileSync(truncated, fs.readFileSync(encrypted).subarray(0, 12));
    await expect(decryptBackupFile(truncated, path.join(work, "tr.dump"), key)).rejects.toThrow(
      /truncated/,
    );

    const verifyTampered = await verifyEncryptedBackup(tampered, key);
    expect(verifyTampered.ok).toBe(false);
  });

  it("detects a manifest checksum mismatch before running pg_restore", async () => {
    const key = parseBackupKey(generateBackupKey());
    const plain = path.join(work, "manifest-plain.dump");
    const encrypted = path.join(work, "manifest.dump.enc");
    fs.writeFileSync(plain, "PGDMP manifest test");
    const { sha256, sizeBytes } = await encryptBackupFile(plain, encrypted, key);
    fs.writeFileSync(
      `${encrypted}.json`,
      JSON.stringify({
        format: "penny-backup-v1",
        fileName: path.basename(encrypted),
        createdAt: new Date().toISOString(),
        sizeBytes,
        sha256: "0".repeat(64),
        encrypted: true,
        cipher: "aes-256-gcm",
        pgDumpCustomFormat: true,
      }),
    );
    const result = await verifyEncryptedBackup(encrypted, key);
    expect(result).toMatchObject({ ok: false, error: "checksum mismatch", sha256 });
  });

  it("records a failed pg_dump run, deletes partial output and never logs the key", async () => {
    const key = parseBackupKey(generateBackupKey());
    const dir = path.join(work, "failed-backups");
    await expect(
      createEncryptedBackup({
        connectionString: "postgres://user:secret@127.0.0.1:1/none",
        backupDir: dir,
        key,
        binDir: path.join(work, "no-such-bin"),
        reason: "test",
        client: testDb.owner,
      }),
    ).rejects.toThrow(/pg_dump/);
    const files = fs.existsSync(dir) ? fs.readdirSync(dir) : [];
    expect(files).toEqual([]);
    const row = await testDb.owner.get<{ status: string; error: string }>(
      "SELECT status, error FROM backup_runs ORDER BY id DESC LIMIT 1",
    );
    expect(row?.status).toBe("failed");
    expect(row?.error ?? "").not.toContain(generateBackupKey());
  });

  it("tracks latest verified backup age and retention", async () => {
    await testDb.owner.query(
      `INSERT INTO backup_runs (status, completed_at, verified_at, encrypted)
       VALUES ('ok', now() - interval '2 hours', now() - interval '2 hours', true),
              ('failed', now(), NULL, false)`,
    );
    const age = await latestBackupAgeSeconds(testDb.owner);
    expect(age).not.toBeNull();
    expect(age!).toBeGreaterThanOrEqual(7000);
    expect(age!).toBeLessThan(8000);
    const sha = "a".repeat(64);
    await testDb.owner.query(
      `INSERT INTO backup_runs (status, completed_at, verified_at, encrypted, sha256)
       VALUES ('ok', now(), now(), true, $1)`,
      [sha],
    );
    await markBackupRestored(testDb.owner, { sha256: sha });
    const restored = await testDb.owner.get<{ restored_at: Date | null }>(
      "SELECT restored_at FROM backup_runs WHERE sha256 = $1",
      [sha],
    );
    expect(restored?.restored_at).not.toBeNull();

    const dir = path.join(work, "retention");
    fs.mkdirSync(dir, { recursive: true });
    const now = Date.now();
    for (let index = 0; index < 5; index += 1) {
      const file = path.join(dir, `backup-${index}.dump.enc`);
      fs.writeFileSync(file, `enc-${index}`);
      fs.writeFileSync(`${file}.json`, "{}");
      const time = new Date(now - (10 - index) * 86_400_000);
      fs.utimesSync(file, time, time);
      fs.utimesSync(`${file}.json`, time, time);
    }
    const removed = pruneBackups(dir, { keepLatest: 2, maxAgeDays: 3, now: new Date(now) });
    expect(removed).toHaveLength(3);
    expect(fs.readdirSync(dir).filter((name) => name.endsWith(".dump.enc"))).toHaveLength(2);
    expect(fs.existsSync(path.join(dir, "backup-4.dump.enc"))).toBe(true);
  });
});
