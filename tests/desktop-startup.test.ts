import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { buildDesktopEnv } = require("../desktop/runtime-env.cjs") as {
  buildDesktopEnv: (
    baseEnv: Record<string, string>,
    overrides?: Record<string, string>,
  ) => Record<string, string>;
};

describe("desktop startup", () => {
  const source = fs.readFileSync("desktop/main.cjs", "utf8");

  it("shows a loading window before the server is ready", () => {
    expect(source).toContain("function loadingPage()");
    expect(source.indexOf("await win.loadURL(loadingPage())")).toBeGreaterThan(-1);
    expect(source.indexOf("win.show()")).toBeGreaterThan(source.indexOf("loadingPage()"));
  });

  it("refuses a silent port change when phone access needs 41234", () => {
    expect(source).toContain("freePort(lan ? 41234 : 0, host, lan)");
    expect(source).toContain("another app is using it");
  });

  it("builds the server environment in the desktop profile without cloud settings", () => {
    const env = buildDesktopEnv(
      {
        PATH: "/usr/bin",
        VERCEL: "1",
        VERCEL_ENV: "production",
        PENNY_DATABASE_APP_URL: "pg://cloud",
        PENNY_CRON_SECRET: "secret",
        NEON_API_KEY: "key",
        PENNY_PROFILE: "server",
      },
      { PENNY_PROFILE: "desktop", PENNY_INSTALL: "desktop", PATH: "/usr/bin" },
    );
    expect(env.PENNY_PROFILE).toBe("desktop");
    expect(env.PENNY_INSTALL).toBe("desktop");
    expect(env.PATH).toBe("/usr/bin");
    expect(env.VERCEL).toBeUndefined();
    expect(env.VERCEL_ENV).toBeUndefined();
    expect(env.PENNY_DATABASE_APP_URL).toBeUndefined();
    expect(env.PENNY_CRON_SECRET).toBeUndefined();
    expect(env.NEON_API_KEY).toBeUndefined();
    expect(source).toContain('PENNY_PROFILE: "desktop"');
    expect(source).toContain("PENNY_LAUNCHER_RUN_ID");
  });
});
