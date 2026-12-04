import { afterEach, beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { macUninstall, windowsUninstall } from "../../scripts/uninstall.mjs";

const name = "PennyUninstallTest";
let root = "";
let oldLocalAppData: string | undefined;
let oldAppData: string | undefined;
let installDir = "";

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "penny-uninstall-"));
  oldLocalAppData = process.env.LOCALAPPDATA;
  oldAppData = process.env.APPDATA;
  process.env.LOCALAPPDATA = root;
  process.env.APPDATA = root;
  installDir = path.join(root, "Programs", name);
  fs.mkdirSync(installDir, { recursive: true });
  fs.writeFileSync(path.join(installDir, "Penny.exe"), "stub");
});

afterEach(() => {
  if (oldLocalAppData === undefined) delete process.env.LOCALAPPDATA;
  else process.env.LOCALAPPDATA = oldLocalAppData;
  if (oldAppData === undefined) delete process.env.APPDATA;
  else process.env.APPDATA = oldAppData;
  fs.rmSync(root, { recursive: true, force: true });
});

describe("Windows uninstall confirmation", () => {
  it("keeps the installed app when the user does not confirm", async () => {
    await windowsUninstall(name, { confirm: async () => false });
    expect(fs.existsSync(installDir)).toBe(true);
  });

  it("removes the installed app only after confirmation", async () => {
    await windowsUninstall(name, { confirm: async () => true });
    expect(fs.existsSync(installDir)).toBe(false);
  });
});

describe("macOS uninstall confirmation", () => {
  const appPath = () => path.join(root, "Applications", `${name}.app`);

  it("keeps the installed app when the user does not confirm", async () => {
    fs.mkdirSync(appPath(), { recursive: true });
    await macUninstall(name, { confirm: async () => false, appPath: appPath() });
    expect(fs.existsSync(appPath())).toBe(true);
  });

  it("removes the installed app only after confirmation", async () => {
    fs.mkdirSync(appPath(), { recursive: true });
    await macUninstall(name, { confirm: async () => true, appPath: appPath() });
    expect(fs.existsSync(appPath())).toBe(false);
  });
});
