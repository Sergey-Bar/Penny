import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  settings: new Map<string, string>(),
  locked: { value: false },
  logError: vi.fn(),
  spawn: vi.fn(),
}));

vi.mock("@/server/db/queries/settings", () => ({
  getGlobalSetting: (key: string) => h.settings.get(key) ?? null,
  setGlobalSetting: (key: string, value: string) => {
    h.settings.set(key, value);
  },
}));

vi.mock("@/server/lib/encryption", () => ({
  isKeyLocked: () => h.locked.value,
}));

vi.mock("@/server/lib/log", () => ({
  logError: h.logError,
}));

vi.mock("child_process", () => ({
  spawn: h.spawn,
}));

import {
  LEGACY_KEEP,
  defaultLegacyDir,
  getLegacyExportConfig,
  initLegacyExportSchedule,
  legacyFileName,
  openLegacyFolder,
  runLegacyExport,
  storeLegacySnapshot,
  updateLegacyExportConfig,
  validateDir,
  writeLegacyFile,
} from "@/server/lib/legacy-export";

const legacyName = (isoDate: string) => `legacy-${isoDate}.html`;
const tempDir = () => fs.mkdtempSync(path.join(os.tmpdir(), "penny-legacy-"));

beforeEach(() => {
  h.settings.clear();
  h.locked.value = false;
  h.logError.mockReset();
  h.spawn.mockReset().mockReturnValue({
    on: vi.fn(() => ({ unref: vi.fn() })),
  });
});

describe("legacy names and folders", () => {
  it("formats the local date with zero padding", () => {
    expect(legacyFileName(new Date(2024, 2, 9))).toBe("legacy-2024-03-09.html");
    expect(legacyFileName(new Date(2024, 10, 21))).toBe("legacy-2024-11-21.html");
  });

  it("places the default outside the data folder", () => {
    expect(defaultLegacyDir()).toBe(path.join(os.homedir(), "Documents", "family-document"));
  });

  it("accepts an absolute folder and rejects relative, empty and NUL paths", () => {
    const dir = tempDir();
    expect(validateDir(`  ${dir}  `)).toBe(path.resolve(dir));
    expect(validateDir(path.join(dir, "nested", "..", "other"))).toBe(path.resolve(dir, "other"));
    expect(() => validateDir("")).toThrow("notAbsolute");
    expect(() => validateDir("relative/folder")).toThrow("notAbsolute");
    expect(() => validateDir(`${dir}\0`)).toThrow("notAbsolute");
  });
});

describe("writeLegacyFile", () => {
  it("creates nested folders, writes the file and prunes only old numbered files", () => {
    const root = path.join(tempDir(), "nested", "family-document");
    fs.mkdirSync(root, { recursive: true });
    for (const name of [
      legacyName("2020-01-01"),
      legacyName("2020-01-02"),
      legacyName("2020-01-03"),
      legacyName("2020-01-04"),
    ]) {
      fs.writeFileSync(path.join(root, name), "old");
    }
    fs.writeFileSync(path.join(root, "notes.txt"), "keep me");
    fs.mkdirSync(path.join(root, legacyName("2020-01-05")));

    const file = writeLegacyFile(root, "<html>new</html>", new Date(2026, 0, 5), 2);

    expect(file).toBe(path.join(root, "legacy-2026-01-05.html"));
    expect(fs.readFileSync(file, "utf8")).toBe("<html>new</html>");
    const remaining = fs.readdirSync(root).sort();
    expect(remaining).toEqual(
      [
        legacyName("2020-01-04"),
        legacyName("2020-01-05"),
        legacyName("2026-01-05"),
        "notes.txt",
      ].sort(),
    );
    expect(fs.statSync(path.join(root, legacyName("2020-01-05"))).isDirectory()).toBe(true);
  });

  it("keeps the default number of files when asked", () => {
    const root = tempDir();
    const file = writeLegacyFile(root, "x", new Date(2026, 1, 1));
    expect(file).toBe(path.join(root, "legacy-2026-02-01.html"));
    expect(LEGACY_KEEP).toBe(6);
  });

  it("refuses a relative destination", () => {
    expect(() => writeLegacyFile("relative", "x")).toThrow("notAbsolute");
  });
});

