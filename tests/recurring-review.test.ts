import { describe, expect, it } from "vitest";
import {
  applyRecurringReview,
  RECURRING_REVIEW_DAYS,
  recurringReviewKey,
} from "@/lib/recurring-review";

const series = (merchant: string) => ({ merchant });

describe("recurring review", () => {
  it("uses a stable merchant key", () => {
    expect(recurringReviewKey("  Netflix ")).toBe("recurring:netflix");
    expect(recurringReviewKey("  Netflix   IL ")).toBe("recurring:netflix il");
  });

  it("hides a series the household marked as not a subscription", () => {
    const states = new Map([
      [recurringReviewKey("Netflix"), { status: "dismissed" as const, snoozedUntil: null }],
    ]);
    expect(
      applyRecurringReview([series("Netflix"), series("Spotify")], states, "2026-12-10"),
    ).toEqual([series("Spotify")]);
  });

  it("keeps a reviewed series and shows the next review date", () => {
    const states = new Map([
      [recurringReviewKey("Netflix"), { status: "snoozed" as const, snoozedUntil: "2027-03-10" }],
    ]);
    expect(applyRecurringReview([series("Netflix")], states, "2026-12-10")).toEqual([
      { ...series("Netflix"), reviewAfter: "2027-03-10" },
    ]);
  });

  it("does not hide a series after a snooze expires", () => {
    const states = new Map([
      [recurringReviewKey("Netflix"), { status: "snoozed" as const, snoozedUntil: "2026-12-01" }],
    ]);
    expect(applyRecurringReview([series("Netflix")], states, "2026-12-10")).toEqual([
      { ...series("Netflix"), reviewAfter: "2026-12-01" },
    ]);
  });

  it("uses a three-month review window", () => {
    expect(RECURRING_REVIEW_DAYS).toBe(90);
  });
});
