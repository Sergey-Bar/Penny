import { describe, expect, it } from "vitest";
import { isCalendarDate } from "@/lib/dates";
import { addMonths, aliyahWindows } from "@/lib/aliyah-timeline";
import { cardMonthTotals } from "@/lib/card-month";
import { parseHoldingEvent } from "@/lib/corporate-actions";
import { parseEquityGrant } from "@/lib/equity";
import { parseHarHaBituachJson } from "@/lib/har-habituach";
import { parseTradeInput } from "@/lib/holding-trades";
import { parseKids } from "@/lib/kids";
import { parsePersonLoanInput } from "@/lib/person-loans";
import { parseExtractedRows } from "@/lib/text-import";
import { parseTrip } from "@/lib/trip";

describe("calendar date validation", () => {
  it("accepts only real calendar days", () => {
    expect(isCalendarDate("2026-02-28")).toBe(true);
    expect(isCalendarDate("2024-02-29")).toBe(true);
    expect(isCalendarDate("2026-02-30")).toBe(false);
    expect(isCalendarDate("2026-13-01")).toBe(false);
    expect(isCalendarDate("2026-2-1")).toBe(false);
  });

  it("rejects normalized dates in user-entered records", () => {
    expect(typeof parseTradeInput({ date: "2026-02-30", kind: "buy", quantity: 1, price: 1 })).toBe(
      "string",
    );
    expect(parseHoldingEvent({ date: "2026-02-30", kind: "split", quantity: 2 })).toContain("date");
    expect(
      typeof parseEquityGrant({
        kind: "rsu",
        company: "Acme",
        grantDate: "2026-02-30",
        totalUnits: 10,
        vestingMonths: 12,
      }),
    ).toBe("string");
    expect(
      parsePersonLoanInput({
        person: "Dana",
        direction: "lent",
        principal: 100,
        startDate: "2026-02-30",
      }),
    ).toContain("startDate");
    expect(parseTrip({ start: "2026-02-30", end: "2026-03-05", travelers: 2 })).toBeNull();
    expect(
      parseKids([
        {
          memberId: "a",
          otherHomeCosts: [
            { date: "2026-02-30", amount: 50 },
            { date: "2026-02-03", amount: 120 },
          ],
        },
      ])[0].otherHomeCosts,
    ).toEqual([{ date: "2026-02-03", amount: 120, category: null }]);
    expect(
      parseExtractedRows(
        '[{"date":"2026-02-30","description":"bad","amount":5,"kind":"expense"},{"date":"2026-03-01","description":"ok","amount":7,"kind":"expense"}]',
      ),
    ).toEqual([{ date: "2026-03-01", description: "ok", amount: 7, kind: "expense" }]);
    expect(
      parseHarHaBituachJson([
        {
          insurer: "Harel",
          type: "car",
          policy_number: "12345",
          premium: "100",
          start_date: "2026-02-30",
        },
      ]),
    ).toMatchObject([{ startDate: null }]);
  });

  it("rejects invalid dates in derived schedules and imports", () => {
    expect(() => addMonths("2026-02-30", 1)).toThrow("invalid date");
    expect(() => aliyahWindows("2026-02-30")).toThrow("invalid date");
    expect(
      cardMonthTotals(
        [
          { date: "2026-02-30", amount: 100 },
          { date: "2026-03-01", amount: 50 },
        ],
        { chargeDay: 10, postingDays: 0 },
      ),
    ).toEqual([{ month: "2026-03", total: 50, count: 1 }]);
  });
});
