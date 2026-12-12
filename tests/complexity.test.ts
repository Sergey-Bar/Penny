import { describe, it, expect } from "vitest";
import { evaluateComplexity } from "../scripts/qa/lib/complexity.mjs";

const budget = {
  lineHardCap: 100,
  decisionHardCap: 50,
  totalDecisions: 200,
  files: {
    "src/big.ts": { lines: 120, decisions: 60 },
  },
};

describe("complexity budget", () => {
  it("ignores files under both caps", () => {
    const result = evaluateComplexity([{ file: "src/ok.ts", lines: 100, decisions: 50 }], budget);
    expect(result.violations).toEqual([]);
    expect(result.oversized).toEqual([]);
  });

  it("fails a new file over the cap that is not in the shrink list", () => {
    const result = evaluateComplexity([{ file: "src/new.ts", lines: 101, decisions: 1 }], budget);
    expect(result.violations).toHaveLength(1);
    expect(result.violations[0]).toContain("src/new.ts");
  });

  it("accepts an allowlisted file exactly at its allowance", () => {
    const result = evaluateComplexity([{ file: "src/big.ts", lines: 120, decisions: 60 }], budget);
    expect(result.violations).toEqual([]);
  });

  it("fails an allowlisted file that grew in lines or decisions", () => {
    const result = evaluateComplexity([{ file: "src/big.ts", lines: 121, decisions: 61 }], budget);
    expect(result.violations.some((row) => row.includes("121 lines"))).toBe(true);
    expect(result.violations.some((row) => row.includes("61 decisions"))).toBe(true);
  });

  it("fails when the decision-token total grows past the headroom", () => {
    const rows = [
      { file: "src/a.ts", lines: 10, decisions: 150 },
      { file: "src/b.ts", lines: 10, decisions: 60 }, // 210 > 204
    ];
    const result = evaluateComplexity(rows, { ...budget, decisionHardCap: 1000 });
    expect(result.violations.some((row) => row.includes("210"))).toBe(true);
  });

  it("allows growth inside the configured headroom", () => {
    const rows = [
      { file: "src/a.ts", lines: 10, decisions: 150 },
      { file: "src/b.ts", lines: 10, decisions: 54 }, // 204 == 200 * 1.02
    ];
    expect(
      evaluateComplexity(rows, { ...budget, decisionHardCap: 1000, totalHeadroom: 0.02 })
        .violations,
    ).toEqual([]);
  });
});
