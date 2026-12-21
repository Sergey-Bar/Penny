import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { classifyV3SetupError, unconfiguredSetupState } from "@/server/v3/setup-state";
import {
  V3_BACKUP_MAGIC,
  V3BackupError,
  createV3Backup,
  decryptV3Backup,
  encryptV3Backup,
  listV3Backups,
  resolveV3BackupPath,
  restoreV3Backup,
  validatePassphrase,
  verifyV3Backup,
} from "@/server/v3/backup";

const dirs: string[] = [];
function tempDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "penny-v3-usability-"));
  dirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

describe("v3 setup state classification", () => {
  it("classifies unconfigured, transient and incomplete states without claiming a fresh install", () => {
    expect(unconfiguredSetupState()).toEqual({
      state: "unconfigured",
      code: "postgres_not_configured",
    });
    expect(classifyV3SetupError(new Error("connect ECONNREFUSED 127.0.0.1:5432"))).toEqual({
      state: "transient",
      code: "db_unavailable",
    });
    expect(classifyV3SetupError(new Error("Statement timeout"))).toEqual({
      state: "transient",
      code: "db_timeout",
    });
    expect(classifyV3SetupError(new Error('relation "transactions" does not exist'))).toEqual({
      state: "incomplete",
      code: "migrations_pending",
    });
    expect(classifyV3SetupError(new Error("permission denied for table accounts"))).toEqual({
      state: "incomplete",
      code: "role_unconfigured",
    });
    expect(classifyV3SetupError(new Error("something odd"))).toEqual({
      state: "transient",
      code: "db_error",
    });
    expect(classifyV3SetupError("connect ECONNREFUSED")).toEqual({
      state: "transient",
      code: "db_unavailable",
    });
    expect(classifyV3SetupError({ code: "ETIMEDOUT", message: "timeout" })).toEqual({
      state: "transient",
      code: "db_timeout",
    });
    expect(classifyV3SetupError({ message: "password authentication failed" })).toEqual({
      state: "transient",
      code: "db_auth_failed",
    });
    expect(classifyV3SetupError({ message: "no pg_hba.conf entry" })).toEqual({
      state: "transient",
      code: "db_auth_failed",
    });
    expect(classifyV3SetupError(42)).toEqual({ state: "transient", code: "db_error" });
    expect(classifyV3SetupError(new Error("migrations table is missing"))).toEqual({
      state: "incomplete",
      code: "migrations_pending",
    });
    expect(classifyV3SetupError(new Error('role "penny_app" does not exist'))).toEqual({
      state: "incomplete",
      code: "migrations_pending",
    });
    expect(classifyV3SetupError(new Error("must be owner of table accounts"))).toEqual({
      state: "incomplete",
      code: "role_unconfigured",
    });
    expect(classifyV3SetupError(new Error("app.current_workspace is not set"))).toEqual({
      state: "incomplete",
      code: "migrations_pending",
    });
    expect(classifyV3SetupError(new Error("the database system is starting up"))).toEqual({
      state: "transient",
      code: "db_unavailable",
    });
  });
});

