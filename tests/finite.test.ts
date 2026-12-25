import { describe, expect, it } from "vitest";
import { finiteNumber, finiteOrZero, positiveOrZero } from "../src/lib/finite";

describe("finite number guards", () => {
  it("parses only numbers and numeric strings", () => {
    expect([5, " 5.5 ", -1, 0].map(finiteNumber)).toEqual([5, 5.5, -1, 0]);
    expect([true, "", " ", "5x", null, undefined, NaN, Infinity, []].map(finiteNumber)).toEqual(
      Array(9).fill(null),
    );
  });

  it("zeroes unusable values and keeps or clamps negatives", () => {
    const bad = [NaN, Infinity, -Infinity, null, undefined];
    expect(bad.map(finiteOrZero)).toEqual([0, 0, 0, 0, 0]);
    expect(bad.map(positiveOrZero)).toEqual([0, 0, 0, 0, 0]);
    expect([finiteOrZero(-3), positiveOrZero(-3), positiveOrZero(3)]).toEqual([-3, 0, 3]);
  });
});
