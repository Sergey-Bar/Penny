import { describe, expect, it } from "vitest";
import { isDateToken, parseImportDateRobust, splitDate } from "@/lib/import/normalize";

const today = "2026-12-03";

describe("ISO dates and time suffixes", () => {
  it.each([
    ["2024-03-12", "2024-03-12"],
    ["2024/03/12", "2024-03-12"],
    ["2024.03.12", "2024-03-12"],
    ["2024-3-2", "2024-03-02"],
    ["2024/3/2", "2024-03-02"],
    ["2024.3.2", "2024-03-02"],
    ["2024-03-12 extra", "2024-03-12"],
    ["2024-03-12x", "2024-03-12"],
  ])("parses %s", (value, expected) => {
    expect(parseImportDateRobust(value)).toBe(expected);
  });

  it.each([
    "12 Mar 2024T14:35",
    "12 Mar 2024T14:35:59",
    "12 Mar 2024T14:35:59.123",
    "12 Mar 2024T14:35:59.123Z",
    "12 Mar 2024T14:35:59.123+02:00",
    "12 Mar 2024T14:35:59.123+0200",
    "12 Mar 2024T14:35-05:30",
    "12 Mar 2024T14:35-0530",
    "12 Mar 2024T1:05",
    "12 Mar 2024T14:05:09.1Z",
    "12 Mar 2024T 14:35",
    "12 Mar 2024  T 14:35",
    "12 Mar 2024  14:35",
  ])("strips every legal time suffix from %s", (value) => {
    expect(parseImportDateRobust(value)).toBe("2024-03-12");
  });

  it.each([
    "12 Mar 2024T14",
    "12 Mar 2024T14:5",
    "12 Mar 2024T14:35:5",
    "12 Mar 2024T14:35:59.",
    "12 Mar 2024T14:35:59+2:00",
    "12 Mar 2024T14:35:59+02:0",
    "12 Mar 2024T14:35Zx",
    "12 Mar 2024T14:35:59.12.3",
    "12 Mar 2024T14123",
  ])("does not treat a malformed time as a suffix: %s", (value) => {
    expect(parseImportDateRobust(value)).toBeNull();
  });

  it("rejects an ISO-shaped date with a word directly after it", () => {
    expect(parseImportDateRobust("2024/03/12x")).toBeNull();
    expect(parseImportDateRobust("2024.03.1x")).toBeNull();
    expect(parseImportDateRobust("2024-0312")).toBeNull();
  });
});

describe("named months", () => {
  it.each([
    ["12 Jan 2024", "2024-01-12"],
    ["12-Feb-2024", "2024-02-12"],
    ["12/Mar/2024", "2024-03-12"],
    ["12.Apr.2024", "2024-04-12"],
    ["1 May 24", "2024-05-01"],
    ["01-Jun-24", "2024-06-01"],
    ["1/Jul/2024", "2024-07-01"],
    ["1.Aug.2024", "2024-08-01"],
    ["1 Sep 2024", "2024-09-01"],
    ["1-Oct-2024", "2024-10-01"],
    ["1/Nov/2024", "2024-11-01"],
    ["1.Dec.2024", "2024-12-01"],
    ["12 מרץ 2024", "2024-03-12"],
    ["12-מרס-2024", "2024-03-12"],
    ["12/ינואר/2024", "2024-01-12"],
  ])("parses %s", (value, expected) => {
    expect(parseImportDateRobust(value)).toBe(expected);
  });

  it.each([
    "12 Mar",
    "12 March 2024",
    "12 Mar 20245",
    "12 Mar 202",
    "12 Mar 202X",
    "12Mar 2024",
    "12 Mar2024",
    "12 Mar 2024x",
  ])("rejects a malformed named date: %s", (value) => {
    expect(parseImportDateRobust(value)).toBeNull();
  });
});

describe("numeric dates and order", () => {
  it.each([
    ["03/12/2024", undefined, "2024-12-03"],
    ["03/12/2024", "dmy", "2024-12-03"],
    ["03/12/2024", "mdy", "2024-03-12"],
    ["03/12/2024", "ymd", "2024-12-03"],
    ["2024/12/03", "ymd", "2024-12-03"],
    ["12.03.2024", "dmy", "2024-03-12"],
    ["12-03-2024", "dmy", "2024-03-12"],
    ["12/03/24", "dmy", "2024-03-12"],
    ["12/03/00", "dmy", "2000-03-12"],
    ["12/03/99", "dmy", "2099-03-12"],
    ["13/02/2024", "mdy", "2024-02-13"],
    ["12/13/2024", "dmy", "2024-12-13"],
    ["12/13/2024", "mdy", "2024-12-13"],
    ["12/03/2024 extra", "dmy", "2024-03-12"],
  ] as const)("parses %s as %s with order %s", (value, order, expected) => {
    expect(parseImportDateRobust(value, { order })).toBe(expected);
  });

  it.each([
    "13/13/2024",
    "31/02/2024",
    "12/03/202",
    "12/03/20245",
    "12/03/2024x",
    "123/04/2024",
    "12/345/2024",
    "12/032024",
    "1/2/3",
  ])("rejects a malformed numeric date: %s", (value) => {
    expect(parseImportDateRobust(value)).toBeNull();
  });

  it("uses ymd strictly and falls back to month-first only in dmy mode", () => {
    expect(parseImportDateRobust("12/13/2024", { order: "ymd" })).toBeNull();
  });
});

