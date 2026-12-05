import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  const store = new Map<string, string | null>();
  const fs = {
    mkdirSync: vi.fn(),
    chmodSync: vi.fn(),
    writeFileSync: vi.fn(),
    renameSync: vi.fn(),
    readdirSync: vi.fn(),
    unlinkSync: vi.fn(),
  };
  return {
    store,
    fs,
    passphrase: "secret",
    locked: false,
    backup: {
      bytes: new Uint8Array([1, 2, 3]),
      fileName: "penny-backup-2024-01-01-00-00.pennybak",
    },
    backendActive: false,
  };
});

vi.mock("fs", () => ({ default: h.fs, ...h.fs }));

vi.mock("@/server/db/queries/settings", () => ({
  getGlobalSetting: vi.fn((key: string) => h.store.get(key) ?? null),
  setGlobalSetting: vi.fn((key: string, value: string) => {
    h.store.set(key, value);
  }),
}));

vi.mock("@/server/lib/encryption", () => ({
  isKeyLocked: vi.fn(() => h.locked),
  encrypt: vi.fn((plain: string) => ({
    encrypted: Buffer.from(`e:${plain}`),
    iv: Buffer.from("iv"),
    authTag: Buffer.from("tag"),
  })),
  decrypt: vi.fn(() => h.passphrase),
}));

vi.mock("@/server/lib/portable-backup", () => ({
  MIN_PASSPHRASE: 8,
  createBackup: vi.fn(() => h.backup),
}));

vi.mock("@/server/lib/backend-mode", () => ({
  isBackendActive: vi.fn(() => h.backendActive),
}));

vi.mock("@/server/lib/log", () => ({ logError: vi.fn() }));

import {
  AUTO_BACKUP_KEEP,
  backupDirFromEnv,
  backupDue,
  backupsToPrune,
  defaultBackupDir,
  getAutoBackupConfig,
  initAutoBackupSchedule,
  runAutoBackup,
  updateAutoBackupConfig,
} from "@/server/lib/auto-backup";
import { createBackup } from "@/server/lib/portable-backup";
import { isKeyLocked } from "@/server/lib/encryption";
import { isBackendActive } from "@/server/lib/backend-mode";
import { logError } from "@/server/lib/log";
import { setGlobalSetting } from "@/server/db/queries/settings";

const TEST_ROOT = path.join(os.tmpdir(), "penny-auto-backup-tests");
const ENV_DIR = path.join(TEST_ROOT, "env-backups");
const BACKUP_DIR = path.join(TEST_ROOT, "backup");
const CHOSEN_DIR = path.join(TEST_ROOT, "chosen");
const PATCHED_DIR = path.join(TEST_ROOT, "patched");
const PREVIOUS_DIR = path.join(TEST_ROOT, "previous");
const SAVED_DIR = path.join(TEST_ROOT, "saved");
const KEY = "auto_backup";
const SECRET = "auto_backup_secret";

const saveConfig = (value: Record<string, unknown>) => {
  h.store.set(KEY, JSON.stringify(value));
};

const successConfig = () => saveConfig({ enabled: true, dir: BACKUP_DIR, frequency: "daily" });

beforeEach(() => {
  vi.clearAllMocks();
  h.store.clear();
  h.passphrase = "secret";
  h.locked = false;
  h.backup = {
    bytes: new Uint8Array([1, 2, 3]),
    fileName: "penny-backup-2024-01-01-00-00.pennybak",
  };
  h.backendActive = false;
  for (const fn of Object.values(h.fs)) fn.mockReset();
  h.fs.readdirSync.mockReturnValue([]);
  delete process.env.PENNY_BACKUP_DIR;
});

afterEach(() => {
  delete process.env.PENNY_BACKUP_DIR;
  if (globalThis.__autoBackupTimer) clearInterval(globalThis.__autoBackupTimer);
  delete globalThis.__autoBackupTimer;
  vi.useRealTimers();
});

describe("backupDirFromEnv", () => {
  it("ignores missing, blank and unusable values", () => {
    expect(backupDirFromEnv()).toBeNull();
    process.env.PENNY_BACKUP_DIR = "   ";
    expect(backupDirFromEnv()).toBeNull();
    process.env.PENNY_BACKUP_DIR = "relative/folder";
    expect(backupDirFromEnv()).toBeNull();
  });

  it("normalises an absolute folder", () => {
    process.env.PENNY_BACKUP_DIR = ENV_DIR;
    expect(backupDirFromEnv()).toBe(path.resolve(ENV_DIR));
  });
});

