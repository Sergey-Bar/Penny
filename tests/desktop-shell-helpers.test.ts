import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const i18n = require("../desktop/i18n.cjs") as {
  normalizeLocale: (value: string) => string | null;
  resolveLocale: (appLocale: string, saved: string | null, env?: string) => "he" | "en" | "ru";
  translate: (locale: string, key: string, vars?: Record<string, unknown>) => string;
  dirFor: (locale: string) => "rtl" | "ltr";
};
const ports = require("../desktop/port-store.cjs") as {
  DEFAULT_PORT: number;
  isValidPort: (value: unknown) => boolean;
  readSavedPort: (file: string) => number | null;
  writeSavedPort: (file: string, port: number) => boolean;
  chooseStablePort: (options: {
    host: string;
    lan: boolean;
    portFile: string;
    freePort: (port: number, host: string, required?: boolean) => Promise<number>;
  }) => Promise<{ port: number; changed: boolean; preferred: number }>;
};

const dirs: string[] = [];
function tempDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "penny-desktop-"));
  dirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

describe("desktop i18n helper", () => {
  it("resolves he/en/ru/fr from a saved setting, env or the OS locale", () => {
    expect(i18n.resolveLocale("en-US", "he")).toBe("he");
    expect(i18n.resolveLocale("he-IL", "ru")).toBe("ru");
    expect(i18n.resolveLocale("ru-RU", null)).toBe("ru");
    expect(i18n.resolveLocale("he-IL", null)).toBe("he");
    expect(i18n.resolveLocale("fr-FR", null)).toBe("fr");
    expect(i18n.resolveLocale("en-US", null, "ru")).toBe("ru");
    expect(i18n.resolveLocale("en-US", null, "fr")).toBe("fr");
    expect(i18n.normalizeLocale("iw")).toBe("he");
    expect(i18n.dirFor("he")).toBe("rtl");
    expect(i18n.dirFor("ru")).toBe("ltr");
    expect(i18n.dirFor("fr")).toBe("ltr");
  });

  it("localizes startup, dialog and update copy in every supported language", () => {
    for (const locale of ["he", "en", "ru", "fr"]) {
      for (const key of [
        "loadingTitle",
        "stageStartingDb",
        "stageWaitingReady",
        "timeoutTitle",
        "dbStartFailed",
        "backupFailed",
        "updateReadyTitle",
        "updateWindowsOnly",
        "versionMismatchTitle",
      ]) {
        const value = i18n.translate(locale, key, { version: "3.2.0" });
        expect(value, `${locale}.${key}`).not.toBe(key);
        expect(value.length).toBeGreaterThan(3);
      }
      expect(i18n.translate(locale, "updateReadyTitle", { version: "3.2.0" })).toContain("3.2.0");
    }
  });
});

describe("desktop port persistence", () => {
  it("writes and reads the chosen port in userData/port.json form", () => {
    const dir = tempDir();
    const file = path.join(dir, "port.json");
    expect(ports.readSavedPort(file)).toBeNull();
    expect(ports.isValidPort(41234)).toBe(true);
    expect(ports.isValidPort(80)).toBe(false);
    expect(ports.writeSavedPort(file, 41235)).toBe(true);
    expect(JSON.parse(fs.readFileSync(file, "utf8"))).toEqual({ port: 41235 });
    expect(ports.readSavedPort(file)).toBe(41235);
    fs.writeFileSync(file, "{broken");
    expect(ports.readSavedPort(file)).toBeNull();
  });

  it("prefers the saved port, then the next free port, and persists it", async () => {
    const dir = tempDir();
    const file = path.join(dir, "port.json");
    const attempts: number[] = [];
    const freePort = async (port: number) => {
      attempts.push(port);
      if (port === 41234) throw new Error("in use");
      return port;
    };
    const first = await ports.chooseStablePort({
      host: "127.0.0.1",
      lan: false,
      portFile: file,
      freePort,
    });
    expect(first).toMatchObject({ port: 41235, changed: true, preferred: 41234 });
    expect(attempts).toEqual([41234, 41235]);
    expect(ports.readSavedPort(file)).toBe(41235);

    attempts.length = 0;
    const second = await ports.chooseStablePort({
      host: "127.0.0.1",
      lan: false,
      portFile: file,
      freePort: async (port: number) => {
        attempts.push(port);
        return port;
      },
    });
    expect(second).toMatchObject({ port: 41235, changed: false, preferred: 41235 });
    expect(attempts).toEqual([41235]);
  });

  it("refuses to move the port silently when phone access is on", async () => {
    const dir = tempDir();
    const file = path.join(dir, "port.json");
    ports.writeSavedPort(file, 41234);
    await expect(
      ports.chooseStablePort({
        host: "0.0.0.0",
        lan: true,
        portFile: file,
        freePort: async () => {
          throw new Error("busy");
        },
      }),
    ).rejects.toThrow(/stable port/);
  });
});
