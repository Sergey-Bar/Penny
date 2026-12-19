import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

// A failed write must not leave a half-written `.tmp` in the cloud-synced backup folder.
const root = fs.mkdtempSync(path.join(os.tmpdir(), "penny-autobk-tmp-"));
const dir = path.join(root, "drive");
let lib: typeof import("@/server/lib/auto-backup");

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = path.join(root, "data");
  lib = await import("@/server/lib/auto-backup");
  lib.updateAutoBackupConfig({ passphrase: "correct horse battery", dir, enabled: true });
});

afterEach(() => vi.restoreAllMocks());

describe("auto-backup temporary files", () => {
  it("removes its .tmp when the write fails (full disk)", () => {
    vi.spyOn(fs, "renameSync").mockImplementationOnce(() => {
      throw Object.assign(new Error("ENOSPC: no space left on device"), { code: "ENOSPC" });
    });
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(lib.runAutoBackup().status).toBe("error");
    expect(fs.readdirSync(dir).filter((n) => n.endsWith(".tmp"))).toEqual([]);
  });

  it("prunes a stale .tmp left by an earlier crash, and nothing else", () => {
    const stale = "penny-backup-2020-01-01-00-00.pennybak.tmp";
    fs.writeFileSync(path.join(dir, stale), "partial");
    fs.writeFileSync(path.join(dir, "notes.tmp"), "not ours");
    expect(lib.runAutoBackup().status).toBe("ok");
    const names = fs.readdirSync(dir);
    expect(names).not.toContain(stale);
    expect(names).toContain("notes.tmp");
    expect(names.filter((n) => n.endsWith(".pennybak"))).toHaveLength(1);
  });
});