describe("short dates", () => {
  it("accepts exactly today + 14 and rolls anything later back a year", () => {
    expect(parseImportDateRobust("17/12", { today })).toBe("2026-12-17");
    expect(parseImportDateRobust("18/12", { today })).toBe("2025-12-18");
    expect(parseImportDateRobust("03/12", { order: "mdy", today })).toBe("2026-03-12");
    expect(parseImportDateRobust("12/03", { order: "mdy", today })).toBe("2026-12-03");
  });

  it("rejects an impossible short date and a malformed shape", () => {
    expect(parseImportDateRobust("31/02", { today })).toBeNull();
    expect(parseImportDateRobust("12/345", { today })).toBeNull();
    expect(parseImportDateRobust("123/04", { today })).toBeNull();
    expect(parseImportDateRobust("12/03/", { today })).toBeNull();
  });
});

describe("Excel serials", () => {
  it("bounds the 1900 system at both ends", () => {
    expect(parseImportDateRobust("00002")).toBe("1900-01-01");
    expect(parseImportDateRobust("00001")).toBeNull();
    expect(parseImportDateRobust("73415")).toBe("2100-12-31");
    expect(parseImportDateRobust("73416")).toBeNull();
    expect(parseImportDateRobust("80001")).toBeNull();
    expect(parseImportDateRobust("99999")).toBeNull();
    expect(parseImportDateRobust("999999")).toBeNull();
  });

  it("floors a fractional serial and accepts every integer length only in 1904 mode", () => {
    expect(parseImportDateRobust("45292.75")).toBe("2024-01-01");
    expect(parseImportDateRobust("45292.75", { serial1904: true })).toBe("2028-01-02");
    expect(parseImportDateRobust("0")).toBeNull();
    expect(parseImportDateRobust("0", { serial1904: true })).toBe("1904-01-01");
    expect(parseImportDateRobust("1", { serial1904: true })).toBe("1904-01-02");
    expect(parseImportDateRobust("1")).toBeNull();
    expect(parseImportDateRobust("1234.5")).toBeNull();
    expect(parseImportDateRobust("12345.")).toBeNull();
    expect(parseImportDateRobust(".5", { serial1904: true })).toBeNull();
    expect(parseImportDateRobust("123456")).toBeNull();
    expect(parseImportDateRobust("12345.6.7")).toBeNull();
  });
});

describe("relative words and empty input", () => {
  it.each([
    ["today", "2026-12-03"],
    ["היום", "2026-12-03"],
    ["yesterday", "2026-12-02"],
    ["אתמול", "2026-12-02"],
    ["tomorrow", "2026-12-04"],
    ["מחר", "2026-12-04"],
  ])("parses %s", (word, expected) => {
    expect(parseImportDateRobust(word, { today })).toBe(expected);
  });

  it("rejects empty input and unknown words", () => {
    expect(parseImportDateRobust("")).toBeNull();
    expect(parseImportDateRobust("   ")).toBeNull();
    expect(parseImportDateRobust(null)).toBeNull();
    expect(parseImportDateRobust(undefined)).toBeNull();
    expect(parseImportDateRobust("someday", { today })).toBeNull();
  });
});

describe("date-shape helpers", () => {
  it("splits digit parts and refuses anything else", () => {
    expect(splitDate("2026-03-12", "-")).toEqual(["2026", "03", "12"]);
    expect(splitDate("12/03", "/")).toEqual(["12", "03"]);
    expect(splitDate("12.03", ".")).toEqual(["12", "03"]);
    expect(splitDate("12--03", "-")).toBeNull();
    expect(splitDate("12-", "-")).toBeNull();
    expect(splitDate("-12", "-")).toBeNull();
    expect(splitDate("12x-03", "-")).toBeNull();
  });

  it("knows every short and compact date token shape", () => {
    for (const value of ["2026-03-12", "2026-03", "12/03", "1.2", "1-2-3", "2026/3/1", "20260312"])
      expect(isDateToken(value), value).toBe(true);
    for (const value of [
      "12345-1",
      "12/345",
      "1/2/12345",
      "12345/2/3",
      "1/234/3",
      "12--03",
      "abc",
      "1/2/3/4",
      "1/",
      "2026-03-12x",
      "202603121",
      "",
    ])
      expect(isDateToken(value), value).toBe(false);
  });
});