describe("configuration", () => {
  it("falls back to defaults on an empty or malformed stored value", () => {
    const empty = getLegacyExportConfig();
    expect(empty.enabled).toBe(false);
    expect(empty.frequency).toBe("monthly");
    expect(empty.dir).toBe(defaultLegacyDir());
    expect(empty.status).toBeNull();
    expect(empty.error).toBeNull();
    expect(empty.errorAt).toBeNull();

    h.settings.set("legacy_export", "{not json");
    const malformed = getLegacyExportConfig();
    expect(malformed.enabled).toBe(false);
    expect(malformed.dir).toBe(defaultLegacyDir());
  });

  it("reads a saved weekly configuration and ignores unknown frequencies", () => {
    h.settings.set(
      "legacy_export",
      JSON.stringify({
        enabled: true,
        frequency: "weekly",
        dir: "C:\\exports",
        lastAt: "2026-01-01T00:00:00.000Z",
        lastFile: "C:\\exports\\legacy-2026-01-01.html",
        status: "ok",
        error: null,
        errorAt: "2026-01-02T00:00:00.000Z",
      }),
    );
    const weekly = getLegacyExportConfig();
    expect(weekly.enabled).toBe(true);
    expect(weekly.frequency).toBe("weekly");
    expect(weekly.dir).toBe("C:\\exports");
    expect(weekly.lastAt).toBe("2026-01-01T00:00:00.000Z");
    expect(weekly.status).toBe("ok");
    expect(weekly.errorAt).toBe("2026-01-02T00:00:00.000Z");

    h.settings.set("legacy_export", JSON.stringify({ frequency: "yearly", dir: "" }));
    const unusual = getLegacyExportConfig();
    expect(unusual.frequency).toBe("monthly");
    expect(unusual.dir).toBe(defaultLegacyDir());
  });

  it("updates enabled, frequency and a validated folder", () => {
    const dir = path.join(tempDir(), "exports");
    const updated = updateLegacyExportConfig({ enabled: true, frequency: "weekly", dir });
    expect(updated.enabled).toBe(true);
    expect(updated.frequency).toBe("weekly");
    expect(updated.dir).toBe(path.resolve(dir));

    const stored = JSON.parse(h.settings.get("legacy_export") ?? "{}") as Record<string, unknown>;
    expect(stored).not.toHaveProperty("defaultDir");
    expect(stored.enabled).toBe(true);

    const monthly = updateLegacyExportConfig({ enabled: false, frequency: "daily" });
    expect(monthly.enabled).toBe(false);
    expect(monthly.frequency).toBe("monthly");
    expect(() => updateLegacyExportConfig({ dir: "relative" })).toThrow("notAbsolute");
  });

  it("stores the rendered snapshot", () => {
    storeLegacySnapshot("<html>snapshot</html>");
    expect(h.settings.get("legacy_export_snapshot")).toBe("<html>snapshot</html>");
  });
});

describe("runLegacyExport", () => {
  it("records locked without writing", () => {
    h.locked.value = true;
    h.settings.set(
      "legacy_export",
      JSON.stringify({
        dir: tempDir(),
        enabled: true,
        status: "error",
        error: "old",
        errorAt: "then",
      }),
    );
    h.settings.set("legacy_export_snapshot", "<html>snapshot</html>");

    const result = runLegacyExport();

    expect(result.status).toBe("locked");
    expect(result.error).toBeNull();
    expect(result.errorAt).toBeNull();
  });

  it("records a missing snapshot as an error", () => {
    h.settings.set("legacy_export", JSON.stringify({ dir: tempDir(), enabled: true }));
    const before = Date.now();
    const result = runLegacyExport();
    expect(result.status).toBe("error");
    expect(result.error).toBe("noSnapshot");
    expect(Date.parse(result.errorAt ?? "")).toBeGreaterThanOrEqual(before);
  });

  it("writes the snapshot and records the successful file", () => {
    const dir = path.join(tempDir(), "exports");
    h.settings.set("legacy_export", JSON.stringify({ dir, enabled: true, frequency: "weekly" }));
    h.settings.set("legacy_export_snapshot", "<html>snapshot</html>");

    const result = runLegacyExport();

    expect(result.status).toBe("ok");
    expect(result.error).toBeNull();
    expect(result.errorAt).toBeNull();
    expect(result.lastFile).toBe(path.join(dir, legacyFileName()));
    expect(fs.readFileSync(result.lastFile ?? "", "utf8")).toBe("<html>snapshot</html>");
    expect(result.lastAt).not.toBeNull();
    expect(result.frequency).toBe("weekly");
  });

  it("records a write failure with a shortened error", () => {
    const blocker = path.join(tempDir(), "not-a-folder");
    fs.writeFileSync(blocker, "file");
    h.settings.set("legacy_export", JSON.stringify({ dir: blocker, enabled: true }));
    h.settings.set("legacy_export_snapshot", "<html>snapshot</html>");

    const result = runLegacyExport();

    expect(result.status).toBe("error");
    expect(result.error).toBeTruthy();
    expect((result.error ?? "").length).toBeLessThanOrEqual(200);
    expect(result.errorAt).not.toBeNull();
    expect(h.logError).toHaveBeenCalledWith("legacy-export", expect.any(Error));
  });
});

describe("openLegacyFolder", () => {
  it("creates the folder and opens it with the platform command", () => {
    const dir = path.join(tempDir(), "exports");
    h.settings.set("legacy_export", JSON.stringify({ dir, enabled: true }));

    openLegacyFolder();

    expect(fs.existsSync(dir)).toBe(true);
    const command =
      process.platform === "win32"
        ? "explorer"
        : process.platform === "darwin"
          ? "open"
          : "xdg-open";
    expect(h.spawn).toHaveBeenCalledWith(command, [path.resolve(dir)], {
      detached: true,
      stdio: "ignore",
    });
  });
});

describe("initLegacyExportSchedule", () => {
  it("does nothing without an enabled schedule or snapshot", () => {
    vi.useFakeTimers();
    try {
      h.settings.set("legacy_export", JSON.stringify({ enabled: false }));
      initLegacyExportSchedule();
      expect(globalThis.__legacyExportTimer).toBeDefined();
      expect(h.settings.has("legacy_export_snapshot")).toBe(false);

      h.settings.set(
        "legacy_export",
        JSON.stringify({ enabled: true, lastAt: new Date().toISOString(), frequency: "monthly" }),
      );
      h.settings.set("legacy_export_snapshot", "<html>snapshot</html>");
      initLegacyExportSchedule();
      expect(globalThis.__legacyExportTimer).toBeDefined();
      expect(h.settings.has("legacy_export")).toBe(true);
    } finally {
      if (globalThis.__legacyExportTimer) clearInterval(globalThis.__legacyExportTimer);
      globalThis.__legacyExportTimer = undefined;
      vi.useRealTimers();
    }
  });
});
