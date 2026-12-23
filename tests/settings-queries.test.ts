import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { EMPTY_HOUSEHOLD } from "@/lib/household";

// L3: app settings are a key/value store with validation in front of it. These tests read the
// defaults, overwrite each field, and prove invalid input is rejected without partially saving a
// value. The UI depends on both the fallbacks and the transaction-like all-or-nothing behaviour.
process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-settings-queries-"));

let s: typeof import("@/server/db/queries/settings");
let ws = 0;
let profileId = 0;

beforeAll(async () => {
  (await import("@/server/db")).getDb();
  s = await import("@/server/db/queries/settings");
  const { createWorkspace } = await import("@/server/db/queries/workspaces");
  const { createProfile } = await import("@/server/db/queries/profiles");
  ws = createWorkspace("Settings").id;
  profileId = createProfile("Profile one").id;
});

describe("settings defaults and readers", () => {
  it("returns the documented defaults for a fresh workspace", () => {
    const settings = s.getAppSettings(ws);
    expect(settings).toMatchObject({
      monthsToSync: 3,
      aiProvider: "none",
      ollamaUrl: "http://localhost:11434",
      ollamaModel: "llama3.2:3b",
      showBrowser: false,
      paydayDay: 1,
      monthlyTarget: null,
      autoSyncEnabled: true,
      autoSyncTime: "06:00",
      billReminderDays: 2,
      notifyQuietEnabled: false,
      notifyQuietStart: "22:00",
      notifyQuietEnd: "07:00",
      notifyTelegram: true,
      notifyDigest: true,
      notifyDesktop: true,
      categorizationMode: "hybrid",
      language: "he",
      household: EMPTY_HOUSEHOLD,
    });
  });

  it("falls back from malformed stored values instead of surfacing them", () => {
    s.setGlobalSetting("auto_sync_time", "25:99");
    s.setGlobalSetting("language", "de");
    s.setWorkspaceSetting(ws, "monthly_target", "not-a-number");
    s.setWorkspaceSetting(ws, "notify_quiet_start", "9:5");
    s.setWorkspaceSetting(ws, "notify_quiet_end", "tomorrow");
    s.setWorkspaceSetting(ws, "household", "{not json");

    const settings = s.getAppSettings(ws);
    expect(settings.autoSyncTime).toBe("06:00");
    expect(settings.language).toBe("he");
    expect(settings.monthlyTarget).toBeNull();
    expect(settings.notifyQuietStart).toBe("22:00");
    expect(settings.notifyQuietEnd).toBe("07:00");
    expect(settings.household).toEqual(EMPTY_HOUSEHOLD);
  });

  it("reads valid stored values, including a parsed household", () => {
    s.setGlobalSetting("ai_provider", "ollama");
    s.setGlobalSetting("ai_ollama_url", "http://host:11434");
    s.setGlobalSetting("ai_ollama_model", "qwen");
    s.setGlobalSetting("auto_sync_enabled", "false");
    s.setGlobalSetting("auto_sync_time", "07:30");
    s.setGlobalSetting("language", "en");
    s.setWorkspaceSetting(ws, "months_to_sync", "6");
    s.setWorkspaceSetting(ws, "scraper_show_browser", "true");
    s.setWorkspaceSetting(ws, "payday_day", "10");
    s.setWorkspaceSetting(ws, "monthly_target", "2500");
    s.setWorkspaceSetting(ws, "notify_quiet_enabled", "true");
    s.setWorkspaceSetting(ws, "notify_quiet_start", "23:15");
    s.setWorkspaceSetting(ws, "notify_quiet_end", "06:45");
    s.setWorkspaceSetting(ws, "notify_telegram", "false");
    s.setWorkspaceSetting(ws, "notify_digest", "false");
    s.setWorkspaceSetting(ws, "notify_desktop", "false");
    s.setWorkspaceSetting(
      ws,
      "household",
      JSON.stringify({
        incomeShape: "salaried",
        moneyStyle: "joint",
        members: [{ id: "m1", name: "Dana", role: "me", birthYear: 1990 }],
        events: [],
      }),
    );

    const settings = s.getAppSettings(ws);
    expect(settings).toMatchObject({
      monthsToSync: 6,
      aiProvider: "ollama",
      ollamaUrl: "http://host:11434",
      ollamaModel: "qwen",
      showBrowser: true,
      paydayDay: 10,
      monthlyTarget: 2500,
      autoSyncEnabled: false,
      autoSyncTime: "07:30",
      notifyQuietEnabled: true,
      notifyQuietStart: "23:15",
      notifyQuietEnd: "06:45",
      notifyTelegram: false,
      notifyDigest: false,
      notifyDesktop: false,
      language: "en",
    });
    expect(settings.household).toMatchObject({
      incomeShape: "salaried",
      moneyStyle: "joint",
    });
  });

  it("clamps bill reminder days to 0-14 and ignores invalid numbers", () => {
    s.setWorkspaceSetting(ws, "bill_reminder_days", "0");
    expect(s.getBillReminderDays(ws)).toBe(0);
    s.setWorkspaceSetting(ws, "bill_reminder_days", "14");
    expect(s.getBillReminderDays(ws)).toBe(14);
    s.setWorkspaceSetting(ws, "bill_reminder_days", "-1");
    expect(s.getBillReminderDays(ws)).toBe(2);
    s.setWorkspaceSetting(ws, "bill_reminder_days", "15");
    expect(s.getBillReminderDays(ws)).toBe(2);
    s.setWorkspaceSetting(ws, "bill_reminder_days", "2.5");
    expect(s.getBillReminderDays(ws)).toBe(2);
  });

  it("uses a profile name, or migrates the legacy display name on the Default workspace", async () => {
    expect(s.getAppSettings(ws, "Chosen profile").displayName).toBe("Chosen profile");
    expect(s.getAppSettings(ws, "Default").displayName).toBe("Settings");

    s.setGlobalSetting("display_name", "Legacy name");
    expect(s.getAppSettings(999_999).displayName).toBe("Legacy name");

    const migrated = s.getAppSettings(1);
    expect(migrated.displayName).toBe("Legacy name");
    expect((await import("@/server/db/queries/workspaces")).getWorkspace(1)?.name).toBe(
      "Legacy name",
    );
  });
});

