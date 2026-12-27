import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  settings: new Map<string, string>(),
  locked: { value: false },
  workspaces: [{ id: 7, name: "Home" }] as { id: number; name: string }[],
  accounts: [] as { accountNumber: string; label: string | null; provider: string }[],
  dataDir: "",
  throwDataDir: null as unknown,
  client: { fake: true },
  throwCfg: null as unknown,
  throwListAccounts: null as unknown,
  workspaceBackend: null as string | null,
  globalBackend: null as string | null,
  hasBackendSetting: false,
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
  getImportGlobalSetting: async (_client: unknown, _ws: string, key: string) => {
    if (h.throwCfg) throw h.throwCfg;
    if (key === "backend_v2") return h.globalBackend;
    return h.settings.get(key) ?? null;
  },
  setImportGlobalSetting: async (_client: unknown, _ws: string, key: string, value: string) => {
    h.settings.set(key, value);
  },
  listImportWorkspaces: async () => h.workspaces,
  listImportStatementAccounts: async () => {
    if (h.throwListAccounts) throw h.throwListAccounts;
    return h.listStatementAccounts();
  },
  storedForImport: (...args: unknown[]) => h.storedForImport(...args),
  insertFileImport: (...args: unknown[]) => h.insertFileImport(...args),
  applyMerchantRulesToSyncRun: (...args: unknown[]) => h.applyMerchantRulesToSyncRun(...args),
  applyRulesToSyncRun: (...args: unknown[]) => h.applyRulesToSyncRun(...args),
  flagBatchForReview: (...args: unknown[]) => h.flagBatchForReview(...args),
  countBatchCategories: (...args: unknown[]) => h.countBatchCategories(...args),
  hasImportWorkspaceSettingIn: (...args: unknown[]) => h.hasImportWorkspaceSettingIn(...args),
  getWorkspaceSetting: async (_client: unknown, _ws: string, key: string) => {
    if (key === "backend_v2") return h.workspaceBackend;
    return h.getWorkspaceSetting(key);
  },
}));

vi.mock("@/server/v3/db", () => ({ requireV3Database: () => h.client }));
vi.mock("@/server/lib/encryption", () => ({ isKeyLocked: () => h.locked.value }));
vi.mock("@/server/db/queries/imports", () => ({ upsertPendingFile: h.upsertPendingFile }));
vi.mock("@/server/lib/data-dir", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/lib/data-dir")>();
  return {
    ...actual,
    dataDir: () => {
      if (h.throwDataDir) throw h.throwDataDir;
      return h.dataDir;
    },
  };
});
vi.mock("@/server/jobs/queue", () => ({ enqueueJob: h.enqueueJob }));
vi.mock("@/lib/file-import", () => ({
  IMPORT_EXTS: [".csv"],
  MAX_IMPORT_ROWS: 5,
  markDuplicates: h.markDuplicates,
  statementRows: h.statementRows,
}));

import {
  getFolderImportConfig,
  initFolderImportSchedule,
  saveStatementImport,
  scanImportFolder,
  updateFolderImportConfig,
} from "@/server/lib/folder-import";

const tempDir = () => fs.mkdtempSync(path.join(os.tmpdir(), "penny-folder-cov-"));
const write = (root: string, name: string, content = "date,amount\n2026-01-01,-1\n") => {
  const file = path.join(root, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return file;
};
const configure = (dir: string, extra: Record<string, unknown> = {}) => {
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
  h.throwDataDir = null;
  h.throwCfg = null;
  h.throwListAccounts = null;
  h.workspaceBackend = null;
  h.globalBackend = null;
  h.hasBackendSetting = false;
  delete process.env.PENNY_BACKEND_V2;

  h.statementRows.mockReset();
  h.markDuplicates
    .mockReset()
    .mockImplementation((rows: Record<string, unknown>[]) => rows.map((r) => ({ ...r })));
  h.storedForImport.mockReset().mockResolvedValue([]);
  h.insertFileImport.mockReset().mockResolvedValue({ batchId: 1, added: 0 });
  h.flagBatchForReview.mockReset().mockResolvedValue(0);
  h.countBatchCategories.mockReset().mockResolvedValue({ categorized: 0 });
  h.applyMerchantRulesToSyncRun.mockReset();
  h.applyRulesToSyncRun.mockReset();
  h.listStatementAccounts.mockReset().mockReturnValue([]);
  h.upsertPendingFile.mockReset().mockResolvedValue(undefined);
  h.enqueueJob.mockReset();
  h.hasImportWorkspaceSettingIn.mockReset().mockResolvedValue(false);
  h.getWorkspaceSetting.mockReset().mockResolvedValue(null);
});

afterEach(() => {
  delete process.env.PENNY_BACKEND_V2;
  if (globalThis.__folderImportTimer) clearInterval(globalThis.__folderImportTimer);
  globalThis.__folderImportTimer = undefined;
  vi.restoreAllMocks();
});