describe("defaultBackupDir / backupDue / backupsToPrune", () => {
  it("uses the Documents folder under the home directory", () => {
    expect(defaultBackupDir()).toBe(
      path.join(process.env.USERPROFILE ?? process.env.HOME ?? "", "Documents", "Penny backups"),
    );
  });

  it("is due when never run, or after the period minus an hour", () => {
    const now = Date.parse("2024-06-10T12:00:00.000Z");
    expect(backupDue(null, "daily", now)).toBe(true);
    expect(backupDue("2024-06-10T12:00:00.000Z", "daily", now)).toBe(false);
    expect(backupDue("2024-06-09T13:00:00.000Z", "daily", now)).toBe(true);
    expect(backupDue("2024-06-09T13:00:01.000Z", "daily", now)).toBe(false);
    expect(backupDue("2024-06-03T12:00:00.000Z", "weekly", now)).toBe(true);
    expect(backupDue("2024-06-03T13:00:01.000Z", "weekly", now)).toBe(false);
  });

  it("prunes only our files, oldest first, and keeps the requested count", () => {
    const names = [
      "penny-backup-2024-01-03-00-00.pennybak",
      "notes.txt",
      "penny-backup-2024-01-01-00-00.pennybak",
      "legacy-2024-01-01.html",
      "penny-backup-2024-01-02-00-00.pennybak",
    ];
    expect(backupsToPrune(names, 2)).toEqual(["penny-backup-2024-01-01-00-00.pennybak"]);
    expect(backupsToPrune(names, 10)).toEqual([]);
    expect(backupsToPrune(names, -1)).toHaveLength(3);
    expect(AUTO_BACKUP_KEEP).toBe(7);
  });
});

describe("getAutoBackupConfig", () => {
  it("falls back to defaults when the stored JSON is unreadable", () => {
    h.store.set(KEY, "{not json");
    const c = getAutoBackupConfig();
    expect(c).toMatchObject({
      enabled: false,
      frequency: "daily",
      dir: defaultBackupDir(),
      hasPassphrase: false,
      lastAt: null,
      lastFile: null,
      status: null,
      error: null,
      errorAt: null,
    });
  });

  it("reads every saved field and treats a non-weekly frequency as daily", () => {
    saveConfig({
      enabled: true,
      frequency: "monthly",
      dir: SAVED_DIR,
      lastAt: "2024-01-01T00:00:00.000Z",
      lastFile: path.join(SAVED_DIR, "file"),
      status: "error",
      error: "boom",
      errorAt: "2024-01-02T00:00:00.000Z",
    });
    h.store.set(SECRET, JSON.stringify({ e: "e", i: "i", t: "t" }));
    expect(getAutoBackupConfig()).toMatchObject({
      enabled: true,
      frequency: "daily",
      dir: SAVED_DIR,
      hasPassphrase: true,
      status: "error",
      error: "boom",
    });
    saveConfig({ frequency: "weekly", dir: "" });
    expect(getAutoBackupConfig()).toMatchObject({ frequency: "weekly", dir: defaultBackupDir() });
  });

  it("lets an absolute environment folder win over the saved folder", () => {
    process.env.PENNY_BACKUP_DIR = ENV_DIR;
    saveConfig({ dir: SAVED_DIR });
    expect(getAutoBackupConfig().dir).toBe(path.resolve(ENV_DIR));
  });
});