describe("settings updates", () => {
  it("updates every supported field and returns the stored result", () => {
    const updated = s.updateAppSettings(ws, {
      monthsToSync: 24,
      aiProvider: "openai",
      ollamaUrl: "http://localhost:11434/api/tags",
      ollamaModel: "gpt-oss",
      showBrowser: true,
      billReminderDays: 14,
      notifyQuietEnabled: true,
      notifyQuietStart: "21:30",
      notifyQuietEnd: "07:15",
      notifyTelegram: false,
      notifyDigest: false,
      notifyDesktop: false,
      paydayDay: 31.6,
      monthlyTarget: 1234.6,
      autoSyncEnabled: false,
      autoSyncTime: "05:45",
      categorizationMode: "review",
      language: "en",
    });

    expect(updated).toMatchObject({
      monthsToSync: 24,
      aiProvider: "openai",
      ollamaUrl: "http://localhost:11434",
      ollamaModel: "gpt-oss",
      showBrowser: true,
      billReminderDays: 14,
      notifyQuietEnabled: true,
      notifyQuietStart: "21:30",
      notifyQuietEnd: "07:15",
      notifyTelegram: false,
      notifyDigest: false,
      notifyDesktop: false,
      paydayDay: 28,
      monthlyTarget: 1235,
      autoSyncEnabled: false,
      autoSyncTime: "05:45",
      categorizationMode: "review",
      language: "en",
    });
  });

  it("rejects invalid values and leaves the previous setting in place", () => {
    s.setWorkspaceSetting(ws, "months_to_sync", "6");
    expect(() => s.updateAppSettings(ws, { monthsToSync: 0 })).toThrow("1-36");
    expect(() => s.updateAppSettings(ws, { monthsToSync: 37 })).toThrow("1-36");
    expect(() => s.updateAppSettings(ws, { monthsToSync: 2.5 })).toThrow("1-36");
    expect(s.getWorkspaceSetting(ws, "months_to_sync")).toBe("6");

    expect(() => s.updateAppSettings(ws, { ollamaUrl: "ftp://example.com" })).toThrow();
    expect(() => s.updateAppSettings(ws, { billReminderDays: -1 })).toThrow("0-14");
    expect(() => s.updateAppSettings(ws, { billReminderDays: 15 })).toThrow("0-14");
    expect(() =>
      s.updateAppSettings(ws, {
        categorizationMode: "sometimes" as unknown as "auto",
      }),
    ).toThrow("hybrid, review or auto");
    expect(() => s.updateAppSettings(ws, { notifyQuietStart: "9:00" })).toThrow("HH:MM");
    expect(() => s.updateAppSettings(ws, { notifyQuietEnd: "24:00" })).toThrow("HH:MM");
    expect(() => s.updateAppSettings(ws, { paydayDay: Number.NaN })).toThrow("1-28");
    expect(() => s.updateAppSettings(ws, { monthlyTarget: "10" as unknown as number })).toThrow(
      "positive number",
    );
    expect(() => s.updateAppSettings(ws, { monthlyTarget: Number.NaN })).toThrow("positive number");
    expect(() => s.updateAppSettings(ws, { autoSyncTime: "6:00" })).toThrow("HH:MM");
    expect(() => s.updateAppSettings(ws, { language: "de" as unknown as "en" })).toThrow(
      "'en', 'he', 'ru' or 'fr'",
    );
  });

  it("stores an optional second daily sync time and clears it with an empty value", () => {
    expect(s.updateAppSettings(ws, { autoSyncTime2: "18:00" }).autoSyncTime2).toBe("18:00");
    expect(() => s.updateAppSettings(ws, { autoSyncTime2: "25:00" })).toThrow("HH:MM");
    expect(s.updateAppSettings(ws, { autoSyncTime2: "" }).autoSyncTime2).toBe("");
  });

  it("toggles every boolean setting in both directions", () => {
    const off = s.updateAppSettings(ws, {
      showBrowser: false,
      notifyQuietEnabled: false,
      notifyTelegram: true,
      notifyDigest: true,
      notifyDesktop: true,
      autoSyncEnabled: true,
    });
    expect(off).toMatchObject({
      showBrowser: false,
      notifyQuietEnabled: false,
      notifyTelegram: true,
      notifyDigest: true,
      notifyDesktop: true,
      autoSyncEnabled: true,
    });

    const on = s.updateAppSettings(ws, {
      showBrowser: true,
      notifyQuietEnabled: true,
      notifyTelegram: false,
      notifyDigest: false,
      notifyDesktop: false,
      autoSyncEnabled: false,
    });
    expect(on).toMatchObject({
      showBrowser: true,
      notifyQuietEnabled: true,
      notifyTelegram: false,
      notifyDigest: false,
      notifyDesktop: false,
      autoSyncEnabled: false,
    });
  });

  it("clears the monthly target for null or zero", () => {
    s.updateAppSettings(ws, { monthlyTarget: 500 });
    expect(s.getWorkspaceSetting(ws, "monthly_target")).toBe("500");
    s.updateAppSettings(ws, { monthlyTarget: null });
    expect(s.getWorkspaceSetting(ws, "monthly_target")).toBeNull();
    s.updateAppSettings(ws, { monthlyTarget: 500 });
    s.updateAppSettings(ws, { monthlyTarget: 0 });
    expect(s.getWorkspaceSetting(ws, "monthly_target")).toBeNull();
  });

  it("writes the display name to a profile when one is supplied, otherwise to the workspace", () => {
    const withProfile = s.updateAppSettings(
      ws,
      { displayName: "  Dana  " },
      {
        id: profileId,
        name: "Profile one",
      },
    );
    expect(withProfile.displayName).toBe("Dana");
    expect(s.getAppSettings(ws, "Dana").displayName).toBe("Dana");

    const withWorkspace = s.updateAppSettings(ws, { displayName: "  Household  " });
    expect(withWorkspace.displayName).toBe("Household");
  });

  it("stores a parsed household and ignores a blank display name", () => {
    const updated = s.updateAppSettings(ws, {
      household: {
        ...EMPTY_HOUSEHOLD,
        incomeShape: "freelancer",
        moneyStyle: "separate",
        members: [],
        events: [],
      },
      displayName: "   ",
    });
    expect(updated.household).toMatchObject({
      incomeShape: "freelancer",
      moneyStyle: "separate",
    });
  });

  it("defaults benefit matching on and stores the off switch", () => {
    expect(s.getAppSettings(ws).benefitPersonalization).toBe(true);
    s.updateAppSettings(ws, { benefitPersonalization: false });
    expect(s.getWorkspaceSetting(ws, "benefit_personalization")).toBe("false");
    expect(s.getAppSettings(ws).benefitPersonalization).toBe(false);
    s.updateAppSettings(ws, { benefitPersonalization: true });
    expect(s.getAppSettings(ws).benefitPersonalization).toBe(true);
  });
});
