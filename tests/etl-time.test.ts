import { describe, expect, it } from "vitest";
import { canonicalIsraelTimestamp, israelWallTimeToIso } from "../packages/db/src/etl/time";

describe("Israel wall-time conversion", () => {
  it("applies standard time in December", () => {
    expect(israelWallTimeToIso("2026-12-13T05:55:00")).toBe("2026-12-13T03:55:00.000Z");
  });

  it("applies daylight time in July", () => {
    expect(israelWallTimeToIso("2026-07-01T12:00:00")).toBe("2026-07-01T09:00:00.000Z");
  });

  it("keeps a zoned value out of the wall-time path", () => {
    expect(israelWallTimeToIso("2026-12-13T05:55:00Z")).toBeNull();
    expect(israelWallTimeToIso("2026-12-13T05:55:00+02:00")).toBeNull();
  });

  it("canonicalises source and target timestamps to the same instant", () => {
    expect(canonicalIsraelTimestamp("2026-12-13T05:55:00")).toBe(
      canonicalIsraelTimestamp(new Date("2026-12-13T03:55:00.000Z")),
    );
  });
});
