import { describe, expect, it } from "vitest";
import { appPreset, readAppCsv } from "@/lib/import/app-presets";

const read = (date: string, source: "ynab" | "actual" | "israeli-template") => {
  const csv = `Date,Payee,Amount\n${date},Coffee,-12`;
  return readAppCsv(csv, appPreset(source)!);
};

describe("app import date normalization", () => {
  it("accepts slash and dot year-first dates for ymd presets", () => {
    expect(read("2026/01/05", "actual").rows).toMatchObject([{ date: "2026-01-05" }]);
    expect(read("2026.01.05", "actual").rows).toMatchObject([{ date: "2026-01-05" }]);
    expect(read("26/01/05", "actual").rows).toMatchObject([{ date: "2026-01-05" }]);
    expect(read("2026-01-05T14:30:00Z", "actual").rows).toMatchObject([{ date: "2026-01-05" }]);
  });

  it("keeps dmy and mdy ordering", () => {
    expect(read("05/01/2026", "israeli-template").rows).toMatchObject([{ date: "2026-01-05" }]);
    expect(read("01/05/2026", "ynab").rows).toMatchObject([{ date: "2026-01-05" }]);
  });

  it("rejects impossible calendar dates instead of normalizing them", () => {
    expect(read("2026-02-30", "actual").rows).toEqual([]);
    expect(read("2026-02-30", "ynab").rows).toEqual([]);
    expect(read("2026/04/31", "actual").rows).toEqual([]);
    expect(read("2026-02-30T10:00:00Z", "actual").rows).toEqual([]);
  });

  it("parses both decimal conventions and accounting negatives", () => {
    const amount = (value: string) => {
      const csv = `Date,Payee,Amount\n2026-01-05,Coffee,${value}`;
      return readAppCsv(csv, appPreset("ynab")!).rows[0]?.amount;
    };
    expect(amount('"12,50"')).toBe(12.5);
    expect(amount('"1,234.50"')).toBe(1234.5);
    expect(amount('"1.234,56"')).toBe(1234.56);
    expect(amount('"(1,234.50)"')).toBe(-1234.5);
    expect(amount("-12.5")).toBe(-12.5);
    expect(amount("x")).toBeUndefined();
  });
});
