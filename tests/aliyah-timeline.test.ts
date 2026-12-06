import { describe, expect, it } from "vitest";
import {
  addMonths,
  aliyahCreditPoints,
  aliyahTimeline,
  aliyahWindows,
} from "@/lib/aliyah-timeline";

describe("aliyah timeline", () => {
  it("adds months without rolling past the month end", () => {
    expect(addMonths("2024-01-31", 1)).toBe("2024-02-29");
    expect(addMonths("2024-02-29", 12)).toBe("2025-02-28");
    expect(addMonths("2024-01-15", 18)).toBe("2025-07-15");
  });

  it("has a credit-point window for every year and absorption rights with end dates", () => {
    const windows = aliyahWindows("2024-01-15");
    expect(windows.filter((window) => window.kind === "creditPoints")).toHaveLength(5);
    expect(windows.find((window) => window.id === "creditYear1")).toMatchObject({
      start: "2024-01-15",
      end: "2025-01-15",
      points: 1,
      year: 2026,
    });
    expect(windows.find((window) => window.id === "absorptionBasket")).toMatchObject({
      start: "2024-01-15",
      end: "2025-01-15",
    });
    for (const window of windows) {
      expect(window.source).toMatch(/^https:\/\//);
      expect(window.year).toBeGreaterThanOrEqual(2026);
    }
  });

  it("marks a mid-window date active and computes the right credit points", () => {
    const items = aliyahTimeline("2024-01-15", "2024-08-01");
    expect(items.find((item) => item.id === "creditYear1")?.status).toBe("active");
    expect(items.find((item) => item.id === "absorptionBasket")?.status).toBe("active");
    expect(items.find((item) => item.id === "rentAssistance")?.status).toBe("active");
    expect(
      aliyahTimeline("2024-01-15", "2024-05-01").find((item) => item.id === "rentAssistance")
        ?.status,
    ).toBe("upcoming");
    expect(items.find((item) => item.id === "purchaseTaxDiscount")?.status).toBe("active");
    expect(aliyahCreditPoints("2024-01-15", "2024-08-01")).toBe(1);
    expect(aliyahCreditPoints("2024-01-15", "2025-08-01")).toBe(3);
    expect(aliyahCreditPoints("2024-01-15", "2035-01-01")).toBe(0);
  });

  it("ends every window and handles a date before aliyah", () => {
    const before = aliyahTimeline("2024-01-15", "2023-12-01");
    expect(before.every((item) => item.status === "upcoming")).toBe(true);
    expect(before[0].monthsSinceAliyah).toBeLessThan(0);
    const after = aliyahTimeline("2024-01-15", "2035-01-01");
    expect(after.every((item) => item.status === "ended")).toBe(true);
    expect(after.find((item) => item.id === "creditYear1")?.lastDay).toBe("2025-01-14");
  });
});
