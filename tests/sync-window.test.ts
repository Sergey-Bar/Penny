import { describe, it, expect } from "vitest";

import { getDb } from "@/server/db";
import { getAppSettings, updateAppSettings } from "@/server/db/queries/settings";
import { syncStartDate } from "@/server/sync/window";

function workspaceId(): number {
  return (getDb().prepare("SELECT id FROM workspaces ORDER BY id LIMIT 1").get() as { id: number })
    .id;
}

describe("sync window (P-26)", () => {
  it("subtracts whole months from the chosen window", () => {
    const now = new Date(2026, 1, 15, 12);
    const start = syncStartDate(24, now);
    expect([start.getFullYear(), start.getMonth(), start.getDate()]).toEqual([2024, 1, 15]);
  });

  it("clamps to 1–36 months so a bad row cannot request a decade", () => {
    const now = new Date(2026, 1, 15, 12);
    expect(syncStartDate(0, now).getMonth()).toBe(0);
    expect(syncStartDate(99, now).getFullYear()).toBe(2023);
  });

  it("stores two years and rejects an out-of-range value", () => {
    const ws = workspaceId();
    updateAppSettings(ws, { monthsToSync: 24 });
    expect(getAppSettings(ws).monthsToSync).toBe(24);
    expect(() => updateAppSettings(ws, { monthsToSync: 37 })).toThrow(/1-36/);
    updateAppSettings(ws, { monthsToSync: 3 });
  });
});
