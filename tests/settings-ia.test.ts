import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { SETTINGS_GROUPS } from "@/components/settings/settings-sidebar";

describe("settings information architecture (I8)", () => {
  it("has five groups with at most five rows each", () => {
    expect(SETTINGS_GROUPS).toHaveLength(5);
    for (const group of SETTINGS_GROUPS) {
      expect(group.titleKey).toMatch(/^group/);
      expect(group.items.length).toBeGreaterThan(0);
      expect(group.items.length).toBeLessThanOrEqual(5);
    }
    const hrefs = SETTINGS_GROUPS.flatMap((group) => group.items.map((item) => item.href));
    expect(new Set(hrefs).size).toBe(hrefs.length);
    expect(hrefs).toContain("/settings/currencies");
    expect(hrefs).toContain("/settings/remote");
    expect(hrefs).toContain("/settings/data");
    expect(hrefs).toContain("/settings/ai");
    expect(hrefs).toContain("/settings/notifications");
    expect(hrefs).not.toContain("/settings/tags");
    expect(hrefs).not.toContain("/settings/language");
    expect(hrefs).not.toContain("/settings/pip");
    expect(hrefs).not.toContain("/settings/telegram");
    expect(hrefs).not.toContain("/settings/legacy");
  });

  it("has a search field and a mobile collapse, not just a desktop sidebar", () => {
    const source = readFileSync("src/components/settings/settings-sidebar.tsx", "utf8");
    expect(source).toContain('type="search"');
    expect(source).toContain("collapsed");
    expect(source).toContain("Search");
    expect(source).toContain("remote");
  });

  it("keeps the technical names out of the labels", () => {
    const en = JSON.parse(readFileSync("src/i18n/messages/en.json", "utf8")) as {
      settings: { sidebar: Record<string, string> };
    };
    for (const value of Object.values(en.settings.sidebar)) {
      expect(value).not.toMatch(/^(mcp|api|cron|sqlite)$/i);
    }
  });
});
