import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

let format: typeof import("@/server/bot/format");
let settings: typeof import("@/server/db/queries/settings");

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-format-branches-"));
  const db = await import("@/server/db");
  const { runMigrations } = await import("@/server/db/migrate");
  runMigrations(db.getDb());
  format = await import("@/server/bot/format");
  settings = await import("@/server/db/queries/settings");
});

beforeEach(() => {
  settings.deleteGlobalSetting("language");
});

describe("bot format branches", () => {
  it("defaults to Hebrew and switches to English when the global language is en", () => {
    expect(format.botLocale()).toBe("he");
    settings.setGlobalSetting("language", "en");
    expect(format.botLocale()).toBe("en");
    settings.setGlobalSetting("language", "fr");
    expect(format.botLocale()).toBe("fr");
    settings.setGlobalSetting("language", "xx");
    expect(format.botLocale()).toBe("he");
  });

  it("formats money in both locales and hides it on request", () => {
    expect(format.botMoney(1234.6, true)).toBe(format.HIDDEN);
    expect(format.botMoney(1234.6, false, "en")).toBe("₪1,235");
    expect(format.botMoney(1234.6, false, "he")).toContain("1,235");
  });

  it("returns an unparseable date unchanged and formats valid dates per locale", () => {
    expect(format.botDate("not-a-date", "en")).toBe("not-a-date");
    expect(format.botDate("2026-01-02", "en")).toBe("Jan 2");
    expect(format.botDate("2026-01-02", "he")).not.toBe("Jan 2");
    expect(format.botDate("2026-01-02", "fr")).toBe("2 janv.");
    expect(format.botDate("2026-01-02", "ru")).toMatch(/^2 янв/);
  });

  it("escapes markup and picks the matching translation", () => {
    expect(format.esc(`<a href="x">&`)).toBe("&lt;a href=&quot;x&quot;&gt;&amp;");
    expect(format.txt("he", "שלום", "Hello")).toBe("שלום");
    expect(format.txt("en", "שלום", "Hello")).toBe("Hello");
    expect(format.txt("fr", "שלום", "Hello", "Bonjour")).toBe("Bonjour");
    expect(format.txt("fr", "שלום", "Hello")).toBe("Hello");
  });

  it("exposes labels for every document kind and status", () => {
    expect(format.KIND_LABEL.statement.en).toBe("Statement");
    expect(format.STATUS_LABEL.needs_review.he).toBe("לאישור");
  });
});
