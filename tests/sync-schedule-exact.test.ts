import { describe, expect, it } from "vitest";
import {
  RETRY_DELAYS_MS,
  dueRun,
  lastSlotMs,
  msUntilNextSlot,
  withDeadline,
} from "@/lib/sync-schedule";

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

describe("schedule constants and Israel wall clock", () => {
  it("retries after exactly 15 minutes, 1 hour and 4 hours", () => {
    expect(RETRY_DELAYS_MS).toEqual([15 * MIN, HOUR, 4 * HOUR]);
  });

  it("handles winter, summer and a month/year boundary", () => {
    // Winter: UTC+2. Summer: UTC+3.
    expect(msUntilNextSlot("06:00", new Date(Date.UTC(2026, 11, 31, 18, 0)))).toBe(10 * HOUR);
    expect(msUntilNextSlot("06:00", new Date(Date.UTC(2026, 6, 1, 0, 0)))).toBe(3 * HOUR);
    expect(msUntilNextSlot("00:00", new Date(Date.UTC(2026, 11, 31, 20, 0)))).toBe(2 * HOUR);
    expect(lastSlotMs("06:00", new Date(Date.UTC(2026, 6, 1, 4, 0)))).toBe(
      Date.UTC(2026, 6, 1, 3, 0),
    );
  });

  it("treats the slot itself as already passed", () => {
    const atSlot = new Date(Date.UTC(2026, 10, 23, 4, 0)); // 06:00 IST
    expect(msUntilNextSlot("06:00", atSlot)).toBe(DAY);
    expect(msUntilNextSlot("06:00", new Date(atSlot.getTime() + 1000))).toBe(DAY - 1000);
  });
});

describe("dueRun exact boundaries", () => {
  const time = "06:00";
  const slot = (now: Date) => lastSlotMs(time, now);

  it("runs when the last attempt is older than slot minus one hour", () => {
    const now = new Date(Date.UTC(2026, 10, 23, 10, 0)); // 12:00 IST
    const boundary = slot(now) - HOUR;
    expect(
      dueRun(time, { lastAttemptMs: boundary - 1, retryPending: false, retries: 0 }, now),
    ).toBe("full");
    expect(dueRun(time, { lastAttemptMs: boundary, retryPending: false, retries: 0 }, now)).toBe(
      null,
    );
  });

  it("retries only when pending and under the retry cap, at the exact delay", () => {
    const now = new Date(Date.UTC(2026, 10, 23, 10, 0));
    const last = slot(now) + MIN;
    expect(dueRun(time, { lastAttemptMs: last, retryPending: false, retries: 0 }, now)).toBeNull();
    expect(dueRun(time, { lastAttemptMs: last, retryPending: true, retries: 3 }, now)).toBeNull();
    for (const [retries, delay] of RETRY_DELAYS_MS.entries()) {
      const at = new Date(last + delay);
      expect(dueRun(time, { lastAttemptMs: last, retryPending: true, retries }, at)).toBe("retry");
      expect(
        dueRun(
          time,
          { lastAttemptMs: last, retryPending: true, retries },
          new Date(at.getTime() - 1),
        ),
      ).toBeNull();
    }
  });
});

describe("withDeadline exact behavior", () => {
  it("resolves the work before the deadline", async () => {
    await expect(withDeadline(Promise.resolve(7), 50, () => 0)).resolves.toBe(7);
  });

  it("uses the fallback after the deadline", async () => {
    await expect(withDeadline(new Promise<number>(() => {}), 5, () => 9)).resolves.toBe(9);
  });

  it("rejects with the original error", async () => {
    await expect(withDeadline(Promise.reject(new Error("boom")), 50, () => 0)).rejects.toThrow(
      "boom",
    );
  });
});