describe("folder-import remaining branch coverage", () => {
  it("handles empty row batches without querying stored rows", async () => {
    const result = await saveStatementImport(7, "Inbox", [] as never, false);
    expect(result).toEqual({
      ready: 0,
      duplicates: 0,
      added: 0,
      batchId: null,
      categorized: 0,
      needsReview: 0,
    });
    expect(h.storedForImport).not.toHaveBeenCalled();
  });

  it("updates config with defaults for omitted patches", async () => {
    const saved = await updateFolderImportConfig({});
    expect(saved.minutes).toBe(5);
    expect(saved.account).toBeTruthy();
  });

  it("scans with stored snapshots, handles added zero and nested seen keys", async () => {
    const root = tempDir();
    configure(root);
    h.settings.set(
      "folder_import_seen",
      JSON.stringify({
        "Home/nested/deep.csv": "1:1",
        "Home/x.csv": "1:1",
        "other.csv": "1:1",
      }),
    );
    write(root, "Home/home.csv");
    h.statementRows.mockResolvedValue({ rows: [row()], source: "bank" });
    h.insertFileImport.mockResolvedValue({ batchId: 3, added: 0 });

    const first = await scanImportFolder(false);
    expect(first.status).toBe("ok");
    expect(h.statementRows).not.toHaveBeenCalled();

    const second = await scanImportFolder(false);
    expect(second.status).toBe("ok");
    expect(h.statementRows).toHaveBeenCalledTimes(1);
    expect(h.insertFileImport).toHaveBeenCalledTimes(1);
    expect(second.totalAdded).toBe(0);
    expect(second.lastAddedAt).toBeNull();
    expect(fs.existsSync(path.join(root, "Home", "imported", "home.csv"))).toBe(true);
  });

  it("sends empty parse results to pending and non-Error failures to failed", async () => {
    const root = tempDir();
    configure(root);
    write(root, "empty.csv");
    h.statementRows.mockResolvedValueOnce({ rows: [], source: "bank" });
    const empty = await scanImportFolder(true);
    expect(empty.history.find((e) => e.file === "empty.csv")?.error).toBe("pending");
    fs.unlinkSync(path.join(root, "empty.csv"));

    write(root, "weird.csv");
    h.statementRows.mockImplementationOnce(() => {
      throw "not an error";
    });
    h.upsertPendingFile.mockRejectedValueOnce(new Error("db down"));
    const weird = await scanImportFolder(true);
    expect(weird.history.find((e) => e.file === "weird.csv")?.error).toBe("failed");
    const failed = path.join(root, "failed", "weird.csv");
    expect(fs.readFileSync(`${failed}.error.txt`, "utf8")).toContain("failed");
  });

  it("moves a parsed file to failed when saving throws", async () => {
    const root = tempDir();
    configure(root);
    write(root, "save-fails.csv");
    h.statementRows.mockResolvedValue({ rows: [row()], source: "bank" });
    h.markDuplicates.mockImplementation(() => {
      throw new Error("save exploded");
    });
    const result = await scanImportFolder(true);
    expect(result.history.find((e) => e.file === "save-fails.csv")?.error).toBe("save exploded");
    expect(fs.existsSync(path.join(root, "failed", "save-fails.csv"))).toBe(true);
    expect(h.upsertPendingFile).not.toHaveBeenCalled();
  });

  it("records a non-Error scan failure as failed", async () => {
    const root = tempDir();
    configure(root);
    h.throwListAccounts = "account query exploded";
    const result = await scanImportFolder(true);
    expect(result.status).toBe("error");
    expect(result.error).toBe("failed");
  });

  it("logs and returns when schedule initialization fails with a non-Error", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    h.throwDataDir = "settings unavailable";
    await initFolderImportSchedule();
    expect(spy).toHaveBeenCalled();
    expect(globalThis.__folderImportTimer).toBeUndefined();
  });

  it("runs the durable tick with env mode and skips off workspaces", async () => {
    vi.useFakeTimers();
    try {
      const root = tempDir();
      configure(root);
      process.env.PENNY_BACKEND_V2 = "on";
      await initFolderImportSchedule();
      await vi.advanceTimersByTimeAsync(5 * 60_000 + 10);
      expect(h.enqueueJob).toHaveBeenCalledWith(
        expect.objectContaining({
          workspaceId: 7,
          type: "folder.scan",
        }),
      );

      h.enqueueJob.mockReset();
      process.env.PENNY_BACKEND_V2 = "off";
      await initFolderImportSchedule();
      await vi.advanceTimersByTimeAsync(5 * 60_000 + 10);
      expect(h.enqueueJob).not.toHaveBeenCalled();
      const config = await getFolderImportConfig();
      expect(config.lastScanAt).not.toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("continues past workspaces whose stored backend mode is off", async () => {
    vi.useFakeTimers();
    try {
      const root = tempDir();
      configure(root);
      h.globalBackend = "on";
      h.workspaceBackend = "off";
      await initFolderImportSchedule();
      await vi.advanceTimersByTimeAsync(5 * 60_000 + 10);
      expect(h.enqueueJob).not.toHaveBeenCalled();

      h.globalBackend = null;
      h.hasBackendSetting = true;
      h.hasImportWorkspaceSettingIn.mockResolvedValue(true);
      h.workspaceBackend = null;
      await initFolderImportSchedule();
      await vi.advanceTimersByTimeAsync(5 * 60_000 + 10);
      expect(h.enqueueJob).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});
