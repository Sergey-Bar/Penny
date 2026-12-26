import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { MAX_BACKUP_UPLOAD_BYTES } from "@/lib/backup-limits";
import { backupRetentionFromEnv, DEFAULT_BACKUP_KEEP } from "@/lib/backup-retention";
import { pruneV3Backups } from "@/server/v3/backup";
import { storeMultipartUpload } from "@/server/v3/multipart-upload";

const dirs: string[] = [];
const tempDir = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "penny-upload-"));
  dirs.push(dir);
  return dir;
};

afterEach(() => {
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

const upload = (
  parts: Record<string, string | { bytes: Uint8Array<ArrayBuffer>; name: string }>,
) => {
  const form = new FormData();
  for (const [name, value] of Object.entries(parts)) {
    if (typeof value === "string") form.set(name, value);
    else form.set(name, new File([value.bytes], value.name, { type: "application/octet-stream" }));
  }
  return new Request("http://127.0.0.1/api/v3/backup/restore", { method: "POST", body: form });
};

describe("streaming multipart backup upload", () => {
  it("writes the file bytes to disk and parses text fields", async () => {
    const dir = tempDir();
    const bytes = new Uint8Array(200_000);
    for (let i = 0; i < bytes.length; i++) bytes[i] = i % 251;
    const stored = await storeMultipartUpload(
      upload({
        passphrase: "correct horse battery",
        confirm: "restore",
        secret: "lock-secret",
        file: { bytes, name: "x.pennyv3" },
      }),
      { directory: dir, fileName: "upload.pennyv3" },
    );
    expect(stored.fields).toEqual({
      passphrase: "correct horse battery",
      confirm: "restore",
      secret: "lock-secret",
    });
    expect(stored.fileSize).toBe(bytes.length);
    expect(new Uint8Array(fs.readFileSync(stored.filePath))).toEqual(bytes);
  });

  it("rejects a declared content-length above the shared limit before reading", async () => {
    const dir = tempDir();
    const request = new Request("http://127.0.0.1/upload", {
      method: "POST",
      headers: {
        "content-type": "multipart/form-data; boundary=x",
        "content-length": String(MAX_BACKUP_UPLOAD_BYTES + 1),
      },
      body: "--x--",
    });
    await expect(
      storeMultipartUpload(request, { directory: dir, fileName: "upload.pennyv3" }),
    ).rejects.toMatchObject({ code: "backup_too_large", status: 413 });
  });

  it("rejects a streamed body that crosses the limit", async () => {
    const dir = tempDir();
    const bytes = new Uint8Array(4096);
    await expect(
      storeMultipartUpload(upload({ file: { bytes, name: "x.pennyv3" } }), {
        directory: dir,
        fileName: "upload.pennyv3",
        maxBytes: 1024,
      }),
    ).rejects.toMatchObject({ code: "backup_too_large", status: 413 });
  });

  it("rejects malformed, empty and duplicate-file uploads and oversized fields", async () => {
    const dir = tempDir();
    await expect(
      storeMultipartUpload(
        new Request("http://127.0.0.1/upload", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: "{}",
        }),
        { directory: dir, fileName: "upload.pennyv3" },
      ),
    ).rejects.toMatchObject({ code: "bad_request" });

    const form = new FormData();
    form.set("passphrase", "correct horse battery");
    await expect(
      storeMultipartUpload(new Request("http://127.0.0.1/upload", { method: "POST", body: form }), {
        directory: dir,
        fileName: "upload.pennyv3",
      }),
    ).rejects.toMatchObject({ code: "backup_file_required" });

    const duplicate = new FormData();
    duplicate.append("file", new File([new Uint8Array([1])], "a.pennyv3"));
    duplicate.append("file", new File([new Uint8Array([2])], "b.pennyv3"));
    await expect(
      storeMultipartUpload(
        new Request("http://127.0.0.1/upload", { method: "POST", body: duplicate }),
        { directory: dir, fileName: "upload.pennyv3" },
      ),
    ).rejects.toMatchObject({ code: "bad_request" });

    const hugeField = new FormData();
    hugeField.set("passphrase", "x".repeat(9000));
    hugeField.set("file", new File([new Uint8Array([1])], "a.pennyv3"));
    await expect(
      storeMultipartUpload(
        new Request("http://127.0.0.1/upload", { method: "POST", body: hugeField }),
        { directory: dir, fileName: "upload.pennyv3" },
      ),
    ).rejects.toMatchObject({ code: "bad_request" });

    const truncated = new Request("http://127.0.0.1/upload", {
      method: "POST",
      headers: { "content-type": "multipart/form-data; boundary=x" },
      body: '--x\r\nContent-Disposition: form-data; name="file"; filename="a.pennyv3"\r\n\r\nabc',
    });
    await expect(
      storeMultipartUpload(truncated, { directory: dir, fileName: "upload.pennyv3" }),
    ).rejects.toMatchObject({ code: "bad_request" });
    expect(fs.readdirSync(dir)).toEqual([]);
  });
});

describe("v3 backup retention", () => {
  it("prunes old backups and their manifests while keeping the newest files", () => {
    const dir = tempDir();
    const now = Date.now();
    for (let index = 0; index < 5; index++) {
      const file = path.join(dir, `penny-v3-backup-${index}.pennyv3`);
      fs.writeFileSync(file, `enc-${index}`);
      fs.writeFileSync(`${file}.json`, "{}");
      const time = new Date(now - (10 - index) * 86_400_000);
      fs.utimesSync(file, time, time);
      fs.utimesSync(`${file}.json`, time, time);
    }
    const removed = pruneV3Backups(dir, { keepLatest: 2, maxAgeDays: 3, now: new Date(now) });
    expect(removed).toHaveLength(3);
    expect(fs.readdirSync(dir).filter((name) => name.endsWith(".pennyv3"))).toHaveLength(2);
    expect(fs.readdirSync(dir).filter((name) => name.endsWith(".json"))).toHaveLength(2);
    expect(fs.existsSync(path.join(dir, "penny-v3-backup-4.pennyv3"))).toBe(true);
    expect(pruneV3Backups(path.join(dir, "missing"))).toEqual([]);
  });

  it("shares retention defaults with the automatic backup job", () => {
    expect(backupRetentionFromEnv({})).toEqual({ keepLatest: DEFAULT_BACKUP_KEEP, maxAgeDays: 30 });
    expect(
      backupRetentionFromEnv({ PENNY_BACKUP_KEEP: "3", PENNY_BACKUP_MAX_AGE_DAYS: "14" }),
    ).toEqual({ keepLatest: 3, maxAgeDays: 14 });
  });
});
