import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { IMPORT_LIMITS } from "@/lib/import/types";

const h = vi.hoisted(() => ({
  settings: new Map<string, string>(),
  locked: { value: false },
  workspaces: [{ id: 7, name: "Home" }] as { id: number; name: string }[],
  accounts: [] as { accountNumber: string; label: string | null; provider: string }[],
  dataDir: "",
  client: { fake: true },
  statementRows: vi.fn(),
  markDuplicates: vi.fn(),
  storedForImport: vi.fn(),
  insertFileImport: vi.fn(),
  flagBatchForReview: vi.fn(),
  countBatchCategories: vi.fn(),
  applyMerchantRulesToSyncRun: vi.fn(),
  applyRulesToSyncRun: vi.fn(),
  listStatementAccounts: vi.fn(),
  upsertPendingFile: vi.fn(),
  enqueueJob: vi.fn(),
  hasImportWorkspaceSettingIn: vi.fn(),
  getWorkspaceSetting: vi.fn(),
}));

vi.mock("@penny/db", () => ({
  getImportGlobalSetting: async (_client: unknown, _ws: string, key: string) =>
    h.settings.get(key) ?? null,
  setImportGlobalSetting: async (_client: unknown, _ws: string, key: string, value: string) => {
    h.settings.set(key, value);
  },
  listImportWorkspaces: async () => h.workspaces,
  listImportStatementAccounts: async () => h.listStatementAccounts(),
  storedForImport: (...args: unknown[]) => h.storedForImport(...args),
  insertFileImport: (...args: unknown[]) => h.insertFileImport(...args),
  applyMerchantRulesToSyncRun: (...args: unknown[]) => h.applyMerchantRulesToSyncRun(...args),
  applyRulesToSyncRun: (...args: unknown[]) => h.applyRulesToSyncRun(...args),
  flagBatchForReview: (...args: unknown[]) => h.flagBatchForReview(...args),
  countBatchCategories: (...args: unknown[]) => h.countBatchCategories(...args),
  hasImportWorkspaceSettingIn: (...args: unknown[]) => h.hasImportWorkspaceSettingIn(...args),
  getWorkspaceSetting: (...args: unknown[]) => h.getWorkspaceSetting(...args),
}));

vi.mock("@/server/v3/db", () => ({
  requireV3Database: () => h.client,
}));

vi.mock("@/server/lib/encryption", () => ({
  isKeyLocked: () => h.locked.value,
}));

vi.mock("@/server/db/queries/imports", () => ({
  upsertPendingFile: h.upsertPendingFile,
}));

vi.mock("@/server/lib/data-dir", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/lib/data-dir")>();
  return {
    ...actual,
    dataDir: () => h.dataDir,
  };
});

vi.mock("@/server/jobs/queue", () => ({
  enqueueJob: h.enqueueJob,
}));

vi.mock("@/lib/file-import", () => ({
  IMPORT_EXTS: [".csv"],
  MAX_IMPORT_ROWS: 5,
  markDuplicates: h.markDuplicates,
  statementRows: h.statementRows,
}));

import {
  accountForFolder,
  defaultImportDir,
  folderNameFor,
  getFolderImportConfig,
  initFolderImportSchedule,
  isImportable,
  pickStableFiles,
  resetFolderImportDir,
  saveStatementImport,
  scanImportFolder,
  updateFolderImportConfig,
  workspaceForFolder,
} from "@/server/lib/folder-import";

type Json = Record<string, unknown>;

const tempDir = () => fs.mkdtempSync(path.join(os.tmpdir(), "penny-scan-"));

