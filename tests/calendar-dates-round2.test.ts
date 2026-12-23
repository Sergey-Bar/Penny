import { describe, expect, it } from "vitest";
import { parseHousehold } from "../packages/core/src/household";
import { parseWellbeingHistory } from "../packages/core/src/wellbeing";
import { parseAssetInput } from "@/lib/asset-input";
import { parseJournal } from "@/lib/decision-journal";
import { parsePet } from "@/lib/pet";
import { parseTrackers } from "@/lib/trackers";
import { parseVentures } from "@/lib/ventures";

describe("calendar date validation round two", () => {
  it("filters impossible dates from trackers, ventures, journal, pet and wellbeing", () => {
    expect(
      parseTrackers([
        {
          id: "t",
          name: "Food",
          categoryIds: [1],
          from: "2026-02-30",
          to: "2026-03-01",
          limit: 100,
        },
        {
          id: "ok",
          name: "Food",
          categoryIds: [1],
          from: "2026-02-28",
          to: "2026-03-01",
          limit: 100,
        },
      ]).map((tracker) => tracker.id),
    ).toEqual(["ok"]);
    expect(
      parseVentures([
        {
          id: "bad",
          name: "Deal",
          platform: "P",
          principal: 1,
          entryFee: 0,
          proceeds: 0,
          date: "2026-02-30",
          status: "outstanding",
        },
        {
          id: "ok",
          name: "Deal",
          platform: "P",
          principal: 1,
          entryFee: 0,
          proceeds: 0,
          date: "2026-02-28",
          status: "outstanding",
        },
      ]).map((venture) => venture.id),
    ).toEqual(["ok"]);
    expect(
      parseJournal([
        {
          id: "bad",
          title: "Move",
          choice: "Rent",
          reviewOn: "2026-02-30",
        },
        {
          id: "ok",
          title: "Move",
          choice: "Rent",
          reviewOn: "2026-02-28",
        },
      ]).map((entry) => entry.id),
    ).toEqual(["ok"]);
    expect(
      parsePet({ snooze: { "rent:2026-02": "2026-02-30", "rent:ok": "2026-02-28" } }).snooze,
    ).toEqual({
      "rent:ok": "2026-02-28",
    });
    expect(
      parseWellbeingHistory([
        { date: "2026-02-30", score: 50 },
        { date: "2026-02-28", score: 50 },
      ]).map((entry) => entry.date),
    ).toEqual(["2026-02-28"]);
    expect(() =>
      parseHousehold({ events: [{ id: "e", type: "homePurchase", date: "2026-02-30" }] }),
    ).toThrow(/invalid date/);
  });

  it("rejects impossible expiry dates and boolean amounts on assets", () => {
    expect(
      parseAssetInput({
        name: "Gift card",
        type: "cash",
        manualValue: 100,
        expiresOn: "2026-02-30",
      }),
    ).toMatch(/YYYY-MM-DD/);
    expect(parseAssetInput({ name: "Cash", type: "cash", manualValue: true })).toMatch(/number/);
    expect(parseAssetInput({ name: "Cash", type: "cash", manualValue: " " })).toMatch(/number/);
    expect(parseAssetInput({ name: "Cash", type: "cash", manualValue: "50" })).toMatchObject({
      manualValue: 50,
    });
  });
});