describe("updateAutoBackupConfig", () => {
  it("rejects a short or non-string passphrase", () => {
    expect(() => updateAutoBackupConfig({ passphrase: "short" })).toThrow("weakPassphrase");
    expect(() => updateAutoBackupConfig({ passphrase: 123 as unknown as string })).toThrow(
      "weakPassphrase",
    );
  });

  it("stores the passphrase encrypted and enables backups", () => {
    const c = updateAutoBackupConfig({ passphrase: "long-enough", enabled: true });
    expect(c.hasPassphrase).toBe(true);
    expect(c.enabled).toBe(true);
    const stored = JSON.parse(h.store.get(SECRET) ?? "{}");
    expect(stored).toEqual({
      e: Buffer.from("e:long-enough").toString("base64"),
      i: Buffer.from("iv").toString("base64"),
      t: Buffer.from("tag").toString("base64"),
    });
  });

  it("refuses to enable without a stored passphrase", () => {
    expect(() => updateAutoBackupConfig({ enabled: true })).toThrow("noPassphrase");
  });

  it("validates and saves a folder and normalises the frequency", () => {
    const c = updateAutoBackupConfig({
      passphrase: "long-enough",
      dir: CHOSEN_DIR,
      frequency: "weekly",
    });
    expect(c.dir).toBe(CHOSEN_DIR);
    expect(c.frequency).toBe("weekly");
    expect(updateAutoBackupConfig({ frequency: "yearly" }).frequency).toBe("daily");
    expect(() => updateAutoBackupConfig({ dir: "not-absolute" })).toThrow("notAbsolute");
    expect(updateAutoBackupConfig({ enabled: false }).enabled).toBe(false);
  });

  it("keeps a folder patched while the environment variable points elsewhere", () => {
    process.env.PENNY_BACKUP_DIR = ENV_DIR;
    updateAutoBackupConfig({ passphrase: "long-enough", dir: PATCHED_DIR });
    expect(JSON.parse(h.store.get(KEY) ?? "{}").dir).toBe(PATCHED_DIR);
  });

  it("does not copy the environment folder into saved settings", () => {
    process.env.PENNY_BACKUP_DIR = ENV_DIR;
    saveConfig({ dir: PREVIOUS_DIR });
    updateAutoBackupConfig({ passphrase: "long-enough", dir: ENV_DIR });
    expect(JSON.parse(h.store.get(KEY) ?? "{}").dir).toBe(PREVIOUS_DIR);
  });

  it("handles no previous stored config while the environment folder is active", () => {
    process.env.PENNY_BACKUP_DIR = ENV_DIR;
    expect(updateAutoBackupConfig({ passphrase: "long-enough", dir: ENV_DIR }).dir).toBe(
      path.resolve(ENV_DIR),
    );
  });

  it("ignores an empty or non-string previous folder while the environment folder is active", () => {
    process.env.PENNY_BACKUP_DIR = ENV_DIR;
    saveConfig({ dir: "" });
    expect(updateAutoBackupConfig({ passphrase: "long-enough", dir: ENV_DIR }).dir).toBe(
      path.resolve(ENV_DIR),
    );
    saveConfig({ dir: 123 });
    expect(updateAutoBackupConfig({ passphrase: "long-enough", dir: ENV_DIR }).dir).toBe(
      path.resolve(ENV_DIR),
    );
  });

  it("survives an unreadable previously saved value while the environment folder is active", () => {
    process.env.PENNY_BACKUP_DIR = ENV_DIR;
    h.store.set(KEY, "not json");
    const c = updateAutoBackupConfig({ passphrase: "long-enough", dir: ENV_DIR });
    expect(c.dir).toBe(path.resolve(ENV_DIR));
  });
});

