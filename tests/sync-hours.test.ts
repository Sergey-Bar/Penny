import { describe, it, expect, afterEach, vi } from "vitest";

import { getDb } from "@/server/db";
import { getAppSettings, updateAppSettings } from "@/server/db/queries/settings";
import { getNextRunAt } from "@/server/sync/next-run";

function workspaceId(): number {
  return (getDb().prepare("SELECT id FROM workspaces ORDER BY id LIMIT 1").get() as { id: number })
    .id;
}

afterEach(() => vi.useRealTimers());

describe("user-chosen sync hours (P-21)", () => {
  it("stores two chosen hours and rejects an invalid one", () => {
    const ws = workspaceId();
    updateAppSettings(ws, { autoSyncEnabled: true, autoSyncTime: "07:30", autoSyncTime2: "19:00" });
    const settings = getAppSettings(ws);
    expect(settings.autoSyncEnabled).toBe(true);
    expect(settings.autoSyncTime).toBe("07:30");
    expect(settings.autoSyncTime2).toBe("19:00");
    expect(() => updateAppSettings(ws, { autoSyncTime: "25:00" })).toThrow(/HH:MM/);
  });

  it("returns the earlier of the two upcoming slots", () => {
    const ws = workspaceId();
    updateAppSettings(ws, { autoSyncEnabled: true, autoSyncTime: "07:30", autoSyncTime2: "19:00" });
    // The scheduler uses Israel wall-clock hours; assert there so a UTC CI runner agrees.
    const israelHour = (iso: string) =>
      Number(
        new Intl.DateTimeFormat("en-GB", {
          timeZone: "Asia/Jerusalem",
          hour: "2-digit",
          hour12: false,
        }).format(new Date(iso)),
      );

    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 0, 1, 8, 0, 0));
    expect(israelHour(getNextRunAt()!)).toBe(19);

    vi.setSystemTime(new Date(2026, 0, 1, 20, 0, 0));
    expect(israelHour(getNextRunAt()!)).toBe(7);
  });

  it("returns null when auto-sync is off", () => {
    const ws = workspaceId();
    updateAppSettings(ws, { autoSyncEnabled: false });
    expect(getNextRunAt()).toBeNull();
    updateAppSettings(ws, { autoSyncEnabled: true });
  });
});
