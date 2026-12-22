import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SETTINGS_GROUPS } from "@/components/settings/settings-sidebar";

const APP = "src/app";

function pageFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) return pageFiles(path);
    return entry === "page.tsx" ? [path] : [];
  });
}

const SETTINGS_REDIRECTS: Record<string, string> = {
  "/settings/bank": "/settings/connections",
  "/settings/aggregators": "/settings/connections?tab=add",
  "/settings/language": "/settings/appearance#language",
  "/settings/tags": "/settings/categories?tab=tags",
  "/settings/legacy": "/v3/household/legacy",
  "/settings/pip": "/settings/ai#pip",
  "/settings/telegram": "/settings/remote#telegram",
};

describe("settings pages are alive or declared redirects", () => {
  it("gives every nav row a real page with content, not an empty shell", () => {
    for (const group of SETTINGS_GROUPS) {
      for (const item of group.items) {
        const file = join(APP, item.href, "page.tsx");
        expect(existsSync(file), item.href).toBe(true);
        const source = readFileSync(file, "utf8");
        expect(source, `${item.href} is a redirect`).not.toMatch(/redirect\(\s*["']\/settings/);
        expect(source.length, `${item.href} content`).toBeGreaterThan(120);
      }
    }
  });

  it("keeps each merged settings URL as an explicit redirect to its new home", () => {
    for (const [route, target] of Object.entries(SETTINGS_REDIRECTS)) {
      const file = join(APP, route, "page.tsx");
      expect(existsSync(file), route).toBe(true);
      const source = readFileSync(file, "utf8");
      expect(source, route).toContain(`redirect("${target}")`);
    }
  });

  it("lists every settings page either in the menu or as a declared redirect", () => {
    const listed = new Set(SETTINGS_GROUPS.flatMap((group) => group.items.map((i) => i.href)));
    const pages = pageFiles(join(APP, "settings"))
      .map(
        (file) =>
          "/" +
          file
            .slice(APP.length + 1, -"page.tsx".length)
            .replace(/\\/g, "/")
            .replace(/\/$/, ""),
      )
      .filter((route) => route !== "/settings");
    for (const route of pages) {
      expect(listed.has(route) || route in SETTINGS_REDIRECTS, `${route} is orphaned`).toBe(true);
    }
  });

  it("gives the releases upgrade rows real actions, not dead rows", () => {
    const source = readFileSync(join(APP, "settings/releases/page.tsx"), "utf8");
    expect(source).not.toContain('href="#"');
    expect(source).not.toMatch(/<SettingRow label=\{t\("(desktop|docker|source)"\)\}\s*\/>/);
    expect(source).toContain("navigator.clipboard.writeText");
    expect(source).toContain("RELEASE_URL");
    expect(source).toContain("INSTALL_URL");
  });

  it("keeps /v3/settings from duplicating the settings cards", () => {
    const source = readFileSync(join(APP, "v3/settings/page.tsx"), "utf8");
    expect(source).toContain("SettingsIndex");
    for (const card of [
      "AppLockCard",
      "LanAccessCard",
      "RemoteAccessCard",
      "UsageStatsCard",
      "UpdateCheckCard",
      "PrivacyModeCard",
      "PushSettings",
    ]) {
      expect(source, card).not.toContain(card);
    }
  });
});