describe("v3 backup container", () => {
  it("rejects weak and overlong passphrases", () => {
    expect(() => validatePassphrase("short")).toThrow(V3BackupError);
    expect(validatePassphrase("long-enough")).toBe("long-enough");
    expect(() => validatePassphrase("x".repeat(201))).toThrow(/too long/);
  });

  it("encrypts and decrypts a passphrase-protected archive with a distinct v3 magic", async () => {
    const dir = tempDir();
    const source = path.join(dir, "dump.pgcustom");
    const encrypted = path.join(dir, "penny-v3-test.pennyv3");
    const restored = path.join(dir, "restored.pgcustom");
    fs.writeFileSync(source, "PGDMP fixture bytes");
    await encryptV3Backup(source, encrypted, "correct horse battery");
    const bytes = fs.readFileSync(encrypted);
    expect(bytes.subarray(0, 4).equals(V3_BACKUP_MAGIC)).toBe(true);
    expect(bytes.subarray(0, 4).toString()).toBe("PNV3");
    expect(await decryptV3Backup(encrypted, restored, "correct horse battery")).toMatchObject({
      sizeBytes: 19,
    });
    expect(fs.readFileSync(restored, "utf8")).toBe("PGDMP fixture bytes");
    await expect(
      decryptV3Backup(encrypted, path.join(dir, "bad"), "wrong passphrase"),
    ).rejects.toMatchObject({ code: "bad_passphrase" });
  });

  it("refuses v2-style .pennybak content and truncated files", async () => {
    const dir = tempDir();
    const source = path.join(dir, "legacy.pennyv3");
    fs.writeFileSync(source, "PNB1 not a v3 archive, just enough bytes".padEnd(64, "x"));
    await expect(
      decryptV3Backup(source, path.join(dir, "out"), "long-enough"),
    ).rejects.toMatchObject({
      code: "invalid_backup",
    });
    const tiny = path.join(dir, "tiny.pennyv3");
    fs.writeFileSync(tiny, "PNV3");
    await expect(
      decryptV3Backup(tiny, path.join(dir, "out2"), "long-enough"),
    ).rejects.toMatchObject({
      code: "invalid_backup",
    });
  });

  it("verifies wrong passphrases as a failure code and lists/resolves only safe backup names", async () => {
    const dir = tempDir();
    const source = path.join(dir, "dump.pgcustom");
    const backupDir = path.join(dir, "backups");
    fs.mkdirSync(backupDir, { recursive: true });
    const encrypted = path.join(backupDir, "penny-v3-2026-12-20-manual.pennyv3");
    fs.writeFileSync(source, "content");
    await encryptV3Backup(source, encrypted, "long-enough");
    fs.writeFileSync(
      `${encrypted}.json`,
      JSON.stringify({ createdAt: "2026-12-20T10:00:00.000Z" }),
    );
    const result = await verifyV3Backup(encrypted, "wrong-passphrase");
    expect(result).toMatchObject({ ok: false, code: "bad_passphrase" });
    expect(listV3Backups(backupDir)).toEqual([
      {
        fileName: "penny-v3-2026-12-20-manual.pennyv3",
        sizeBytes: fs.statSync(encrypted).size,
        createdAt: "2026-12-20T10:00:00.000Z",
      },
    ]);
    expect(resolveV3BackupPath(backupDir, "penny-v3-2026-12-20-manual.pennyv3")).toBe(encrypted);
    expect(resolveV3BackupPath(backupDir, "../escape.pennyv3")).toBeNull();
    expect(resolveV3BackupPath(backupDir, "other.pennybak")).toBeNull();
    expect(resolveV3BackupPath(backupDir, null)).toBeNull();
    expect(resolveV3BackupPath(backupDir, "penny-v3-missing.pennyv3")).toBeNull();
    expect(listV3Backups(path.join(dir, "missing"))).toEqual([]);
  });

  it("surfaces missing files and tool errors instead of hanging", async () => {
    const dir = tempDir();
    await expect(
      decryptV3Backup(path.join(dir, "missing.pennyv3"), path.join(dir, "out"), "long-enough"),
    ).rejects.toMatchObject({
      code: "backup_missing",
    });
    const source = path.join(dir, "plain.pgcustom");
    fs.writeFileSync(source, "dump bytes");
    const encrypted = path.join(dir, "valid.pennyv3");
    await encryptV3Backup(source, encrypted, "long-enough");
    // A directory that cannot contain pg_restore triggers the tool-missing path, never a crash.
    const result = await verifyV3Backup(encrypted, "long-enough", {
      binDir: path.join(dir, "no-bin"),
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("restore_tool_missing");
  });

  it("reports a missing pg_dump as a backup tool error and does not leave partial files", async () => {
    const dir = tempDir();
    const backupDir = path.join(dir, "backups");
    await expect(
      createV3Backup({
        connectionString: "postgres://owner:secret@127.0.0.1:5432/penny",
        passphrase: "long-enough",
        backupDir,
        binDir: path.join(dir, "no-bin"),
        reason: "test reason!",
      }),
    ).rejects.toMatchObject({ code: "backup_tool_missing" });
    expect(fs.existsSync(backupDir) ? fs.readdirSync(backupDir) : []).toEqual([]);
  });

  it("reports a non-zero pg_dump/pg_restore exit and cleans up partial state", async () => {
    const dir = tempDir();
    const bin = path.join(dir, "bin");
    fs.mkdirSync(bin, { recursive: true });
    const exe = process.platform === "win32" ? ".exe" : "";
    // Running the Node binary as pg_dump/pg_restore exits non-zero without doing any work.
    fs.copyFileSync(process.execPath, path.join(bin, `pg_dump${exe}`));
    fs.copyFileSync(process.execPath, path.join(bin, `pg_restore${exe}`));
    const calls: string[] = [];
    const client = {
      get: async () => {
        calls.push("get");
        return { id: "1" };
      },
      query: async (sql: string) => {
        calls.push(sql.startsWith("UPDATE") ? "update" : "query");
        return undefined;
      },
    };
    const backupDir = path.join(dir, "backups");
    await expect(
      createV3Backup({
        connectionString: "postgres://owner@127.0.0.1:5432/penny",
        passphrase: "long-enough",
        backupDir,
        binDir: bin,
        client: client as never,
      }),
    ).rejects.toMatchObject({ code: "backup_failed" });
    expect(calls).toContain("get");
    expect(calls).toContain("update");

    const source = path.join(dir, "plain.pgcustom");
    fs.writeFileSync(source, "dump bytes");
    const encrypted = path.join(dir, "valid.pennyv3");
    await encryptV3Backup(source, encrypted, "long-enough");
    const result = await verifyV3Backup(encrypted, "long-enough", { binDir: bin });
    expect(result).toMatchObject({ ok: false, code: "invalid_backup" });
  });

  it("runs create, verify and restore against fake pg_dump/pg_restore tools", async () => {
    if (process.platform === "win32") return;
    const dir = tempDir();
    const bin = path.join(dir, "bin");
    fs.mkdirSync(bin, { recursive: true });
    const pgDump = path.join(bin, "pg_dump");
    const pgRestore = path.join(bin, "pg_restore");
    fs.writeFileSync(
      pgDump,
      `#!/bin/sh
out=""
prev=""
for a in "$@"; do
  if [ "$prev" = "-f" ]; then out="$a"; fi
  prev="$a"
done
printf 'PGDMP-fake-dump' > "$out"
exit 0
`,
      { mode: 0o755 },
    );
    fs.writeFileSync(
      pgRestore,
      `#!/bin/sh
if [ "$1" = "--list" ]; then
  printf ';\\n1; 0 0 TABLE public accounts owner\\n2; 0 0 TABLE public transactions owner\\n'
  exit 0
fi
exit 0
`,
      { mode: 0o755 },
    );
    fs.chmodSync(pgDump, 0o755);
    fs.chmodSync(pgRestore, 0o755);

    const calls: string[] = [];
    const client = {
      get: async () => {
        calls.push("get");
        return { id: "9" };
      },
      query: async (sql: string) => {
        calls.push(sql.trim().split(/\s+/)[0]);
        return undefined;
      },
    };
    const backupDir = path.join(dir, "backups");
    const created = await createV3Backup({
      connectionString: "postgres://owner:secret@127.0.0.1:5432/penny",
      passphrase: "long-enough",
      backupDir,
      binDir: bin,
      client: client as never,
    });
    expect(created.manifest).toMatchObject({
      format: "penny-v3-postgres-backup",
      version: 3,
      database: "postgresql",
      encrypted: true,
    });
    expect(fs.existsSync(created.filePath)).toBe(true);
    expect(fs.existsSync(created.manifestPath)).toBe(true);
    expect(calls).toContain("get");
    expect(calls).toContain("UPDATE");

    const verified = await verifyV3Backup(created.filePath, "long-enough", { binDir: bin });
    expect(verified).toEqual({ ok: true, archiveEntries: 2 });

    let beforeRestoreCalls = 0;
    const restored = await restoreV3Backup({
      filePath: created.filePath,
      passphrase: "long-enough",
      connectionString: "postgres://owner@127.0.0.1:5432/penny",
      binDir: bin,
      beforeRestore: () => {
        beforeRestoreCalls += 1;
      },
    });
    expect(restored).toMatchObject({ ok: true, archiveEntries: 2 });
    expect(restored.restoredAt).toEqual(expect.any(String));
    expect(beforeRestoreCalls).toBe(1);
  });

  it("rejects when the encrypted target cannot be written", async () => {
    const dir = tempDir();
    const source = path.join(dir, "plain.pgcustom");
    fs.writeFileSync(source, "dump bytes");
    await expect(
      encryptV3Backup(source, path.join(dir, "missing-dir", "out.pennyv3"), "long-enough"),
    ).rejects.toBeTruthy();
  });

  it("lists multiple backups newest first and tolerates files without manifests", async () => {
    const dir = tempDir();
    const backupDir = path.join(dir, "backups");
    fs.mkdirSync(backupDir, { recursive: true });
    const older = path.join(backupDir, "penny-v3-2026-01-01-a.pennyv3");
    const newer = path.join(backupDir, "penny-v3-2026-02-01-b.pennyv3");
    fs.writeFileSync(older, "a");
    fs.writeFileSync(newer, "bb");
    fs.utimesSync(older, new Date("2026-01-01T00:00:00Z"), new Date("2026-01-01T00:00:00Z"));
    fs.utimesSync(newer, new Date("2026-02-01T00:00:00Z"), new Date("2026-02-01T00:00:00Z"));
    expect(listV3Backups(backupDir).map((entry) => entry.fileName)).toEqual([
      "penny-v3-2026-02-01-b.pennyv3",
      "penny-v3-2026-01-01-a.pennyv3",
    ]);
    // JSON sidecar overrides mtime when present.
    fs.writeFileSync(`${older}.json`, JSON.stringify({ createdAt: "2026-03-01T00:00:00.000Z" }));
    expect(listV3Backups(backupDir)[0]).toMatchObject({
      fileName: "penny-v3-2026-01-01-a.pennyv3",
      createdAt: "2026-03-01T00:00:00.000Z",
    });
  });
});