const write = (root: string, name: string, content = "date,amount\n2026-01-01,-1\n") => {
  const file = path.join(root, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return file;
};

const configure = (dir: string, extra: Json = {}) => {
  h.settings.set(
    "folder_import",
    JSON.stringify({ enabled: true, dir, account: "Inbox", minutes: 5, history: [], ...extra }),
  );
};

const row = (date = "2026-01-01", amount = -1) => ({ date, amount });

beforeEach(() => {
  h.settings.clear();
  h.locked.value = false;
  h.workspaces = [{ id: 7, name: "Home" }];
  h.accounts = [];
  h.dataDir = tempDir();

  h.statementRows.mockReset();
  h.markDuplicates.mockReset().mockImplementation((rows: Json[]) => rows.map((r) => ({ ...r })));
  h.storedForImport.mockReset().mockReturnValue([]);
  h.insertFileImport.mockReset().mockReturnValue({ batchId: 1, added: 0 });
  h.flagBatchForReview.mockReset().mockReturnValue(0);
  h.countBatchCategories.mockReset().mockReturnValue({ categorized: 0 });
  h.applyMerchantRulesToSyncRun.mockReset();
  h.applyRulesToSyncRun.mockReset();
  h.listStatementAccounts.mockReset().mockReturnValue([]);
  h.upsertPendingFile.mockReset().mockResolvedValue(undefined);
  h.enqueueJob.mockReset();
  h.hasImportWorkspaceSettingIn.mockReset().mockResolvedValue(false);
  h.getWorkspaceSetting.mockReset().mockResolvedValue(null);
});

afterEach(() => {
  if (globalThis.__folderImportTimer) clearInterval(globalThis.__folderImportTimer);
  globalThis.__folderImportTimer = undefined;
});

describe("file discovery", () => {
  it("distinguishes statements from temp, partial and unsupported files", () => {
    for (const name of ["a.csv", "a.CSV"]) expect(isImportable(name), name).toBe(true);
    for (const name of [
      "~$lock.csv",
      ".hidden.csv",
      "a.crdownload",
      "a.part",
      "a.partial",
      "a.tmp",
      "a.download",
      "a.xlsx",
    ]) {
      expect(isImportable(name), name).toBe(false);
    }
  });

  it("returns only stable, non-empty, sized files on the second scan", () => {
    const dir = tempDir();
    write(dir, "good.csv", "a,b\n1,2\n");
    write(dir, "empty.csv", "");
    write(dir, "note.txt", "ignored");
    write(dir, ".hidden.csv", "ignored");
    write(dir, "~$lock.csv", "ignored");
    const huge = write(dir, "huge.csv", "x");
    fs.truncateSync(huge, IMPORT_LIMITS.maxFileBytes + 1);
    fs.mkdirSync(path.join(dir, "sub.csv"));

    const first = pickStableFiles(dir, {});
    expect(Object.keys(first.seen).sort()).toEqual(["empty.csv", "good.csv"]);
    expect(first.ready).toEqual([]);

    const second = pickStableFiles(dir, first.seen);
    expect(second.ready).toEqual(["good.csv"]);
    expect(Object.keys(second.seen).sort()).toEqual(["empty.csv", "good.csv"]);
  });

  it("maps account folders and workspace folders", () => {
    expect(
      folderNameFor({ accountNumber: "1234", label: "Main: max", provider: "max" }),
    ).not.toMatch(/[<>:"/\\|?*]/);
    expect(accountForFolder("Max (1234)")).toBe("1234");
    expect(accountForFolder("Pension Fund")).toBe("Pension Fund");
    expect(workspaceForFolder("home", h.workspaces)).toBe(7);
    expect(workspaceForFolder("workspace-7", h.workspaces)).toBe(7);
    expect(workspaceForFolder("workspace-8", h.workspaces)).toBeNull();
    expect(workspaceForFolder("Max (1234)", h.workspaces)).toBeUndefined();
  });
});

describe("scanImportFolder discovery", () => {
  it("imports loose files, workspace trees and account folders while skipping noise", async () => {
    const root = tempDir();
    configure(root);
    h.accounts = [{ accountNumber: "9999", label: "Max", provider: "max" }];
    h.statementRows.mockImplementation(async (_data: Uint8Array, name: string) => ({
      rows: [row()],
      source: name.startsWith("max") ? "card" : "bank",
    }));
    h.insertFileImport.mockReturnValue({ batchId: 4, added: 1 });
    h.flagBatchForReview.mockReturnValue(0);
    h.countBatchCategories.mockReturnValue({ categorized: 1 });

    write(root, "good.csv");
    write(root, "note.tmp");
    write(root, "Home/home.csv");
    write(root, "Max (9999)/max.csv");
    write(root, "workspace-99/todo.csv");
    write(root, "imported/skip.csv");
    write(root, "failed/skip.csv");
    write(root, ".hidden/skip.csv");

    const result = await scanImportFolder(true);

    expect(result.status).toBe("ok");
    expect(h.listStatementAccounts).toHaveBeenCalled();
    expect(fs.existsSync(path.join(root, "good.csv"))).toBe(false);
    expect(fs.existsSync(path.join(root, "imported", "good.csv"))).toBe(true);
    expect(fs.existsSync(path.join(root, "Home", "imported", "home.csv"))).toBe(true);
    expect(fs.existsSync(path.join(root, "Max (9999)", "imported", "max.csv"))).toBe(true);
    expect(fs.existsSync(path.join(root, "workspace-99", "todo.csv"))).toBe(true);
    expect(fs.existsSync(path.join(root, "imported", "skip.csv"))).toBe(true);
    expect(fs.existsSync(path.join(root, "failed", "skip.csv"))).toBe(true);
    expect(fs.existsSync(path.join(root, ".hidden", "skip.csv"))).toBe(true);
    expect(fs.existsSync(path.join(root, "note.tmp"))).toBe(true);

    const successes = result.history.filter((entry) => entry.error === null);
    expect(successes.map((entry) => entry.file).sort()).toEqual(
      ["Home/home.csv", "Max (9999)/max.csv", "good.csv"].sort(),
    );
    expect(result.totalAdded).toBe(3);
    expect(result.lastAddedAt).not.toBeNull();

    const unknown = result.history.filter((entry) => entry.error === "unknownWorkspace");
    expect(unknown).toHaveLength(1);
    expect(unknown[0].file).toBe("workspace-99/");

    const second = await scanImportFolder(true);
    expect(second.history.filter((entry) => entry.error === "unknownWorkspace")).toHaveLength(1);
    expect(h.insertFileImport).toHaveBeenCalledTimes(3);
  });

  it("sends unparsable files to pending or failed and records each error", async () => {
    const root = tempDir();
    configure(root);
    h.statementRows.mockImplementation(async (_data: Uint8Array, name: string) => {
      if (name === "vanish.csv") {
        fs.unlinkSync(path.join(root, name));
        throw new Error("gone");
      }
      throw new Error("parse failed");
    });
    h.upsertPendingFile.mockImplementation((input: { fileName: string }) => {
      if (input.fileName === "pending-fail.csv") throw new Error("db down");
    });

    write(root, "bad.csv");
    write(root, "pending-fail.csv");
    write(root, "vanish.csv");

    const result = await scanImportFolder(true);

    expect(result.status).toBe("ok");
    expect(fs.existsSync(path.join(root, "bad.csv"))).toBe(true);
    expect(h.upsertPendingFile).toHaveBeenCalledWith(
      expect.objectContaining({ fileName: "bad.csv", workspaceId: 7, reasonCode: "parse failed" }),
      h.client,
    );
    expect(result.history.find((entry) => entry.file === "bad.csv")?.error).toBe("pending");

    const failed = path.join(root, "failed", "pending-fail.csv");
    expect(fs.existsSync(failed)).toBe(true);
    expect(fs.readFileSync(`${failed}.error.txt`, "utf8")).toContain("parse failed");
    expect(result.history.find((entry) => entry.file === "pending-fail.csv")?.error).toBe(
      "parse failed",
    );

    expect(fs.existsSync(path.join(root, "vanish.csv"))).toBe(false);
    expect(result.history.find((entry) => entry.file === "vanish.csv")?.error).toBe("gone");

    const seen = JSON.parse(h.settings.get("folder_import_seen") ?? "{}") as Json;
    expect(seen).not.toHaveProperty("bad.csv");
    expect(seen).not.toHaveProperty("pending-fail.csv");
    expect(seen).not.toHaveProperty("vanish.csv");
  });

  it("records a locked scan without touching the folder", async () => {
    const root = tempDir();
    configure(root);
    write(root, "good.csv");
    h.locked.value = true;

    const result = await scanImportFolder(true);

    expect(result.status).toBe("locked");
    expect(result.error).toBeNull();
    expect(fs.existsSync(path.join(root, "good.csv"))).toBe(true);
    expect(h.statementRows).not.toHaveBeenCalled();
  });

  it("returns an error for a relative configured folder", async () => {
    h.settings.set("folder_import", JSON.stringify({ enabled: true, dir: "relative" }));
    const result = await scanImportFolder(true);
    expect(result.status).toBe("error");
    expect(result.error).toBe("notAbsolute");
    expect(result.lastScanAt).not.toBeNull();
  });

  it("starts from an empty snapshot when the stored seen map is malformed", async () => {
    const root = tempDir();
    configure(root);
    h.settings.set("folder_import_seen", "{not json");
    h.statementRows.mockResolvedValue({ rows: [row()], source: "bank" });
    h.insertFileImport.mockReturnValue({ batchId: 1, added: 1 });
    write(root, "good.csv");

    const result = await scanImportFolder(true);

    expect(result.status).toBe("ok");
    expect(h.statementRows).toHaveBeenCalledTimes(1);
  });

  it("returns the current config when another scan is already running", async () => {
    const root = tempDir();
    configure(root);
    write(root, "good.csv");
    let release: ((value: unknown) => void) | undefined;
    h.statementRows.mockReturnValue(
      new Promise((resolve) => {
        release = resolve;
      }),
    );
    h.insertFileImport.mockReturnValue({ batchId: 1, added: 1 });

    const first = scanImportFolder(true);
    const second = await scanImportFolder(true);
    expect(second.status).toBeNull();

    release?.({ rows: [row()], source: "bank" });
    const done = await first;
    expect(done.status).toBe("ok");
  });

  it("handles too many rows by leaving the file pending", async () => {
    const root = tempDir();
    configure(root);
    h.statementRows.mockResolvedValue({
      rows: Array.from({ length: 6 }, () => row()),
      source: "bank",
    });
    write(root, "large.csv");

    const result = await scanImportFolder(true);

    expect(result.history.find((entry) => entry.file === "large.csv")?.error).toBe("pending");
    expect(h.upsertPendingFile).toHaveBeenCalledWith(
      expect.objectContaining({ fileName: "large.csv", reasonCode: "tooMany" }),
      h.client,
    );
    expect(fs.existsSync(path.join(root, "large.csv"))).toBe(true);
  });
});

describe("config", () => {
  it("defaults to an enabled folder under the data directory", async () => {
    const config = await getFolderImportConfig();
    expect(config.enabled).toBe(true);
    expect(config.dir).toBe(path.join(h.dataDir, "import"));
    expect(config.defaultDir).toBe(defaultImportDir());
    expect(config.account).toBe(
      "\u05ea\u05d9\u05e7\u05d9\u05d9\u05ea \u05d9\u05d9\u05d1\u05d5\u05d0",
    );
    expect(config.minutes).toBe(5);
    expect(config.totalAdded).toBe(0);
    expect(config.history).toEqual([]);
  });

  it("survives malformed settings and clamps stored values", async () => {
    h.settings.set("folder_import", "{not json");
    expect((await getFolderImportConfig()).enabled).toBe(true);

    h.settings.set(
      "folder_import",
      JSON.stringify({
        enabled: false,
        dir: "C:\\statements",
        account: "   ",
        minutes: 999,
        totalAdded: 4,
        history: [{ at: "t", file: "f", added: 1, duplicates: 0, error: null }],
      }),
    );
    const stored = await getFolderImportConfig();
    expect(stored.enabled).toBe(false);
    expect(stored.dir).toBe("C:\\statements");
    expect(stored.account).toBe(
      "\u05ea\u05d9\u05e7\u05d9\u05d9\u05ea \u05d9\u05d9\u05d1\u05d5\u05d0",
    );
    expect(stored.minutes).toBe(60);
    expect(stored.totalAdded).toBe(4);
    expect(stored.history).toHaveLength(1);

    h.settings.set("folder_import", JSON.stringify({ minutes: "not a number", history: {} }));
    const fallback = await getFolderImportConfig();
    expect(fallback.minutes).toBe(5);
    expect(fallback.history).toEqual([]);
  });

  it("updates, clamps and resets the drop folder", async () => {
    const dir = path.join(tempDir(), "cfg");
    const updated = await updateFolderImportConfig({
      dir,
      account: "  Checking  ",
      minutes: 999,
      enabled: true,
    });
    expect(updated.dir).toBe(path.resolve(dir));
    expect(updated.account).toBe("Checking");
    expect(updated.minutes).toBe(60);
    expect(updated.enabled).toBe(true);
    expect(fs.existsSync(updated.dir)).toBe(true);

    const disabled = await updateFolderImportConfig({
      enabled: false,
      minutes: "bad" as unknown as number,
    });
    expect(disabled.enabled).toBe(false);
    expect(disabled.minutes).toBe(5);

    expect((await resetFolderImportDir()).dir).toBe(defaultImportDir());
    await expect(updateFolderImportConfig({ dir: "relative" })).rejects.toThrow("notAbsolute");
  });
});

describe("saveStatementImport", () => {
  it("returns zeros for dry runs and all-duplicate batches", async () => {
    const rows = [{ ...row(), duplicate: false }] as unknown as Parameters<
      typeof saveStatementImport
    >[2];
    h.markDuplicates.mockReturnValue(rows);

    expect(await saveStatementImport(7, "acc", rows, true)).toEqual({
      ready: 1,
      duplicates: 0,
      added: 0,
      batchId: null,
      categorized: 0,
      needsReview: 0,
    });
    expect(h.insertFileImport).not.toHaveBeenCalled();

    h.markDuplicates.mockReturnValue([{ ...rows[0], duplicate: true }]);
    expect(await saveStatementImport(7, "acc", rows)).toEqual({
      ready: 0,
      duplicates: 1,
      added: 0,
      batchId: null,
      categorized: 0,
      needsReview: 0,
    });
  });

  it("inserts fresh rows and applies merchant memory, rules and review", async () => {
    const rows = [{ ...row(), duplicate: false }] as unknown as Parameters<
      typeof saveStatementImport
    >[2];
    h.markDuplicates.mockReturnValue(rows);
    h.insertFileImport.mockReturnValue({ batchId: 12, added: 1 });
    h.flagBatchForReview.mockReturnValue(2);
    h.countBatchCategories.mockReturnValue({ categorized: 1 });

    const result = await saveStatementImport(7, "acc", rows, false, "card", "statement.csv");

    expect(h.insertFileImport).toHaveBeenCalledWith(h.client, "7", {
      account: "acc",
      rows,
      source: "card",
      fileName: "statement.csv",
      currency: "ILS",
      kindFor: expect.any(Function),
    });
    expect(h.applyMerchantRulesToSyncRun).toHaveBeenCalledWith(h.client, "7", 12);
    expect(h.applyRulesToSyncRun).toHaveBeenCalledWith(h.client, "7", 12);
    expect(result).toEqual({
      ready: 1,
      duplicates: 0,
      added: 1,
      batchId: 12,
      categorized: 1,
      needsReview: 2,
    });
  });
});

describe("initFolderImportSchedule", () => {
  it("stops when disabled and starts a timer when enabled", async () => {
    vi.useFakeTimers();
    try {
      h.settings.set("folder_import", JSON.stringify({ enabled: false }));
      await initFolderImportSchedule();
      expect(globalThis.__folderImportTimer).toBeUndefined();

      h.settings.set("folder_import", JSON.stringify({ enabled: true, minutes: 5 }));
      await initFolderImportSchedule();
      expect(globalThis.__folderImportTimer).toBeDefined();
    } finally {
      vi.useRealTimers();
    }
  });
});