describe("runAutoBackup", () => {
  it("records locked without touching the folder", () => {
    successConfig();
    h.store.set(SECRET, JSON.stringify({ e: "e", i: "i", t: "t" }));
    h.locked = true;
    const c = runAutoBackup();
    expect(c.status).toBe("locked");
    expect(c.error).toBeNull();
    expect(h.fs.mkdirSync).not.toHaveBeenCalled();
    expect(isKeyLocked).toHaveBeenCalled();
  });

  it("reports a missing passphrase", () => {
    successConfig();
    const c = runAutoBackup();
    expect(c.status).toBe("error");
    expect(c.error).toBe("noPassphrase");
    expect(c.errorAt).toBeTruthy();
    expect(logError).toHaveBeenCalledWith("auto-backup", expect.anything());
  });

  it("reports an invalid folder", () => {
    saveConfig({ dir: "relative", enabled: true });
    h.store.set(SECRET, JSON.stringify({ e: "e", i: "i", t: "t" }));
    const c = runAutoBackup();
    expect(c.error).toBe("notAbsolute");
    expect(c.status).toBe("error");
  });

  it("treats a chmod failure as harmless and writes the backup", () => {
    successConfig();
    h.store.set(SECRET, JSON.stringify({ e: "e", i: "i", t: "t" }));
    h.fs.chmodSync.mockImplementation(() => {
      throw new Error("windows");
    });
    const c = runAutoBackup();
    expect(c.status).toBe("ok");
    const root = BACKUP_DIR;
    const file = path.join(root, h.backup.fileName);
    expect(h.fs.mkdirSync).toHaveBeenCalledWith(root, { recursive: true, mode: 0o700 });
    expect(h.fs.writeFileSync).toHaveBeenCalledWith(`${file}.tmp`, h.backup.bytes, {
      mode: 0o600,
    });
    expect(h.fs.renameSync).toHaveBeenCalledWith(`${file}.tmp`, file);
    expect(c.lastFile).toBe(file);
    expect(c.lastAt).toBeTruthy();
  });

  it("prunes older backups after a successful write", () => {
    successConfig();
    h.store.set(SECRET, JSON.stringify({ e: "e", i: "i", t: "t" }));
    const root = BACKUP_DIR;
    h.fs.readdirSync.mockReturnValue([
      "penny-backup-2024-01-08-00-00.pennybak",
      "penny-backup-2024-01-01-00-00.pennybak",
      "penny-backup-2024-01-07-00-00.pennybak",
      "penny-backup-2024-01-06-00-00.pennybak",
      "penny-backup-2024-01-05-00-00.pennybak",
      "penny-backup-2024-01-04-00-00.pennybak",
      "penny-backup-2024-01-03-00-00.pennybak",
      "penny-backup-2024-01-02-00-00.pennybak",
    ]);
    runAutoBackup();
    expect(h.fs.unlinkSync).toHaveBeenCalledTimes(1);
    expect(h.fs.unlinkSync).toHaveBeenCalledWith(
      path.join(root, "penny-backup-2024-01-01-00-00.pennybak"),
    );
  });

  it("records a filesystem failure", () => {
    successConfig();
    h.store.set(SECRET, JSON.stringify({ e: "e", i: "i", t: "t" }));
    h.fs.mkdirSync.mockImplementation(() => {
      throw new Error("disk full");
    });
    const c = runAutoBackup();
    expect(c.status).toBe("error");
    expect(c.error).toBe("disk full");
    expect(c.errorAt).toBeTruthy();
  });

  it("records a createBackup failure and truncates long messages", () => {
    successConfig();
    h.store.set(SECRET, JSON.stringify({ e: "e", i: "i", t: "t" }));
    vi.mocked(createBackup).mockImplementationOnce(() => {
      throw new Error("x".repeat(500));
    });
    const c = runAutoBackup();
    expect(c.status).toBe("error");
    expect(c.error).toHaveLength(200);
  });

  it("uses a generic message for a non-Error throw", () => {
    successConfig();
    h.store.set(SECRET, JSON.stringify({ e: "e", i: "i", t: "t" }));
    vi.mocked(createBackup).mockImplementationOnce(() => {
      throw "nope";
    });
    expect(runAutoBackup().error).toBe("failed");
  });

  it("refuses a file name that resolves outside the chosen folder", () => {
    successConfig();
    h.store.set(SECRET, JSON.stringify({ e: "e", i: "i", t: "t" }));
    h.backup = { bytes: new Uint8Array([1]), fileName: "../outside.pennybak" };
    const c = runAutoBackup();
    expect(c.status).toBe("error");
    expect(c.error).toBe("outside");
    expect(h.fs.writeFileSync).not.toHaveBeenCalled();
  });
});

describe("initAutoBackupSchedule", () => {
  it("checks a minute after startup and backs up when due", async () => {
    vi.useFakeTimers();
    successConfig();
    h.store.set(SECRET, JSON.stringify({ e: "e", i: "i", t: "t" }));
    initAutoBackupSchedule();
    expect(globalThis.__autoBackupTimer).toBeDefined();
    expect(createBackup).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(createBackup).toHaveBeenCalledTimes(1);
    expect(JSON.parse(h.store.get(KEY) ?? "{}").status).toBe("ok");
  });

  it("does nothing in durable backend mode", async () => {
    vi.useFakeTimers();
    h.backendActive = true;
    successConfig();
    h.store.set(SECRET, JSON.stringify({ e: "e", i: "i", t: "t" }));
    initAutoBackupSchedule();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(createBackup).not.toHaveBeenCalled();
    expect(isBackendActive).toHaveBeenCalled();
  });

  it("does nothing when disabled or already fresh", async () => {
    vi.useFakeTimers();
    saveConfig({ enabled: false, dir: BACKUP_DIR });
    h.store.set(SECRET, JSON.stringify({ e: "e", i: "i", t: "t" }));
    initAutoBackupSchedule();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(createBackup).not.toHaveBeenCalled();

    saveConfig({
      enabled: true,
      dir: BACKUP_DIR,
      status: "ok",
      lastAt: new Date().toISOString(),
    });
    await vi.advanceTimersByTimeAsync(3_600_000);
    expect(createBackup).not.toHaveBeenCalled();
  });

  it("logs a config read failure instead of crashing the timer", async () => {
    vi.useFakeTimers();
    vi.mocked(isBackendActive).mockImplementationOnce(() => {
      throw new Error("db gone");
    });
    initAutoBackupSchedule();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(logError).toHaveBeenCalledWith("auto-backup/tick", expect.anything());
  });

  it("clears an existing timer before installing a new one", () => {
    vi.useFakeTimers();
    const previous = setInterval(() => undefined, 10_000);
    globalThis.__autoBackupTimer = previous;
    initAutoBackupSchedule();
    expect(globalThis.__autoBackupTimer).not.toBe(previous);
    expect(setGlobalSetting).not.toHaveBeenCalled();
  });
});
