import { describe, expect, it } from "vitest";
import { parseImportDateRobust } from "@/lib/import/normalize";

const months = [
  ["Jan", "01"],
  ["Feb", "02"],
  ["Mar", "03"],
  ["Apr", "04"],
  ["May", "05"],
  ["Jun", "06"],
  ["Jul", "07"],
  ["Aug", "08"],
  ["Sep", "09"],
  ["Oct", "10"],
  ["Nov", "11"],
  ["Dec", "12"],
] as const;

const hebrewMonths = [
  ["\u05d9\u05e0\u05d5\u05d0\u05e8", "01"],
  ["\u05e4\u05d1\u05e8\u05d5\u05d0\u05e8", "02"],
  ["\u05de\u05e8\u05e5", "03"],
  ["\u05de\u05e8\u05e1", "03"],
  ["\u05d0\u05e4\u05e8\u05d9\u05dc", "04"],
  ["\u05de\u05d0\u05d9", "05"],
  ["\u05d9\u05d5\u05e0\u05d9", "06"],
  ["\u05d9\u05d5\u05dc\u05d9", "07"],
  ["\u05d0\u05d5\u05d2\u05d5\u05e1\u05d8", "08"],
  ["\u05e1\u05e4\u05d8\u05de\u05d1\u05e8", "09"],
  ["\u05d0\u05d5\u05e7\u05d8\u05d5\u05d1\u05e8", "10"],
  ["\u05e0\u05d5\u05d1\u05de\u05d1\u05e8", "11"],
  ["\u05d3\u05e6\u05de\u05d1\u05e8", "12"],
] as const;

describe("every month name", () => {
  it.each(months)("parses English %s", (name, month) => {
    expect(parseImportDateRobust(`12 ${name} 2026`)).toBe(`2026-${month}-12`);
  });

  it.each(hebrewMonths)("parses Hebrew %s", (name, month) => {
    expect(parseImportDateRobust(`12 ${name} 2026`)).toBe(`2026-${month}-12`);
  });
});

describe("every relative word", () => {
  it.each([
    ["today", "2026-12-03"],
    ["\u05d4\u05d9\u05d5\u05dd", "2026-12-03"],
    ["yesterday", "2026-12-02"],
    ["\u05d0\u05ea\u05de\u05d5\u05dc", "2026-12-02"],
    ["tomorrow", "2026-12-04"],
    ["\u05de\u05d7\u05e8", "2026-12-04"],
  ])("parses %s", (word, expected) => {
    expect(parseImportDateRobust(word, { today: "2026-12-03" })).toBe(expected);
  });
});
